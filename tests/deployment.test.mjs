import { openDatabase, setOwner } from "../account.mjs";
﻿import test from "node:test";
import assert from "node:assert/strict";
import { familyServer } from "../server.mjs";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomBytes } from "node:crypto";
test("offline shell, origin checks, sign-out and persistent storage", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "lumi-test-"));
  const user = { username: "test-owner", password: randomBytes(24).toString("hex") };
  const file = join(dir, "test.sqlite");
  const setup = openDatabase(file);
  await setOwner(setup, user.username, user.password);
  setup.close();
  const origin = "https://lumi.example";
  let s, url;
  async function start() {
    s = familyServer(openDatabase(file), origin);
    await new Promise((resolve) => s.listen(0, "127.0.0.1", resolve));
    url = "http://127.0.0.1:" + s.address().port + "/";
  }
  await start();
  t.after(async () => {
    await new Promise((r) => s.close(r));
    rmSync(dir, { recursive: true });
  });
  const shell = await (await fetch(url + "sw.js")).text();
  const paths = [...shell.matchAll(/"([a-z]+\.[a-z]+)"/g)].map((m) => m[1]);
  assert.ok(paths.includes("family.mjs"));
  for (const path of ["", "index.html"]) {
    const res = await fetch(url + path);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /Username/);
    assert.match(html, /type="password"/);
    assert.doesNotMatch(html, /main\.mjs|<nav>|Register/);
    assert.ok(!html.includes(user.password));
  }
  assert.equal((await fetch(url + "login.mjs")).status, 200);
  assert.equal((await fetch(url + "main.mjs")).status, 401);
  for (const path of ["server.mjs", "test.sqlite", ".git/config", "read"])
    assert.notEqual((await fetch(url + path)).status, 200);
  let cookie = "";
  const post = (path, input = {}, from = origin) =>
    fetch(url + path, {
      method: "POST",
      headers: { origin: from, cookie, "content-type": "application/json" },
      body: JSON.stringify(input),
    });
  assert.equal(
    (await post("login", user, "https://other.example")).status,
    403,
  );
  assert.deepEqual(await (await post("session")).json(), { role: null });
  assert.equal((await post("login", { ...user, password: "incorrect" })).status, 401);
  assert.equal((await post("login", { code: "f".repeat(64) })).status, 401);
  const login = await post("login", user);
  const sessionCookie = login.headers.get("set-cookie");
  assert.match(sessionCookie, /HttpOnly; SameSite=Strict; Max-Age=2592000; Secure/);
  cookie = sessionCookie.split(";")[0];
  const session = await (await post("session")).json();
  assert.equal(session.role, "Owner");
  assert.ok(session.expires > Date.now());
  for (const path of ["", ...paths]) {
    const res = await fetch(url + path, { headers: { cookie } });
    assert.equal(res.status, 200, path);
    if (path.endsWith(".mjs"))
      assert.match(res.headers.get("content-type"), /javascript/);
    assert.ok((await res.arrayBuffer()).byteLength);
  }
  assert.equal(
    (await post("save", { rev: 0, data: { baby: "Test", rows: [] } })).status,
    200,
  );
  await new Promise((r) => s.close(r));
  await start();
  assert.equal((await (await post("read")).json()).data.baby, "Test");
  await post("logout");
  assert.deepEqual(await (await post("session")).json(), { role: null });
  assert.equal((await fetch(url + "main.mjs", { headers: { cookie } })).status, 401);
  assert.equal((await post("read")).status, 401);
});
