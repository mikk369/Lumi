import { local } from "./model.mjs";

export function searchLog(rows, { kind = "All", date = "", query = "" }) {
  const term = query.trim().toLocaleLowerCase();
  return rows.filter(
    (r) =>
      (kind === "All" || kind === r.kind) &&
      (!date || local(r.start).slice(0, 10) === date) &&
      (!term ||
        [r.kind, r.note, r.by, r.type]
          .join(" ")
          .toLocaleLowerCase()
          .includes(term)),
  );
}
export function lineChart(rows, metric) {
  const ordered = rows
    .filter((r) => r.kind === metric)
    .sort((a, b) => a.start - b.start);
  if (ordered.length < 2) return "";
  const weight = metric === "Weight";
  const label = (value) =>
    (weight ? value / 1000 : value) + (weight ? " kg" : " cm");
  const first = ordered[0],
    last = ordered.at(-1);
  const values = ordered.map((r) => r.amount),
    low = Math.min(...values),
    high = Math.max(...values);
  const points = ordered.map((r, i) => {
    const fraction =
      last.start === first.start
        ? i / (ordered.length - 1)
        : (r.start - first.start) / (last.start - first.start);
    return [
      9 + 282 * fraction,
      high === low ? 56 : 101 - (90 * (r.amount - low)) / (high - low),
    ];
  });
  const summary =
    label(first.amount) +
    " to " +
    label(last.amount) +
    " over " +
    points.length +
    " measurements";
  return (
    '<div class="trend"><small>' +
    label(high) +
    '</small><svg role="img" aria-label="' +
    summary +
    '" viewBox="0 0 300 112">' +
    '<path d="M9 11H291 M9 56H291 M9 101H291" opacity=".22" stroke-dasharray="3 5"/><polyline points="' +
    points.join(" ") +
    '"/>' +
    points
      .map(([x, y]) => '<circle cx="' + x + '" cy="' + y + '" r="3"/>')
      .join("") +
    "</svg><small>" +
    label(low) +
    "</small><footer>" +
    local(first.start).slice(0, 10) +
    "<span>" +
    local(last.start).slice(0, 10) +
    "</span></footer></div>"
  );
}
