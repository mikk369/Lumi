import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import {
  reminders,
  supportedEndpoint,
  notificationTransport,
} from "../push.mjs";
const endpoint = "https://web.push.apple.com/test";
test("push is optional and accepts supported browser endpoints only", async () => {
  assert.equal(await notificationTransport({}), null);
  await assert.rejects(
    notificationTransport({ VAPID_CONTACT: "mailto:test@example.com" }),
  );
  assert.ok(supportedEndpoint(endpoint));
  assert.ok(
    supportedEndpoint("https://fcm.googleapis.com/fcm/send/subscription"),
  );
  for (const url of [
    "http://web.push.apple.com/a",
    "https://push.apple.com.example.org/test",
    "https://example.com/a",
  ])
    assert.equal(supportedEndpoint(url), false);
});
function setup(t, send) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(
    "PRAGMA foreign_keys=ON; CREATE TABLE access(key TEXT PRIMARY KEY, expires INTEGER); INSERT INTO access VALUES ('one',9999999),('two',9999999); CREATE TABLE family(id INTEGER PRIMARY KEY,body TEXT)",
  );
  const write = (id, start) =>
    db
      .prepare("INSERT OR REPLACE INTO family VALUES(1,?)")
      .run(JSON.stringify({ rows: [{ kind: "Bottle", id, start }] }));
  write("a", 1000);
  const push = reminders(db, { send, publicKey: "key" });
  assert.ok(push.configure("one", { minutes: 1, endpoint }));
  return { db, write, push };
}
test("reminders follow the newest feed, survive retries and expire with access", async (t) => {
  const sent = [];
  const { push, db, write } = setup(t, async (url) => sent.push(url));
  await push.tick(60999);
  assert.deepEqual(sent, []);
  await push.tick(61000);
  await push.tick(62000);
  assert.deepEqual(sent, [endpoint]);
  write("b", 65000);
  await push.tick(125000);
  assert.equal(sent.length, 2);
  write("c", 130000);
  await push.tick(800000);
  assert.equal(sent.length, 2);
  db.exec("DELETE FROM access WHERE key='one'");
  assert.equal(push.settings("one").minutes, 0);
});
test("temporary delivery failures back off and expired endpoints are removed", async (t) => {
  let attempts = 0;
  const { push } = setup(t, async () => {
    throw { statusCode: ++attempts === 1 ? 503 : 410 };
  });
  await push.tick(61000);
  await push.tick(70000);
  assert.equal(attempts, 1);
  await push.tick(121000);
  assert.equal(attempts, 2);
  assert.equal(push.settings("one").minutes, 0);
});
