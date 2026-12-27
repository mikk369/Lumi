import { local, totals, overlaps } from "./model.mjs";
const $ = (s) => document.querySelector(s);
const main = $("main"),
  dialog = $("dialog"),
  form = $("form");
const kinds = ["Bottle", "Nurse", "Sleep", "Diaper", "Weight"];
const choices = {
  Bottle: ["Formula", "Breast milk"],
  Nurse: ["Left", "Right"],
  Diaper: ["Wet", "Dirty", "Both"],
};
const glyphs = [
  "M9 8V5h2V2h2v3h2v3M7 8h10v12q0 2-2 2H9q-2 0-2-2ZM7 12h4M7 16h3",
  "M12 21 3 12C-2 4 8 0 12 7c4-7 14-3 9 5Z",
  "M21 15A10 10 0 0 1 9 3a10 10 0 1 0 12 12Z",
  "M2 5h20v6q0 10-10 10T2 11ZM2 9h20M2 13q6 0 7 7M22 13q-6 0-7 7",
  "M3 4h18v17H3ZM7 9q5-4 10 0M12 12l2-4",
];
const icon = (k) =>
  '<i class="' +
  k +
  '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
  glyphs[kinds.indexOf(k)] +
  '"/></svg></i>';
const esc = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const clock = (t) => local(t).slice(11);
function span(ms) {
  const m = Math.floor(ms / 60000);
  return m >= 60 ? Math.floor(m / 60) + "h " + (m % 60) + "m" : m + "m";
}
const active = (r) => ["Sleep", "Nurse"].includes(r.kind) && !r.end;
const details = (r) =>
  [
    r.type,
    r.kind === "Bottle"
      ? r.amount + " ml"
      : r.kind === "Weight"
        ? r.amount / 1000 + " kg"
        : r.end
          ? span(r.end - r.start)
          : active(r)
            ? "Running"
            : "",
  ]
    .filter(Boolean)
    .join(" · ");
const key = "lumi-v1";
let data = JSON.parse(localStorage.getItem(key) || '{"rows":[]}');
let page = "Today",
  filter = "All";
