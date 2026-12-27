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
  // Replacing markup detaches listeners, including the reminder save action.
  let html = "";
  Object.defineProperty(node("main"), "innerHTML", {
    get: () => html,
    set: (value) => {
      html = value;
      delete nodes["#setTime"];
    },
  });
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
  await tap({ add: "Bottle" });
  await submit({ amount: "80", type: "Formula", note: "<test>" });
  assert.match(node("main").innerHTML, /&lt;test&gt;/);
  await tap({ edit: JSON.parse(storage).rows[0].id });
  await submit({ amount: "95", type: "Formula" });
  assert.equal(JSON.parse(storage).rows.length, 1);
  assert.match(node("main").innerHTML, /95 ml/);
  await tap({ add: "Sleep" });
  await submit({});
  await tap({ stop: JSON.parse(storage).rows[0].id });
  assert.ok(JSON.parse(storage).rows[0].end);
  await tap({ add: "Weight" });
  await submit({ amount: "3.125" });
  assert.equal(JSON.parse(storage).rows[0].amount, 3125);
  await tap({ page: "Growth" });
  assert.match(node("main").innerHTML, /3.125 kg/);
  await tap({ page: "Today" });
  await tap({ add: "Temperature" });
  await submit({ amount: "36.7" });
  assert.match(node("main").innerHTML, /36.7 °C/);
  await tap({ add: "Nurse" });
  await submit({ type: "Left" });
  assert.match(node("main").innerHTML, /Switch side/);
  await tap({ switch: JSON.parse(storage).rows[0].id });
  const [right, left] = JSON.parse(storage).rows;
  assert.equal(right.type, "Right");
  assert.equal(right.start, left.end);

  const count = JSON.parse(storage).rows.length;
  await tap({ quick: "Wet" });
  assert.equal(JSON.parse(storage).rows[0].type, "Wet");
  await tap({ undo: "yes" });
  assert.equal(JSON.parse(storage).rows.length, count);
  await tap({ quick: "Bottle" });
  assert.equal(JSON.parse(storage).rows[0].amount, 95);
  await tap({ page: "Stats" });
  assert.match(node("main").innerHTML, /Care report/);
  await tap({ days: "30" });
  assert.equal((node("main").innerHTML.match(/<tr>/g) || []).length, 31);
  await tap({ page: "Profile" });
  assert.match(node("main").innerHTML, /Download backup/);
  node("#minutes").value = "120";
  await node("#setTime").onclick();
  assert.equal(JSON.parse(storage).minutes, 120);
  assert.equal(node("#reminderStatus").textContent, "Reminder saved");
  node("#baby").value = "Lia";
  node("#born").value = local(Date.now()).slice(0, 10);
  node("#caregiver").value = "Dad";
  await node("#update").onclick();
  await tap({ page: "Today" });
  assert.match(node("main").innerHTML, /Born today/);
  await tap({ quick: "Both" });
  assert.equal(JSON.parse(storage).rows[0].by, "Dad");
});
