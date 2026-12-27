import { openDatabase, setOwner } from "../account.mjs";
﻿import test from "node:test";
import assert from "node:assert/strict";
import { familyServer } from "../server.mjs";
import { merge } from "../app/family.mjs";
const row = { id: crypto.randomUUID(), kind: "Sleep", start: 123, note: "" };
const blank = { rows: [] },
  one = { rows: [row] };
test("independent edits merge and simultaneous timers or conflicting edits stop", () => {
  const second = { ...row, id: crypto.randomUUID() };
  assert.throws(() => merge(blank, one, { rows: [second] }));
  assert.equal(
    merge(blank, one, { rows: [{ ...second, kind: "Diaper" }] }).rows.length,
    2,
  );
  assert.throws(() =>
    merge(one, blank, { rows: [{ ...row, note: "changed" }] }),
  );
  assert.deepEqual(merge(blank, one, one).rows, one.rows);
});
test("password login, stale writes and signing out other devices", async (t) => {
  const origin = "https://lumi.example";
  const user = { username: "test", password: crypto.randomUUID() };
  const db = openDatabase(":memory:");
  await setOwner(db, user.username, user.password);
  const s = familyServer(db, origin);
  await new Promise((resolve) => s.listen(0, "127.0.0.1", resolve));
  t.after(() => s.close());
  const call = (route, body = {}, cookie = "") =>
    fetch("http://127.0.0.1:" + s.address().port + "/" + route, {
      method: "POST",
      headers: { origin, cookie, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  const login = async () =>
    (await call("login", user)).headers.get("set-cookie")?.split(";")[0];
  assert.equal((await call("read")).status, 401);
  assert.equal((await call("login", { ...user, username: "other" })).status, 401);
  assert.equal((await call("login", { code: "a".repeat(64) })).status, 401);
  const owner = await login();
  const partner = await login();
  assert.ok(partner && owner && owner !== partner);
  assert.equal((await call("invite", {}, owner)).status, 404);
  assert.equal((await call("save", { rev: 0, data: one }, owner)).status, 200);
  assert.equal(
    (await call("save", { rev: 0, data: blank }, partner)).status,
    409,
  );
  assert.deepEqual((await (await call("read", {}, partner)).json()).data, one);
  assert.equal(
    (
      await call(
        "save",
        { rev: 1, data: { rows: [{ ...row, id: "bad" }] } },
        partner,
      )
    ).status,
    422,
  );
  await call("revoke", {}, owner);
  assert.deepEqual(await (await call("session", {}, partner)).json(), { role: null });
  assert.equal((await call("read", {}, partner)).status, 401);
  assert.equal((await call("read", {}, owner)).status, 200);
  const updated = crypto.randomUUID();
  await setOwner(db, user.username, updated);
  assert.equal((await call("read", {}, owner)).status, 401);
  assert.equal(await login(), undefined);
  user.password = updated;
  const fresh = await login();
  assert.deepEqual((await (await call("read", {}, fresh)).json()).data, one);
});

import { restore } from "../app/family.mjs";
test("recovery restores records without sessions and rejects damaged backups", () => {
  const file = (data) => JSON.stringify({ version: 1, data });
  assert.deepEqual(restore(file({ ...one, role: "Owner" })).rows, one.rows);
  assert.equal(restore(file({ ...one, role: "Owner" })).role, undefined);
  assert.throws(() => restore(file({ rows: [row, row] })));
  assert.throws(() => restore(file({ rows: [{ ...row, type: 42 }] })));
  assert.throws(() =>
    restore(file({ rows: [row, { ...row, id: crypto.randomUUID() }] })),
  );
});

test("no default account or public registration and repeated failures are limited", async (t) => {
  const origin = "https://lumi.example";
  const db = openDatabase(":memory:");
  assert.throws(() => familyServer(db, origin), /set-password/);
  const user = { username: "synthetic", password: crypto.randomUUID() };
  db.prepare("INSERT INTO access VALUES(?,?,?)").run("legacy", "Owner", Date.now() + 50000);
  await setOwner(db, user.username, user.password);
  assert.equal(db.prepare("SELECT count(*) AS n FROM access").get().n, 0);
  const s = familyServer(db, origin);
  await new Promise((resolve) => s.listen(0, "127.0.0.1", resolve));
  t.after(() => s.close());
  const post = (route, body) => fetch("http://127.0.0.1:" + s.address().port + "/" + route, {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  assert.equal((await post("register", user)).status, 401);
  for (let i = 0; i < 5; i++)
    assert.equal((await post("login", { ...user, password: "wrong" })).status, 401);
  const blocked = await post("login", user);
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get("retry-after"), "60");
});
