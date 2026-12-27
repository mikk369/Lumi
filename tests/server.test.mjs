import test from "node:test";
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
test("two sessions, replay protection, stale writes and revocation", async (t) => {
  const code = "a".repeat(64),
    origin = "https://lumi.example";
  const s = familyServer(":memory:", code, origin);
  await new Promise((resolve) => s.listen(0, "127.0.0.1", resolve));
  t.after(() => s.close());
  const call = (route, body = {}, cookie = "") =>
    fetch("http://127.0.0.1:" + s.address().port + "/" + route, {
      method: "POST",
      headers: { origin, cookie, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  const login = async (code) =>
    (await call("login", { code })).headers.get("set-cookie")?.split(";")[0];
  assert.equal((await call("read")).status, 401);
  const owner = await login(code);
  const invite = await (await call("invite", {}, owner)).json();
  const partner = await login(invite.code);
  assert.ok(partner);
  assert.equal(await login(invite.code), undefined);
  assert.equal((await call("invite", {}, partner)).status, 404);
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
  assert.equal((await call("read", {}, partner)).status, 401);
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
