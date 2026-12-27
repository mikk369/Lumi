import test from "node:test";
import assert from "node:assert/strict";
import { local } from "../app/model.mjs";
test("log bottle, edit, stop sleep and review growth using simulated controls", async (t) => {
  const nodes = {},
    node = (s) => (nodes[s] ??= {});
  let click, storage;
  globalThis.window = { scrollTo() {} };
  globalThis.document = {
    body: { classList: { toggle() {} } },
    querySelector: node,
    addEventListener(_, fn) {
      click = fn;
    },
  };
  globalThis.localStorage = {
    getItem: () => storage,
    setItem: (_, v) => (storage = v),
  };
  node("dialog").showModal = node("dialog").close = () => {};
  t.mock.method(globalThis, "setInterval", () => {});
  const original = globalThis.FormData;
  t.after(() => {
    globalThis.FormData = original;
  });
  globalThis.FormData = class {
    constructor(form) {
      return Object.entries(form.fields);
    }
  };
  await import("../app/main.mjs");
  const tap = (dataset) => click({ target: { closest: () => ({ dataset }) } });
  const submit = (fields) => {
    node("form").fields = {
      start: local(Date.now() - 60000),
      note: "",
      ...fields,
    };
    node("form").onsubmit({ preventDefault() {} });
  };
  tap({ add: "Bottle" });
  submit({ amount: "80", type: "Formula", note: "<test>" });
  assert.match(node("main").innerHTML, /&lt;test&gt;/);
  tap({ edit: JSON.parse(storage).rows[0].id });
  submit({ amount: "95", type: "Formula" });
  assert.equal(JSON.parse(storage).rows.length, 1);
  assert.match(node("main").innerHTML, /95 ml/);
  tap({ add: "Sleep" });
  submit({});
  tap({ stop: JSON.parse(storage).rows[0].id });
  assert.ok(JSON.parse(storage).rows[0].end);
  tap({ add: "Weight" });
  submit({ amount: "3.125" });
  assert.equal(JSON.parse(storage).rows[0].amount, 3125);
  tap({ page: "Growth" });
  assert.match(node("main").innerHTML, /3.125 kg/);
  tap({ page: "Today" });
  tap({ add: "Temperature" });
  submit({ amount: "36.7" });
  assert.match(node("main").innerHTML, /36.7 °C/);
  tap({ add: "Nurse" });
  submit({ type: "Left" });
  assert.match(node("main").innerHTML, /Switch side/);
  tap({ switch: JSON.parse(storage).rows[0].id });
  const [right, left] = JSON.parse(storage).rows;
  assert.equal(right.type, "Right");
  assert.equal(right.start, left.end);

  const count = JSON.parse(storage).rows.length;
  tap({ quick: "Wet" });
  assert.equal(JSON.parse(storage).rows[0].type, "Wet");
  tap({ undo: "yes" });
  assert.equal(JSON.parse(storage).rows.length, count);
  tap({ quick: "Bottle" });
  assert.equal(JSON.parse(storage).rows[0].amount, 95);
  tap({ page: "Stats" });
  assert.match(node("main").innerHTML, /Care report/);
  tap({ days: "30" });
  assert.equal((node("main").innerHTML.match(/<tr>/g) || []).length, 31);
  tap({ page: "Profile" });
  assert.match(node("main").innerHTML, /Download backup/);
});
