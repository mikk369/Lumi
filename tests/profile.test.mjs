import test from "node:test";
import assert from "node:assert/strict";
import { age, merge, restore, valid } from "../app/family.mjs";
test("age uses calendar dates over short months, leap days and DST", () => {
  assert.equal(age("2026-03-29", "2026-03-29"), "Born today");
  assert.equal(age("2026-03-29", "2026-03-30"), "1 day old");
  assert.equal(age("2026-01-31", "2026-02-28"), "1 month old");
  assert.equal(age("2024-02-29", "2025-02-28"), "12 months old");
  assert.equal(valid({ rows: [], born: "2026-02-29" }), false);
});
test("profile edits merge independently and backup omits device preferences", () => {
  const data = merge(
    { rows: [] },
    { rows: [], baby: "Mae" },
    { rows: [], born: "2026-03-01" },
  );
  assert.deepEqual(data, { rows: [], baby: "Mae", born: "2026-03-01" });
  assert.deepEqual(
    restore(
      JSON.stringify({ version: 1, data: { ...data, caregiver: "Parent" } }),
    ),
    data,
  );
});
