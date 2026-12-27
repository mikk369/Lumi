import { notificationTransport, reminders } from "./push.mjs";
import { createServer } from "node:http";
import { execFileSync } from "node:child_process";
import { isIPv4 } from "node:net";
import { openDatabase, ownerLogin } from "./account.mjs";
import { randomBytes, createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { extname } from "node:path";
import { valid, merge } from "./app/family.mjs";
const token = () => randomBytes(32).toString("hex");
const hash = (s) => createHash("sha256").update(s).digest("hex");
export function familyServer(db, origin, transport = null) {
  const login = ownerLogin(db);
  db.exec(`CREATE TABLE IF NOT EXISTS family (id INTEGER PRIMARY KEY, rev INTEGER, body TEXT);
 INSERT OR IGNORE INTO family VALUES(1,0,'{"rows":[]}');`);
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
  const lookup = db.prepare(
    "SELECT role, expires FROM access WHERE key=? AND expires>?",
  );
  const activeSession = (key) => {
    const row = lookup.get(key, Date.now());
    if (row?.role === "Owner") return row;
  };
  const publicFiles = new Set([
    "/index.html",
    "/login.mjs",
    "/style.css",
    "/moon.png",
    "/manifest.webmanifest",
    "/sw.js",
  ]);
  const server = createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'",
    );
    const send = (code, obj = {}) => {
      res.writeHead(code, { "Content-Type": "application/json" });
      res.end(JSON.stringify(obj));
    };
    try {
      const session = hash(
        req.headers.cookie?.match(/(?:^|;\s*)lumi=([a-f0-9]{64})(?:;|$)/)?.[1] || "",
      );
      if (req.method === "GET") {
        const path = req.url === "/" ? "/index.html" : req.url;
        if (!/^\/[a-z]+\.(html|css|mjs|png|js|webmanifest)$/.test(path))
          return send(404);
        if (!publicFiles.has(path) && !activeSession(session)) return send(401);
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
        if (raw.length > (req.url === "/login" ? 4096 : 4000000)) return send(413);
      }
      const input = JSON.parse(raw);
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
        const result = await login(input);
        if (result === 429) res.setHeader("Retry-After", "60");
        if (result !== 200) return send(result);
        remove(session);
        cookie(grant("Owner", 2592000000), 2592000);
        return send(200, { role: "Owner" });
      }
      const access = activeSession(session);
      if (req.url === "/session") return send(200, access ?? { role: null });
      if (!access) return send(401);
      const { role } = access;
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
      if (req.url === "/revoke") {
        db.prepare("DELETE FROM access WHERE key<>?").run(session);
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
function listenHost() {
  let host = process.env.LUMI_HOST;
  if (!host && process.env.LUMI_ZONE === "1") {
    try {
      host = execFileSync("vs-loopback-ip", ["-4"], {
        encoding: "utf8",
        timeout: 5000,
      }).trim();
    } catch {
      throw Error("Set LUMI_HOST in .env to the Loopback IP shown in My Zone.");
    }
  }
  host ??= "127.0.0.1";
  if (!isIPv4(host) || !host.startsWith("127."))
    throw Error("LUMI_HOST must be an IPv4 loopback address (127.x.x.x).");
  return host;
}

if (
  process.argv[1] === (await import("node:url")).fileURLToPath(import.meta.url)
) {
  const port = Number(process.env.PORT || 4183);
  const host = listenHost();
  familyServer(
    openDatabase(),
    process.env.LUMI_ORIGIN || "http://" + host + ":" + port,
    await notificationTransport(process.env),
  ).listen(port, host);
}
