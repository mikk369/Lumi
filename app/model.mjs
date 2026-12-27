export function local(t) {
  const d = new Date(t);
  return new Date(t - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
export function totals(rows, now, cutoff = now) {
  const midnight = new Date(now).setHours(0, 0, 0, 0);
  const duration = (r) =>
    Math.max(
      0,
      Math.min(cutoff, r.end ?? cutoff) - Math.max(midnight, r.start),
    );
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

export function report(rows, now, days) {
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const end = i ? d.setHours(23, 59, 59, 999) : now;
    const [milk, nursing, sleep, diapers] = totals(
      rows,
      end,
      i ? end + 1 : end,
    );
    const start = d.setHours(0, 0, 0, 0);
    const feeds = rows.filter(
      (r) =>
        ["Bottle", "Nurse"].includes(r.kind) &&
        r.start >= start &&
        r.start <= end,
    ).length;
    return {
      day: local(start).slice(0, 10),
      milk,
      nursing,
      sleep,
      diapers,
      feeds,
    };
  });
}
