import test from "node:test";
import assert from "node:assert/strict";
import { searchLog, lineChart } from "../app/trends.mjs";
const start = +new Date(2026, 1, 1, 0, 1);
const rows = [
  { kind: "Weight", amount: 3100, start, by: "Dana", note: "first visit" },
  { kind: "Weight", amount: 3000, start: start - 120000 },
  { kind: "Head", amount: 36, start },
];
test("history filters combine caregiver, local date, kind and notes", () => {
  assert.deepEqual(
    searchLog(rows, { date: "2026-02-01", query: " DANA ", kind: "Weight" }),
    [rows[0]],
  );
  assert.equal(searchLog(rows, { query: "Visit" }).length, 1);
  assert.deepEqual(searchLog(rows, { date: "2026-01-31" }), [rows[1]]);
});
test("chart includes dated measurements in chronological order and handles ties", () => {
  assert.match(lineChart(rows, "Weight"), /3 kg to 3.1 kg/);
  assert.equal(lineChart(rows, "Head"), "");
  const flat = lineChart([...rows, rows[2]], "Head");
  assert.match(flat, /36 cm/);
  assert.doesNotMatch(flat, /NaN|Infinity/);
});
