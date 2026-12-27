import test from "node:test";
import assert from "node:assert/strict";
import { totals, overlaps, local } from "../app/model.mjs";
const t = +new Date(2026, 1, 1);
test("split sleep at local midnight and count live nursing separately", () => {
  assert.deepEqual(
    totals(
      [
        { kind: "Sleep", start: t - 300, end: t + 20 },
        { kind: "Nurse", start: t + 10 },
        { kind: "Bottle", amount: 80, start: t },
        { kind: "Bottle", start: t - 1, amount: 20 },
        { kind: "Diaper", start: t },
      ],
      t + 100,
    ),
    [80, 90, 20, 1],
  );
});
test("overlapping timers blocked while adjacent sessions allowed", () => {
  const r = { kind: "Sleep", start: t, id: "1" };
  assert.ok(overlaps([r], { ...r, id: "2" }));
  assert.ok(!overlaps([r], r));
  assert.ok(!overlaps([{ ...r, end: t + 1 }], { ...r, id: "2", start: t + 1 }));
});
test("use local wall time", () => assert.equal(local(t), "2026-02-01T00:00"));

import { report } from "../app/model.mjs";
test("reports separate dates and split an overnight sleep", () => {
  const midnight = +new Date(2026, 1, 1);
  const [today, yesterday] = report(
    [
      { kind: "Bottle", amount: 110, start: midnight - 1 },
      { kind: "Sleep", start: midnight - 3600000, end: midnight + 1200000 },
    ],
    midnight + 3600000,
    7,
  );
  assert.equal(today.sleep, 1200000);
  assert.equal(yesterday.sleep, 3600000);
  assert.equal(today.milk, 0);
  assert.equal(yesterday.milk, 110);
});
