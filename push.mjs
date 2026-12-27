// The server sends an empty notification. The device supplies generic text.
export async function notificationTransport(env) {
  const {
    VAPID_PUBLIC_KEY: publicKey,
    VAPID_PRIVATE_KEY: privateKey,
    VAPID_CONTACT: contact,
  } = env;
  if (!publicKey && !privateKey && !contact) return null;
  if (!publicKey || !privateKey || !contact)
    throw Error("Set all three VAPID variables or leave them unset");
  const { default: webpush } = await import("web-push");
  webpush.setVapidDetails(contact, publicKey, privateKey);
  return {
    publicKey,
    send: (endpoint) =>
      webpush.sendNotification({ endpoint }, null, {
        TTL: 120,
        timeout: 10000,
      }),
  };
}
export function supportedEndpoint(endpoint) {
  if (typeof endpoint !== "string" || endpoint.length > 4096) return false;
  try {
    const u = new URL(endpoint);
    return (
      u.protocol === "https:" &&
      !u.port &&
      !u.username &&
      !u.password &&
      !u.hash &&
      u.pathname.length > 1 &&
      (u.hostname === "fcm.googleapis.com" ||
        u.hostname === "push.apple.com" ||
        u.hostname.endsWith(".push.apple.com"))
    );
  } catch {
    return false;
  }
}
export function reminders(db, transport) {
  db.exec(`CREATE TABLE IF NOT EXISTS reminders(
 session TEXT PRIMARY KEY REFERENCES access(key) ON DELETE CASCADE,
 endpoint TEXT UNIQUE NOT NULL, minutes INTEGER NOT NULL,
 delivered TEXT, retry INTEGER DEFAULT 0)`);
  const remove = db.prepare("DELETE FROM reminders WHERE session=?");
  const upsert =
    db.prepare(`INSERT INTO reminders(session,endpoint,minutes) VALUES(?,?,?)
 ON CONFLICT(session) DO UPDATE SET endpoint=excluded.endpoint,minutes=excluded.minutes,retry=0`);
  const due = db.prepare(
    `SELECT r.* FROM reminders r JOIN access a ON r.session=a.key WHERE a.expires>? AND retry<=?`,
  );
  const claim = db.prepare(
    "UPDATE reminders SET retry=? WHERE session=? AND endpoint=?",
  );
  const mark = db.prepare(
    "UPDATE reminders SET delivered=?,retry=0 WHERE session=? AND endpoint=?",
  );
  const get = db.prepare("SELECT minutes FROM reminders WHERE session=?");
  return {
    settings(session) {
      return {
        publicKey: transport?.publicKey || null,
        minutes: get.get(session)?.minutes || 0,
      };
    },
    configure(session, { minutes, endpoint }) {
      if (minutes === 0) {
        remove.run(session);
        return true;
      }
      if (
        !transport ||
        !Number.isInteger(minutes) ||
        minutes < 1 ||
        minutes > 1440 ||
        !supportedEndpoint(endpoint)
      )
        return false;
      upsert.run(session, endpoint, minutes);
      return true;
    },
    async tick(now = Date.now()) {
      db.prepare("DELETE FROM access WHERE expires<=?").run(now);
      if (!transport) return;
      const devices = due.all(now, now);
      if (!devices.length) return;
      const { rows } = JSON.parse(
        db.prepare("SELECT body FROM family WHERE id=1").get().body,
      );
      const feed = rows.find((r) => ["Bottle", "Nurse"].includes(r.kind));
      if (!feed) return;
      await Promise.all(
        devices.map(async (d) => {
          const elapsed = now - feed.start - d.minutes * 60000;
          if (elapsed < 0 || elapsed >= 300000 || d.delivered === feed.id)
            return;
          claim.run(now + 60000, d.session, d.endpoint);
          try {
            await transport.send(d.endpoint);
          } catch (error) {
            if ([404, 410].includes(error.statusCode))
              db.prepare(
                "DELETE FROM reminders WHERE session=? AND endpoint=?",
              ).run(d.session, d.endpoint);
            return;
          }
          mark.run(feed.id, d.session, d.endpoint);
        }),
      );
    },
  };
}
