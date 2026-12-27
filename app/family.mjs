import { overlaps } from "./model.mjs";
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export class EditConflict extends Error {
  constructor(message, ids, mine, theirs) {
    super(message);
    this.ids = ids;
    this.mine = mine;
    this.theirs = theirs;
  }
}
// Resolve only the IDs shown in the review. The next merge still checks every other edit.
export function resolveEdit(base, mine, theirs, issue, choice) {
  const ids = new Set(issue.ids);
  const replace = (target, source) =>
    ids.has("baby")
      ? { ...target, baby: source.baby }
      : {
          ...target,
          rows: [
            ...target.rows.filter((r) => !ids.has(r.id)),
            ...source.rows.filter((r) => ids.has(r.id)),
          ].sort((a, b) => b.start - a.start),
        };
  const next = replace(mine, choice === "mine" ? mine : theirs);
  return { ...next, base: replace(base, theirs) };
}
export function merge(base, mine, theirs) {
  const choose = (id, a, b, c) => {
    if (same(a, b)) return c;
    if (same(a, c) || same(b, c)) return b;
    throw new EditConflict(
      "Both caregivers changed the same entry",
      [id],
      b,
      c,
    );
  };
  const maps = [base, mine, theirs].map(
    (d) => new Map(d.rows.map((r) => [r.id, r])),
  );
  const rows = [...new Set(maps.flatMap((m) => [...m.keys()]))]
    .map((id) => choose(id, ...maps.map((m) => m.get(id))))
    .filter(Boolean)
    .sort((a, b) => b.start - a.start);
  for (const kind of ["Sleep", "Nurse"]) {
    const group = rows.filter((r) => r.kind === kind);
    const i = group.findIndex((r, i) => i && overlaps([group[i - 1]], r));
    if (i > 0) {
      const ids = [group[i - 1].id, group[i].id];
      const pick = (d) => d.rows.filter((r) => ids.includes(r.id));
      throw new EditConflict(
        "Overlapping " + kind.toLowerCase() + " timers",
        ids,
        pick(mine),
        pick(theirs),
      );
    }
  }
  return { baby: choose("baby", base.baby, mine.baby, theirs.baby), rows };
}
export const units = {
  Bottle: "ml",
  Pump: "ml",
  Weight: "kg",
  Height: "cm",
  Head: "cm",
  Temperature: "°C",
};
export const extra = [
  "Pump",
  "Solids",
  "Height",
  "Head",
  "Temperature",
  "Medicine",
  "Milestone",
];
export const categories = [
  "Bottle",
  "Nurse",
  "Sleep",
  "Diaper",
  "Weight",
  ...extra,
];
export function valid(d) {
  const str = (s, n) => typeof s === "string" && s.length <= n;
  const time = (t) =>
    Number.isSafeInteger(t) && t > 0 && t <= Date.now() + 60000;
  if (
    !d ||
    !str(d.baby ?? "", 40) ||
    !Array.isArray(d.rows) ||
    new Set(d.rows.map((r) => r?.id)).size !== d.rows.length
  )
    return false;
  return d.rows.every(
    (r) =>
      r &&
      str(r.id, 36) &&
      /^[a-f0-9-]{36}$/.test(r.id) &&
      categories.includes(r.kind) &&
      time(r.start) &&
      (!("end" in r) || (time(r.end) && r.end > r.start)) &&
      (!("amount" in r) || Number.isFinite(r.amount)) &&
      str(r.note, 300) &&
      str(r.type ?? "", 40) &&
      str(r.by ?? "", 40) &&
      (!units[r.kind] || (Number.isFinite(r.amount) && r.amount > 0)),
  );
}

export function restore(text) {
  const record = JSON.parse(text);
  if (record?.version !== 1 || !valid(record.data))
    throw Error("Invalid Lumi backup");
  const { baby, rows } = record.data;
  return merge({ rows: [] }, { baby, rows }, { rows: [] });
}
