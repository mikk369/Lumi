import test from "node:test";
import assert from "node:assert/strict";
import { EditConflict, merge, resolveEdit } from "../app/family.mjs";
const row = (id, kind = "Bottle", start = 1) => ({ id, kind, start });
const log = (...rows) => ({ rows });
function resolve(base, mine, theirs, choice) {
  let issue;
  try {
    merge(base, mine, theirs);
  } catch (e) {
    issue = e;
  }
  assert.ok(issue instanceof EditConflict);
  const result = resolveEdit(base, mine, theirs, issue, choice);
  return merge(result.base, result, theirs);
}
test("choosing a deletion keeps independent edits from both phones", () => {
  const base = log(row("a")),
    mine = log(row("b")),
    theirs = log({ ...row("a"), note: "updated" }, row("c"));
  assert.deepEqual(
    resolve(base, mine, theirs, "mine")
      .rows.map((r) => r.id)
      .sort(),
    ["b", "c"],
  );
  assert.equal(resolve(base, mine, theirs, "theirs").rows.length, 3);
});
test("overlapping timers can be resolved without losing a diaper", () => {
  const mine = log(row("a", "Sleep"), row("b", "Diaper")),
    theirs = log(row("c", "Sleep", 2));
  const result = resolve(log(), mine, theirs, "theirs");
  assert.deepEqual(
    result.rows.map((r) => r.id),
    ["c", "b"],
  );
});
test("name conflicts preserve both sets of activities", () => {
  const result = resolve(
    log(),
    { baby: "One", rows: [row("a")] },
    { baby: "Two", rows: [row("b")] },
    "mine",
  );
  assert.equal(result.baby, "One");
  assert.equal(result.rows.length, 2);
});
