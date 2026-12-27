import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { DatabaseSync } from "node:sqlite";
import { Writable } from "node:stream";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const derive = promisify(scrypt);
const hashPassword = (password, salt) =>
  derive(password, salt, 32, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 });

export function openDatabase(file = process.env.LUMI_DB || "lumi.sqlite") {
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS access (
      key TEXT PRIMARY KEY, role TEXT, expires INTEGER
    );
    CREATE TABLE IF NOT EXISTS owner (
      id INTEGER PRIMARY KEY CHECK(id=1),
      username TEXT NOT NULL,
      salt BLOB NOT NULL,
      password_hash BLOB NOT NULL
    );`);
  return db;
}

export async function setOwner(db, username, password) {
  if (!username?.trim() || username.length > 64)
    throw Error("Choose a username up to 64 characters.");
  if (!password || password.length > 256)
    throw Error("Choose a password up to 256 characters.");
  const salt = randomBytes(16);
  const digest = await hashPassword(password, salt);
  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare(
      "INSERT OR REPLACE INTO owner (id,username,salt,password_hash) VALUES(1,?,?,?)",
    ).run(username.trim(), salt, digest);
    // End old key, invitation and password sessions, including their reminders.
    db.exec("DELETE FROM access; COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function ownerLogin(db) {
  const get = db.prepare("SELECT username, salt, password_hash FROM owner WHERE id=1");
  if (!get.get()) throw Error("Set up the owner with npm run set-password -- USERNAME");

  // Limit work for the whole household without relying on forwarded IP headers.
  const attempts = new Set();
  let pending = 0;
  return async (input) => {
    const now = Date.now();
    for (const attempt of attempts)
      if (attempt.time <= now - 60000) attempts.delete(attempt);
    if (pending >= 2 || attempts.size >= 5) return 429;
    const attempt = { time: now };
    attempts.add(attempt);
    const { username, password } = input ?? {};
    if (
      typeof username !== "string" ||
      username.length > 64 ||
      typeof password !== "string" ||
      !password ||
      password.length > 256
    )
      return 401;

    const owner = get.get();
    pending++;
    try {
      const digest = await hashPassword(password, owner.salt);
      if (
        !timingSafeEqual(digest, owner.password_hash) ||
        username.trim() !== owner.username ||
        !timingSafeEqual(owner.salt, get.get().salt)
      )
        return 401;
      attempts.delete(attempt);
      return 200;
    } finally {
      pending--;
    }
  };
}

async function setup() {
  const username = process.argv[2];
  if (!username || process.argv.length !== 3 || !process.stdin.isTTY)
    throw Error("Run npm run set-password -- USERNAME in an interactive terminal.");
  // Keep the password out of command history, stdout and process arguments.
  const prompt = createInterface({
    input: process.stdin,
    output: new Writable({
      write(chunk, encoding, done) {
        done();
      },
    }),
    terminal: true,
  });
  const ask = async (label) => {
    process.stdout.write(label);
    const value = await prompt.question("");
    process.stdout.write("\n");
    return value;
  };
  let password;
  try {
    console.log("This sets the only owner login and signs out all devices.");
    password = await ask("New password (hidden): ");
    if (password !== (await ask("Repeat password: ")))
      throw Error("Passwords do not match. No changes made.");
  } finally {
    prompt.close();
  }
  const db = openDatabase();
  try {
    await setOwner(db, username, password);
    console.log("Owner login saved.");
  } finally {
    db.close();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  setup().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