const pages = ["Today", "History", "Growth", "Profile"];
function save(next) {
  try {
    localStorage.setItem(key, JSON.stringify(next));
  } catch {
    alert(
      "Storage unavailable. Entry was not saved. Export your history before clearing space.",
    );
    return;
  }
  data = next;
  dialog.close();
  render();
}
function list(rows, empty) {
  return (
    rows
      .map(
        (r) =>
          '<button class="row" data-edit="' +
          r.id +
          '">' +
          icon(r.kind) +
          "<div>" +
          r.kind +
          " · " +
          details(r) +
          "<small>" +
          esc(r.note) +
          "</small></div><time>" +
          clock(r.start) +
          " ›</time></button>",
      )
      .join("") || "<p>" + empty + "</p>"
  );
}
function grouped(rows) {
  let last = "";
  return (
    rows
      .map((r) => {
        const day = local(r.start).slice(0, 10);
        const heading = last === day ? "" : "<h3>" + day + "</h3>";
        last = day;
        return heading + list([r]);
      })
      .join("") || "<p>No entries yet.</p>"
  );
}
function render() {
  const { rows } = data,
    now = Date.now();
  document.body.classList.toggle("dark", !!data.dark);
  $("#theme").textContent = data.dark ? "☀" : "☾";
  $("nav").innerHTML = pages
    .map(
      (p) =>
        '<button data-page="' +
        p +
        '" aria-pressed="' +
        (page === p) +
        '">' +
        p +
        "</button>",
    )
    .join("");
  const title = "<h1>" + page + "</h1>";
  if (page === "Today") {
    const feed = rows.find((r) => ["Bottle", "Nurse"].includes(r.kind));
    const [milk, nursing, sleep, diapers] = totals(rows, now);
    main.innerHTML =
      "<small>" +
      new Date().toLocaleDateString("en-GB", {
        weekday: "long",
        month: "long",
        day: "numeric",
      }) +
      "</small><h1>" +
      esc(data.baby ? data.baby + "’s day" : "Today") +
      "</h1>" +
      "<section><small>LAST FEED</small><strong>" +
      (feed
        ? now - feed.start < 60000
          ? "Just now"
          : span(now - feed.start) + " ago"
        : "No feeds yet") +
      "</strong>" +
      (feed
        ? clock(feed.start) + " · " + details(feed)
        : "Log a bottle or nursing session") +
      "</section>" +
      rows
        .filter(active)
        .map(
          (r) =>
            '<button class="stop" data-stop="' +
            r.id +
            '">Stop ' +
            r.kind +
            " · " +
            (r.type || "") +
            " " +
            span(now - r.start) +
            "</button>",
        )
        .join("") +
      "<h2>Quick log</h2><article>" +
      kinds
        .map((k) => '<button data-add="' + k + '">' + icon(k) + k + "</button>")
        .join("") +
      "</article>" +
      "<h2>Daily totals</h2><aside>" +
      [milk + " ml", span(nursing), span(sleep), diapers]
        .map(
          (v, i) =>
            "<div><small>" +
            ["Bottle", "Nursing", "Sleep", "Diapers"][i] +
            "</small>" +
            v +
            "</div>",
        )
        .join("") +
      "</aside>" +
      "<h2>Recent activity</h2>" +
      list(rows.slice(0, 5), "Your first entry will appear here.");
  } else if (page === "History") {
    main.innerHTML =
      title +
      '<select aria-label="Activity type" id="filter">' +
      ["All", ...kinds]
        .map(
          (k) =>
            "<option " +
            (filter === k ? "selected" : "") +
            ">" +
            k +
            "</option>",
        )
        .join("") +
      "</select>" +
      grouped(rows.filter((r) => filter === "All" || r.kind === filter));
    $("#filter").onchange = (e) => {
      filter = e.target.value;
      render();
    };
  } else if (page === "Growth") {
    const weights = rows.filter((r) => r.kind === "Weight");
    const [a, b] = weights;
    let chart = "";
    if (b) {
      const values = weights.map((r) => r.amount),
        low = Math.min(...values),
        range = Math.max(...values) - low;
      const points = weights.map((r) => [
        10 +
          (280 * (r.start - weights.at(-1).start)) /
            Math.max(1, a.start - weights.at(-1).start),
        100 - (85 * (r.amount - low)) / (range || 1),
      ]);
      chart =
        '<svg viewBox="0 0 300 115"><polyline points="' +
        points.join(" ") +
        '"/>' +
        points
          .map(([x, y]) => '<circle cx="' + x + '" cy="' + y + '" r="3"/>')
          .join("") +
        "</svg>";
    }
    main.innerHTML =
      title +
      "<section>Latest weight<strong>" +
      (a ? details(a) : "—") +
      "</strong>" +
      (b
        ? (a.amount > b.amount ? "+" : "") +
          (a.amount - b.amount) +
          " g since previous entry"
        : "") +
      chart +
      '</section><button class="primary" data-add="Weight">Add weight</button>' +
      grouped(weights);
  } else {
    main.innerHTML =
      title +
      '<label>Baby’s name<input id="baby" maxlength="40" value="' +
      esc(data.baby) +
      '"></label><button class="primary" id="update">Save name</button><h2>On this device</h2><p>Entries stay in this browser. They do not sync between phones. Clearing site data removes them. Keep exports private.</p><button id="export">Download CSV</button>';
    $("#update").onclick = () => {
      save({ ...data, baby: $("#baby").value.trim() });
      $("#update").textContent = "Saved";
    };
    $("#export").onclick = () => {
      const csv = [
        ["Activity", "Start UTC", "End UTC", "Type", "ml or grams", "Note"],
        ...rows.map((r) => [
          r.kind,
          new Date(r.start).toISOString(),
          r.end ? new Date(r.end).toISOString() : "",
          r.type,
          r.amount,
          r.note,
        ]),
      ]
        .map((line) =>
          line
            .map(
              (v) =>
                '"' +
                String(v ?? "")
                  .replace(/^([\s]*[=+@-])/, "'$1")
                  .replaceAll('"', '""') +
                '"',
            )
            .join(","),
        )
        .join("\r\n");
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
      link.download = "lumi.csv";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    };
  }
}
function edit(kind, old) {
  const timed = ["Sleep", "Nurse"].includes(kind),
    bottle = kind === "Bottle";
  const last = data.rows.find((r) => r.kind === kind);
  const start = old?.start ?? Date.now();
  form.innerHTML =
    '<button type="button" id="cancel">Cancel</button><h2>' +
    kind +
    "</h2>" +
    (choices[kind]
      ? '<label>Type<select name="type">' +
        choices[kind]
          .map(
            (t) =>
              "<option " +
              (t === (old || last)?.type ? "selected" : "") +
              ">" +
              t +
              "</option>",
          )
          .join("") +
        "</select></label>"
      : "") +
    (bottle || kind === "Weight"
      ? "<label>" +
        (bottle ? "Amount (ml)" : "Weight (kg)") +
        '<input name="amount" required type="number" inputmode="decimal" min="' +
        (bottle ? "1" : "0.001") +
        '" step="' +
        (bottle ? "1" : "0.001") +
        '" value="' +
        (bottle
          ? ((old || last)?.amount ?? "")
          : old
            ? old.amount / 1000
            : "") +
        '"></label>'
      : "") +
    '<label>Start<input required type="datetime-local" name="start" value="' +
    local(start) +
    '"></label>' +
    (timed
      ? '<label>End (leave empty to run timer)<input type="datetime-local" name="end" value="' +
        (old?.end ? local(old.end) : "") +
        '"></label>'
      : "") +
    '<label>Note<input name="note" maxlength="300" value="' +
    esc(old?.note) +
    '"></label><button class="primary">Save ' +
    kind.toLowerCase() +
    "</button>" +
    (old ? '<button type="button" id="remove">Delete entry</button>' : "");
  $("#cancel").onclick = () => dialog.close();
  if (old)
    $("#remove").onclick = () => {
      if (confirm("Delete this entry?"))
        save({ ...data, rows: data.rows.filter((r) => r.id !== old.id) });
    };
  form.onsubmit = (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    const r = {
      kind,
      id: old?.id ?? crypto.randomUUID(),
      start: f.start === local(start) ? start : Date.parse(f.start),
      note: f.note.trim(),
      type: f.type,
    };
    if (f.end)
      r.end =
        old?.end && local(old.end) === f.end ? old.end : Date.parse(f.end);
    if (f.amount) r.amount = Math.round(Number(f.amount) * (bottle ? 1 : 1000));
    if (r.start > Date.now() || r.end > Date.now() || r.end <= r.start)
      return alert(
        "Check the times. End must follow start and neither may be in the future.",
      );
    if (overlaps(data.rows, r))
      return alert(
        "This overlaps another " + kind + " session. Check History.",
      );
    save({
      ...data,
      rows: [r, ...data.rows.filter((x) => x.id !== r.id)].sort(
        (a, b) => b.start - a.start,
      ),
    });
  };
  dialog.showModal();
}
document.addEventListener("click", (e) => {
  const button = e.target.closest("button");
  if (!button) return;
  const d = button.dataset;
  if (d.page) {
    page = d.page;
    render();
    window.scrollTo(0, 0);
  }
  if (d.add) edit(d.add);
  if (d.edit) {
    const r = data.rows.find((x) => x.id === d.edit);
    edit(r.kind, r);
  }
  if (d.stop)
    save({
      ...data,
      rows: data.rows.map((r) =>
        r.id === d.stop ? { ...r, end: Date.now() } : r,
      ),
    });
});
$("#theme").onclick = () => save({ ...data, dark: !data.dark });
window.onstorage = (e) => {
  if (e.key === key) location.reload();
};
setInterval(() => {
  if (page === "Today" && !dialog.open) render();
}, 15000);
render();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js");
