export function local(t) {
  const d = new Date(t);
  return new Date(t - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
export function totals(rows, now) {
  const midnight = new Date(now).setHours(0, 0, 0, 0);
  const duration = (r) =>
    Math.max(0, Math.min(now, r.end ?? now) - Math.max(midnight, r.start));
  const sum = (kind, value) =>
    rows
      .filter((r) => r.kind === kind && r.start <= now)
      .reduce((a, r) => a + value(r), 0);
  return [
    sum("Bottle", (r) => (r.start >= midnight ? r.amount : 0)),
    sum("Nurse", duration),
    sum("Sleep", duration),
    sum("Diaper", (r) => Number(r.start >= midnight)),
  ];
}
export function overlaps(rows, item) {
  return (
    ["Sleep", "Nurse"].includes(item.kind) &&
    rows.some(
      (r) =>
        r.id !== item.id &&
        r.kind === item.kind &&
        r.start < (item.end ?? Infinity) &&
        item.start < (r.end ?? Infinity),
    )
  );
}
