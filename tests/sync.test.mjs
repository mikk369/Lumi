import { openDatabase, setOwner } from "../account.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { familyServer } from "../server.mjs";
import { randomBytes } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

test("offline changes merge after reconnect, then a different phone ends a timer", async (t) => {
  const code = randomBytes(32).toString("hex");
  const origin = "https://lumi.example";
  const db = openDatabase(":memory:");
  await setOwner(db, "test", code);
  const server = familyServer(db, origin);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const url = "http://127.0.0.1:" + server.address().port + "/";
  const request = globalThis.fetch;
  const call = (route, body, cookie = "") =>
    request(url + route, {
      method: "POST",
      headers: { origin, cookie, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  const login = async () =>
    (await call("login", { username: "test", password: code })).headers
      .get("set-cookie").split(";")[0];
  const owner = await login();
  const partner = await login();
  const nodes = {},
    node = (s) => (nodes[s] ??= {});
  let click,
    store = JSON.stringify({ role: "Owner", rows: [] }),
    online = false;
  globalThis.window = { scrollTo() {} };
  globalThis.document = {
    body: { classList: { toggle() {} } },
    querySelector: node,
    addEventListener(_, fn) {
      click = fn;
    },
  };
  globalThis.localStorage = {
    getItem: () => store,
    setItem: (_, v) => (store = v),
  };
  node("dialog").close = () => {};
  t.mock.method(globalThis, "setInterval", () => {});
  t.mock.method(globalThis, "fetch", (path, opt) => {
    if (!online) throw Error("Offline");
    return call(path.slice(2), JSON.parse(opt.body), owner);
  });
  const waitFor = async (fn) => {
    for (let i = 0; i < 100; i++) {
      if (fn()) return;
      await delay(10);
    }
    assert.fail("Sync timed out: " + node("#status").textContent);
  };
  await import("../app/main.mjs");
  await waitFor(() => node("#status").textContent.startsWith("Offline"));
  const tap = (dataset) => click({ target: { closest: () => ({ dataset }) } });
  tap({ quick: "Dirty" });
  await waitFor(() => node("#status").textContent.startsWith("Offline"));
  assert.equal(JSON.parse(store).rows.length, 1);
  const sleep = {
    id: crypto.randomUUID(),
    kind: "Sleep",
    start: Date.now() - 60000,
    note: "",
    by: "Partner",
  };
  assert.equal(
    (await call("save", { rev: 0, data: { rows: [sleep] } }, partner)).status,
    200,
  );
  online = true;
  await window.ononline();
  assert.equal(JSON.parse(store).rows.length, 2);
  const remote = await (await call("read", {}, partner)).json();
  assert.equal(remote.data.rows[0].type, "Dirty");
  assert.equal(remote.rev, 2);
  tap({ stop: sleep.id });
  await waitFor(() => JSON.parse(store).rev === 3);
  const updated = await (await call("read", {}, partner)).json();
  assert.ok(updated.data.rows.find((r) => r.id === sleep.id).end);
  await window.ononline();
  assert.equal(JSON.parse(store).rev, 3);

  const check = await (await call("read", { known: 3 }, partner)).json();
  assert.deepEqual(check, { unchanged: true, rev: 3 });
  await call("revoke", {}, owner);
  assert.equal((await call("read", { known: 3 }, partner)).status, 401);
});
