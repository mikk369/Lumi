import test from "node:test";
import assert from "node:assert/strict";
import { connectStore } from "../app/storage.mjs";
function fixture() {
  let state,
    legacy = JSON.stringify({
      rows: [{ id: "pending" }],
      base: { rows: [] },
      role: "Partner",
      rev: 9,
    });
  const storage = {
    getItem: () => legacy,
    removeItem() {
      legacy = null;
    },
  };
  const run = async (fn) => (state = structuredClone(fn(state)));
  return { open: () => connectStore(run, storage), storage };
}
test("a failed migration retains the original log", async () => {
  const { storage } = fixture();
  await assert.rejects(
    connectStore(async (fn) => {
      fn();
      throw Error("quota");
    }, storage),
    /quota/,
  );
  assert.ok(storage.getItem());
});
test("migration carries the baseline and pending rows across reopening and clearing", async () => {
  const { open, storage } = fixture();
  const a = await open();
  assert.equal(storage.getItem(), null);
  assert.equal(a.initial.rev, 9);
  assert.equal(a.initial.rows.length, 1);
  assert.equal(a.initial.base.rows.length, 0);
  const b = await open();
  await a.write({ ...a.initial, baby: "New" });
  await assert.rejects(b.write({ rows: [] }), /another tab/);
  const c = await open();
  assert.equal(c.initial.baby, "New");
  await c.write({ rows: [] });
  assert.deepEqual((await open()).initial, { rows: [] });
  await assert.rejects(a.write(a.initial), /another tab/);
});
