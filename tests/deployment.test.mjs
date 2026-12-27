import test from "node:test";
import assert from "node:assert/strict";
import { familyServer } from "../server.mjs";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomBytes } from "node:crypto";
test("offline shell, origin checks, sign-out and persistent storage", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "lumi-test-"));
  const key = randomBytes(32).toString("hex");
  const origin = "https://lumi.example";
  let s, url;
  async function start() {
    s = familyServer(join(dir, "test.sqlite"), key, origin);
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
  for (const path of ["", ...paths]) {
    const res = await fetch(url + path);
    assert.equal(res.status, 200, path);
    if (path.endsWith(".mjs"))
      assert.match(res.headers.get("content-type"), /javascript/);
    assert.ok((await res.arrayBuffer()).byteLength);
  }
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
    (await post("login", { code: key }, "https://other.example")).status,
    403,
  );
  cookie = (await post("login", { code: key })).headers
    .get("set-cookie")
    .split(";")[0];
  assert.equal(
    (await post("save", { rev: 0, data: { baby: "Test", rows: [] } })).status,
    200,
  );
  await new Promise((r) => s.close(r));
  await start();
  assert.equal((await (await post("read")).json()).data.baby, "Test");
  await post("logout");
  assert.equal((await post("read")).status, 401);
});
