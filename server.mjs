import { notificationTransport, reminders } from "./push.mjs";
import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { randomBytes, createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { extname } from "node:path";
import { valid, merge } from "./app/family.mjs";
const token = () => randomBytes(32).toString("hex");
const hash = (s) => createHash("sha256").update(s).digest("hex");
export function familyServer(file, owner, origin, transport = null) {
  if (!/^[a-f0-9]{64}$/.test(owner))
    throw Error("Set LUMI_KEY to 32 random bytes in hex");
  const db = new DatabaseSync(file);
  db.exec(`CREATE TABLE IF NOT EXISTS family (id INTEGER PRIMARY KEY, rev INTEGER, body TEXT);
 INSERT OR IGNORE INTO family VALUES(1,0,'{"rows":[]}');
 CREATE TABLE IF NOT EXISTS access (key TEXT PRIMARY KEY, role TEXT, expires INTEGER);`);
  db.exec("PRAGMA foreign_keys=ON");
  const push = reminders(db, transport);
  const current = () => db.prepare("SELECT * FROM family WHERE id=1").get();
  const grant = (role, life) => {
    const code = token();
    db.prepare("INSERT INTO access VALUES(?,?,?)").run(
      hash(code),
      role,
      Date.now() + life,
    );
    return code;
  };
  const server = createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; frame-ancestors 'none'; base-uri 'none'",
    );
    const send = (code, obj = {}) => {
      res.writeHead(code, { "Content-Type": "application/json" });
      res.end(JSON.stringify(obj));
    };
    try {
      if (req.method === "GET") {
        const path = req.url === "/" ? "/index.html" : req.url;
        if (!/^\/[a-z]+\.(html|css|mjs|png|js|webmanifest)$/.test(path))
          return send(404);
        const body = readFileSync(new URL("./app" + path, import.meta.url));
        res.setHeader(
          "Content-Type",
          {
            ".html": "text/html; charset=utf-8",
            ".png": "image/png",
            ".css": "text/css",
            ".webmanifest": "application/manifest+json",
          }[extname(path)] || "text/javascript",
        );
        return res.end(body);
      }
      if (
        req.method !== "POST" ||
        req.headers.origin !== origin ||
        req.headers["content-type"] !== "application/json"
      )
        return send(403);
      let raw = "";
      req.setEncoding("utf8");
      for await (const part of req) {
        raw += part;
        if (raw.length > 4000000) return send(413);
      }
      const input = JSON.parse(raw);
      const session = hash(
        req.headers.cookie?.match(/(?:^|; )lumi=([a-f0-9]{64})/)?.[1] || "",
      );
      const roleFor = (k) =>
        db
          .prepare("SELECT role FROM access WHERE key=? AND expires>?")
          .get(k, Date.now())?.role;
      const remove = (k) => db.prepare("DELETE FROM access WHERE key=?").run(k);
      const cookie = (s, age) =>
        res.setHeader(
          "Set-Cookie",
          "lumi=" +
            s +
            "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" +
            age +
            (origin.startsWith("https:") ? "; Secure" : ""),
        );
      if (req.url === "/login") {
        const k = hash(input.code);
        const role =
          k === hash(owner)
            ? "Owner"
            : roleFor(k) === "Invite"
              ? "Partner"
              : null;
        if (!role) return send(401);
        if (role === "Partner") remove(k);
        remove(session);
        cookie(grant(role, 2592000000), 2592000);
        return send(200, { role });
      }
      const role = roleFor(session);
      if (!["Owner", "Partner"].includes(role)) return send(401);
      if (req.url === "/reminders") return send(200, push.settings(session));
      if (req.url === "/subscribe") {
        if (!push.configure(session, input)) return send(422);
        return send(200, push.settings(session));
      }
      if (req.url === "/logout") {
        remove(session);
        cookie("", 0);
        return send(200);
      }
      if (req.url === "/invite" && role === "Owner")
        return send(200, { code: grant("Invite", 900000) });
      if (req.url === "/revoke" && role === "Owner") {
        db.exec("DELETE FROM access WHERE role!='Owner'");
        return send(200);
      }
      if (req.url === "/read" && Number.isInteger(input.known)) {
        const { rev } = db.prepare("SELECT rev FROM family WHERE id=1").get();
        if (input.known === rev) return send(200, { unchanged: true, rev });
      }
      const { rev, body } = current();
      if (req.url === "/read")
        return send(200, { rev, role, data: JSON.parse(body) });
      if (req.url !== "/save") return send(404);
      if (input.rev !== rev) return send(409);
      if (!valid(input.data)) return send(422);
      const clean = merge({ rows: [] }, input.data, { rows: [] });
      const result = db
        .prepare("UPDATE family SET rev=rev+1,body=? WHERE id=1 AND rev=?")
        .run(JSON.stringify(clean), rev);
      return send(result.changes ? 200 : 409, { rev: rev + 1 });
    } catch {
      return send(400);
    }
  });
  let pending;
  server.checkReminders = () =>
    (pending ??= push.tick().finally(() => {
      pending = null;
    }));
  const timer = setInterval(
    () =>
      server
        .checkReminders()
        .catch(() => console.error("Reminder check failed")),
    30000,
  );
  timer.unref();
  server.on("close", async () => {
    clearInterval(timer);
    try {
      await pending;
    } finally {
      db.close();
    }
  });
  return server;
}
if (
  process.argv[1] === (await import("node:url")).fileURLToPath(import.meta.url)
) {
  const port = Number(process.env.PORT || 4183);
  familyServer(
    process.env.LUMI_DB || "lumi.sqlite",
    process.env.LUMI_KEY,
    process.env.LUMI_ORIGIN || "http://127.0.0.1:" + port,
    await notificationTransport(process.env),
  ).listen(port, "127.0.0.1");
}
