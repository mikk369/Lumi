import { searchLog, lineChart } from "./trends.mjs";
import { age, calendarDate } from "./family.mjs";
import { showNotificationControls } from "./notifications.mjs";
import { openStore } from "./storage.mjs";
import {
  resolveEdit,
  EditConflict,
  merge,
  valid,
  extra,
  units,
  restore,
} from "./family.mjs";
import { local, totals, overlaps, report } from "./model.mjs";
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
  (glyphs[kinds.indexOf(k)] || "M4 12h16M12 4v16") +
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
    esc(r.type),
    units[r.kind]
      ? (r.kind === "Weight" ? r.amount / 1000 : r.amount) + " " + units[r.kind]
      : r.end
        ? span(r.end - r.start)
        : active(r)
          ? "Running"
          : "",
  ]
    .filter(Boolean)
    .join(" · ");
const store = await openStore().catch((error) => {
  main.textContent =
    "Lumi could not open this device’s log. Close other tabs and reload. Do not clear site data. " +
    error.message;
  throw error;
});
let writing = false,
  signingOut = false;
async function persist(next) {
  if (writing) throw Error("Save in progress. Try again.");
  writing = true;
  try {
    const result = store.write(next);
    if (result) await result;
    data = next;
  } finally {
    writing = false;
  }
}
const familyControls = () =>
  data.role
    ? "<p>Connected as " +
      esc(data.role) +
      "</p>" +
      (data.role === "Owner"
        ? '<button id="invite">Invite caregiver</button> <button id="revoke">Revoke partners</button><input id="code" readonly aria-label="Invitation code" placeholder="Invite expires in 15 minutes">'
        : "") +
      '<button id="logout">Sign out and clear device</button><details><summary>Renew session</summary><input type="password" id="renew" placeholder="Owner key or fresh invitation"><button id="join">Reconnect</button></details>'
    : '<p>Local only. To share all entries, connect to a Lumi family server.</p><input type="password" id="code" placeholder="Owner key or invitation"><button id="join">Connect and share entries</button>';
async function api(route, body = {}) {
  const res = await fetch("./" + route, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok)
    throw Error(
      res.status === 401
        ? "Sign in again with a valid key or new invite"
        : res.status === 409
          ? "Another change arrived. Retrying…"
          : "Server error " + res.status,
    );
  return res.json();
}
const snapshot = (d) => ({ born: d.born, baby: d.baby, rows: d.rows });
let busy = false,
  conflict = null;
function status(message) {
  $("#status").textContent = message;
}
async function sync() {
  if (!data.role || writing || busy || dialog.open || document.hidden) return;
  busy = true;
  const before = data;
  try {
    const clean =
      data.base && JSON.stringify(snapshot(data)) === JSON.stringify(data.base);
    const remote = await api("read", clean ? { known: data.rev } : {});
    if (remote.unchanged) {
      if (data === before) {
        data.synced = Date.now();
        status("Synced · " + clock(data.synced));
      }
      return;
    }
    if (before !== data || dialog.open) return;
    let merged;
    try {
      merged = merge(data.base || { rows: [] }, snapshot(data), remote.data);
    } catch (e) {
      if (!(e instanceof EditConflict)) throw e;
      const first = conflict?.rev !== remote.rev || conflict?.local !== data;
      conflict = { ...remote, issue: e, local: data };
      if (first && page === "Profile") render();
      status(e.message + " · Review in Profile");
      return;
    }
    const reviewed = !!conflict;
    conflict = null;
    if (reviewed && page === "Profile") render();
    const changed = JSON.stringify(merged) !== JSON.stringify(remote.data);
    const rev = changed
      ? (await api("save", { rev: remote.rev, data: merged })).rev
      : remote.rev;
    if (data !== before || writing || dialog.open) {
      // A local edit may have landed while the upload was in flight.
      // Advance the comparison baseline without discarding that edit.
      if (changed && !writing && data.role === before.role) {
        const next = { ...data, base: snapshot(before), rev };
        await persist(next);
      }
      return;
    }
    const redraw = JSON.stringify(snapshot(data)) !== JSON.stringify(merged);
    const next = { ...data, ...merged, base: merged, rev, synced: Date.now() };
    await persist(next);
    if (redraw && page !== "Profile") render();
    if (redraw && page === "Profile" && document.activeElement !== $("#baby"))
      $("#baby").value = data.baby || "";
    if (redraw && page === "Profile" && document.activeElement !== $("#born"))
      $("#born").value = data.born || "";
    status("Synced · " + clock(next.synced));
  } catch (e) {
    status(
      e.message +
        " · Last sync " +
        (data.synced ? clock(data.synced) : "pending"),
    );
  } finally {
    busy = false;
  }
}
function connectControls() {
  for (const route of ["join", "invite", "logout", "revoke"]) {
    const btn = $("#" + route);
    if (!btn) continue;
    btn.onclick = async () => {
      try {
        if (route === "join") {
          if (!confirm("Share this device’s entries with the household?"))
            return;
          const { role } = await api("login", {
            code: ($("#renew") || $("#code")).value.trim(),
          });
          save({ ...data, role });
        } else if (route === "invite")
          $("#code").value = (await api("invite")).code;
        else if (route === "logout") {
          if (JSON.stringify(snapshot(data)) !== JSON.stringify(data.base))
            return alert("Sync pending changes first.");
          if (busy || writing)
            return alert("Sync in progress. Try again in a moment.");
          signingOut = true;
          busy = true;
          try {
            await api("logout");
            await persist({ rows: [] });
          } catch (e) {
            busy = false;
            signingOut = false;
            throw e;
          }
          location.reload();
        } else if (
          confirm("Disconnect all partner sessions and invitations?")
        ) {
          await api("revoke");
          alert("Partner access revoked.");
        }
      } catch (e) {
        alert(e.message);
      }
    };
  }
  if (conflict) {
    const shown = conflict;
    for (const choice of ["mine", "theirs"]) {
      $("#" + choice).onclick = () => {
        if (
          (shown !== conflict &&
            (shown.rev !== conflict?.rev || shown.local !== conflict?.local)) ||
          shown.local !== data
        )
          return alert("The log changed. Reopen Profile to review.");
        if (!confirm("Use this version for the displayed conflict?")) return;
        const fixed = resolveEdit(
          data.base || { rows: [] },
          snapshot(data),
          shown.data,
          shown.issue,
          choice,
        );
        conflict = null;
        save({ ...data, ...fixed, rev: undefined });
      };
    }
  }
}
function review() {
  if (!conflict) return "";
  const { issue } = conflict;
  function show(value) {
    if (issue.ids[0] === "born")
      return "Date of birth · " + esc(value || "Empty");
    if (issue.ids[0] === "baby") return "Name · " + (esc(value) || "Empty");
    if (!value || (Array.isArray(value) && !value.length))
      return "Deleted or absent";
    return [value]
      .flat()
      .map(
        (r) =>
          "<p>" +
          local(r.start).replace("T", " ") +
          " · " +
          r.kind +
          " · " +
          details(r) +
          (r.end ? " to " + local(r.end).replace("T", " ") : "") +
          "<br>" +
          esc(r.by) +
          " " +
          esc(r.note) +
          "</p>",
      )
      .join("");
  }
  return (
    '<section class="review"><h2>' +
    esc(issue.message) +
    "</h2><p>Choose one version. Other entries stay in the log.</p><h3>This device</h3>" +
    show(issue.mine) +
    '<button id="mine">Keep this device’s version</button><h3>Family log</h3>' +
    show(issue.theirs) +
    '<button id="theirs">Keep family version</button></section>'
  );
}

let data = store.initial;
let page = "Today",
  filter = "All";
let undo = null,
  metric = "Weight",
  date = "",
  query = "",
  maxEntries = 50;
function shortcuts(rows) {
  const last = rows.find((r) => r.kind === "Bottle");
  const recent =
    undo &&
    rows.find(
      (r) => r.id === undo.id && JSON.stringify(r) === JSON.stringify(undo),
    );
  return (
    '<div class="shortcuts">' +
    choices.Diaper.map(
      (t) => '<button data-quick="' + t + '">' + t + "</button>",
    ).join("") +
    "</div>" +
    (last
      ? '<button class="repeat" data-quick="Bottle">Repeat ' +
        esc(last.type) +
        " · " +
        last.amount +
        " ml</button>"
      : "") +
    (recent
      ? '<button class="repeat" data-undo="yes">Undo ' +
        esc(recent.type) +
        " · " +
        clock(recent.start) +
        "</button>"
      : "")
  );
}
let period = 7;
const pages = ["Today", "History", "Growth", "Stats", "Profile"];
function reminder(feed, now) {
  if (!feed || !data.minutes) return "";
  const due = feed.start + data.minutes * 60000;
  return (
    '<p class="remind">' +
    (now >= due
      ? "Feeding reminder · due " + span(now - due) + " ago"
      : "Feeding reminder · " + clock(due) + " · in " + span(due - now)) +
    "</p>"
  );
}
function stats(rows, now) {
  const series = report(rows, now, period);
  const total = (k) => series.reduce((a, r) => a + r[k], 0);
  const since = series.at(-1).day;
  const measurements = rows.filter(
    (r) =>
      ["Height", "Weight", "Head"].includes(r.kind) &&
      local(r.start).slice(0, 10) >= since,
  );
  main.innerHTML =
    "<h1>Care report</h1><p>" +
    esc(data.baby) +
    " · " +
    since +
    " to " +
    series[0].day +
    "</p>" +
    '<article class="controls">' +
    [7, 30]
      .map(
        (n) =>
          '<button data-days="' +
          n +
          '" aria-pressed="' +
          (period === n) +
          '">' +
          n +
          " days</button>",
      )
      .join("") +
    '<button id="print">Print / PDF</button></article>' +
    "<h2>Recorded totals</h2><aside>" +
    total("milk") +
    " ml bottle · " +
    span(total("nursing")) +
    " nursing<br>" +
    span(total("sleep")) +
    " asleep · " +
    total("diapers") +
    " diapers</aside>" +
    "<table><thead><tr><th>Day</th><th>Bottle<br>ml</th><th>Nurse<br>min</th><th>Sleep<br>h:mm</th><th>Diapers</th></tr></thead><tbody>" +
    series
      .map(
        (r) =>
          "<tr><td>" +
          r.day.slice(5) +
          "</td><td>" +
          r.milk +
          "</td><td>" +
          Math.floor(r.nursing / 60000) +
          "</td><td>" +
          Math.floor(r.sleep / 3600000) +
          ":" +
          String(Math.floor(r.sleep / 60000) % 60).padStart(2, "0") +
          "</td><td>" +
          r.diapers +
          "</td></tr>",
      )
      .join("") +
    "</tbody></table><small>Zero includes days with no records. Today is partial.</small><h2>Growth</h2>" +
    grouped(measurements) +
    "<h2>Health notes</h2>" +
    grouped(
      rows.filter(
        (r) =>
          ["Medicine", "Temperature"].includes(r.kind) &&
          local(r.start).slice(0, 10) >= since,
      ),
    );
  $("#print").onclick = () => window.print();
}
async function save(next) {
  if (signingOut) return false;
  try {
    await persist(next);
  } catch (error) {
    alert("Entry was not saved. " + error.message);
    return;
  }
  dialog.close();
  render();
  if (data.role) {
    status("Changes pending");
    sync();
  }
  return true;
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
          (r.by ? " · " + esc(r.by) : "") +
          "<small>" +
          esc(r.note) +
          "</small></div><time>" +
          (page === "Today" &&
          local(r.start).slice(0, 10) !== local(Date.now()).slice(0, 10)
            ? local(r.start).slice(5, 10) + " "
            : "") +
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
      (age(data.born, local(now).slice(0, 10))
        ? " · " + age(data.born, local(now).slice(0, 10))
        : "") +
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
      (feed?.by ? " · " + esc(feed.by) : "") +
      "</section>" +
      reminder(feed, now) +
      '<div class="last">' +
      ["Sleep", "Diaper"]
        .map((k) => {
          const last = rows.find((r) => r.kind === k);
          return (
            "<div><small>" +
            k +
            "</small>" +
            (last
              ? active(last)
                ? "Sleeping · " + span(now - last.start)
                : span(now - (last.end || last.start)) + " ago"
              : "No entry") +
            "</div>"
          );
        })
        .join("") +
      "</div>" +
      rows
        .filter(active)
        .map(
          (r) =>
            '<button class="stop" data-stop="' +
            r.id +
            '">Stop ' +
            r.kind +
            " · " +
            esc(r.type) +
            " " +
            span(now - r.start) +
            "</button>" +
            (r.kind === "Nurse"
              ? '<button class="stop" data-switch="' +
                r.id +
                '">Switch side</button>'
              : ""),
        )
        .join("") +
      "<h2>Quick log</h2><article>" +
      kinds
        .map((k) => '<button data-add="' + k + '">' + icon(k) + k + "</button>")
        .join("") +
      "</article>" +
      shortcuts(rows) +
      '<details><summary>More activities</summary><div class="more">' +
      extra
        .map(
          (k) =>
            '<button data-add="' +
            k +
            '">' +
            (k === "Head" ? "Head circumference" : k) +
            "</button>",
        )
        .join("") +
      "</div></details>" +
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
  } else if (page === "Stats") {
    stats(rows, now);
  } else if (page === "History") {
    main.innerHTML =
      title +
      '<select aria-label="Activity type" id="filter">' +
      ["All", ...kinds, ...extra]
        .map(
          (k) =>
            "<option " +
            (filter === k ? "selected" : "") +
            ">" +
            k +
            "</option>",
        )
        .join("") +
      '</select><div class="historyFilters"><input id="query" type="search" aria-label="Search notes and caregivers" placeholder="Search notes or caregiver" value="' +
      esc(query) +
      '"><input aria-label="Activity date" type="date" id="day" value="' +
      esc(date) +
      '"></div><article><small id="count" aria-live="polite"></small><button id="resetFilters">Clear filters</button></article><div id="results"></div><button id="moreRows">Show more</button>';
    function refresh() {
      const matches = searchLog(rows, { kind: filter, date, query });
      $("#results").innerHTML = grouped(matches.slice(0, maxEntries));
      $("#count").textContent = matches.length + " entries";
      $("#moreRows").hidden = matches.length <= maxEntries;
    }
    $("#moreRows").onclick = () => {
      maxEntries += 50;
      refresh();
    };
    $("#filter").onchange = (e) => {
      filter = e.target.value;
      maxEntries = 50;
      refresh();
    };
    $("#query").oninput = (e) => {
      query = e.target.value;
      maxEntries = 50;
      refresh();
    };
    $("#day").onchange = (e) => {
      date = e.target.value;
      maxEntries = 50;
      refresh();
    };
    $("#resetFilters").onclick = () => {
      filter = "All";
      query = date = "";
      maxEntries = 50;
      render();
    };
    refresh();
  } else if (page === "Growth") {
    const label =
      metric === "Head" ? "head circumference" : metric.toLowerCase();
    const readings = rows.filter((r) => r.kind === metric);
    const [a, b] = readings;
    main.innerHTML =
      title +
      '<article class="controls metrics">' +
      ["Weight", "Height", "Head"]
        .map(
          (k) =>
            '<button data-metric="' +
            k +
            '" aria-pressed="' +
            (k === metric) +
            '">' +
            (k === "Head" ? "Head size" : k) +
            "</button>",
        )
        .join("") +
      "</article>" +
      "<section>Latest " +
      label +
      "<strong>" +
      (a ? details(a) : "—") +
      "</strong>" +
      (b
        ? (a.amount > b.amount ? "+" : "") +
          Number((a.amount - b.amount).toFixed(3)) +
          (metric === "Weight" ? " g" : " cm") +
          " since previous entry"
        : "Add two measurements to see the trend") +
      lineChart(readings, metric) +
      '</section><button class="primary" data-add="' +
      metric +
      '">Add ' +
      label +
      "</button><h2>Measurements</h2>" +
      grouped(readings);
  } else {
    main.innerHTML =
      title +
      '<label>Baby’s name<input id="baby" maxlength="40" value="' +
      esc(data.baby) +
      '"></label><label>Birth date (optional)<input type="date" id="born" max="' +
      local(now).slice(0, 10) +
      '" value="' +
      esc(data.born) +
      '"></label><label>Your name on this device<input id="caregiver" maxlength="40" value="' +
      esc(data.caregiver) +
      '"></label><button class="primary" id="update">Save profile</button><h2>Family</h2>' +
      familyControls() +
      review() +
      '<h2>Keep exports private</h2><button id="export">Download CSV</button>';
    main.innerHTML +=
      '<h2>Feeding reminder</h2><p>Shows on Today while Lumi is open. Enter minutes after the last feed started, or 0 to turn off.</p><input aria-label="Reminder minutes" type="number" id="minutes" min="0" max="1440" value="' +
      (data.minutes || 0) +
      '"><button id="setTime">Save reminder</button>';
    $("#setTime").onclick = async () => {
      const minutes = Number($("#minutes").value);
      if (Number.isInteger(minutes) && minutes >= 0 && minutes <= 1440) {
        if (!(await save({ ...data, minutes }))) return;
        status(minutes ? "Reminder saved" : "Reminder off");
      } else alert("Choose 0 to 1440 whole minutes.");
    };
    main.innerHTML +=
      '<h2>Backup and recovery</h2><p>Keep this file private. It contains all care records. Restore into an empty local log before connecting to a household.</p><button id="backup">Download backup</button><label>Restore JSON backup<input type="file" accept=".json" id="restore"></label>';
    $("#backup").onclick = () => {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(
        new Blob([JSON.stringify({ version: 1, data: snapshot(data) })], {
          type: "application/json",
        }),
      );
      link.download = "lumi-" + local(Date.now()).slice(0, 10) + ".json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    };
    $("#restore").onchange = async (e) => {
      try {
        const file = e.target.files[0];
        if (!file) return;
        const incoming = restore(await file.text());
        if (data.role || data.rows.length)
          return alert("Restore requires an empty, disconnected log.");
        if (confirm("Restore " + incoming.rows.length + " entries?"))
          save({ ...data, ...incoming });
      } catch {
        alert("Could not read this backup. No changes were made.");
      }
    };
    if (data.role) {
      const panel = document.createElement("div");
      panel.className = "background";
      $("#setTime").after(panel);
      showNotificationControls(panel, api, data.minutes);
    }
    connectControls();
    $("#update").onclick = async () => {
      const born = $("#born").value || undefined;
      if (
        born &&
        (!calendarDate(born) || born > local(Date.now()).slice(0, 10))
      )
        return alert("Choose a birth date up to today.");
      const caregiver = $("#caregiver").value.trim();
      if (
        (await save({
          ...data,
          baby: $("#baby").value.trim(),
          born,
          caregiver,
        })) &&
        $("#update")
      )
        $("#update").textContent = "Saved";
    };
    $("#export").onclick = () => {
      const csv = [
        [
          "Activity",
          "Start UTC",
          "End UTC",
          "Type",
          "Amount",
          "Unit",
          "Note",
          "Caregiver",
        ],
        ...data.rows.map((r) => [
          r.kind,
          new Date(r.start).toISOString(),
          r.end ? new Date(r.end).toISOString() : "",
          r.type,
          r.amount,
          r.kind === "Weight" ? "g" : units[r.kind],
          r.note,
          r.by,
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
    bottle = kind === "Bottle" || kind === "Pump";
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
    (units[kind]
      ? "<label>" +
        ((kind === "Head" ? "Head circumference" : kind) +
          " (" +
          units[kind] +
          ")") +
        '<input name="amount" required type="number" inputmode="decimal" min="' +
        (bottle ? "1" : "0.001") +
        '" step="' +
        (bottle ? "1" : "0.001") +
        '" value="' +
        (bottle
          ? ((old || last)?.amount ?? "")
          : old
            ? old.amount / (kind === "Weight" ? 1000 : 1)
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
      by: old ? old.by : data.caregiver || data.role,
    };
    if (f.end)
      r.end =
        old?.end && local(old.end) === f.end ? old.end : Date.parse(f.end);
    if (f.amount)
      r.amount =
        kind === "Weight"
          ? Math.round(Number(f.amount) * 1000)
          : Number(f.amount);
    if (["Solids", "Medicine", "Milestone"].includes(kind) && !r.note)
      return alert("Add a note describing the entry.");
    if (!valid({ rows: [r] })) return alert("Check the amount and time.");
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
  if (d.metric) {
    metric = d.metric;
    render();
  }
  if (d.days) {
    period = Number(d.days);
    render();
  }
  if (d.page) {
    page = d.page;
    render();
    window.scrollTo(0, 0);
  }
  if (d.quick) {
    const last = data.rows.find((r) => r.kind === "Bottle");
    const isBottle = d.quick === "Bottle";
    undo = {
      kind: isBottle ? "Bottle" : "Diaper",
      id: crypto.randomUUID(),
      start: Date.now(),
      type: isBottle ? last.type : d.quick,
      note: "",
      by: data.caregiver || data.role,
    };
    if (isBottle) undo.amount = last.amount;
    save({ ...data, rows: [undo, ...data.rows] });
  }
  if (d.undo && undo) {
    const rows = data.rows.filter(
      (r) => r.id !== undo.id || JSON.stringify(r) !== JSON.stringify(undo),
    );
    undo = null;
    save({ ...data, rows });
  }
  if (d.add) edit(d.add);
  if (d.edit) {
    const r = data.rows.find((x) => x.id === d.edit);
    edit(r.kind, r);
  }
  if (d.switch) {
    const old = data.rows.find((r) => r.id === d.switch);
    const start = Date.now();
    const next = {
      id: crypto.randomUUID(),
      kind: "Nurse",
      type: old.type === "Left" ? "Right" : "Left",
      start,
      note: "",
      by: data.caregiver || data.role,
    };
    save({
      ...data,
      rows: [
        next,
        ...data.rows.map((r) => (r === old ? { ...r, end: start } : r)),
      ],
    });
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
if (!globalThis.indexedDB)
  window.onstorage = (e) => {
    if (
      e.key === "lumi-v1" &&
      (!e.newValue ||
        JSON.stringify(snapshot(JSON.parse(e.newValue))) !==
          JSON.stringify(snapshot(data)))
    )
      location.reload();
  };
setInterval(() => {
  if (
    page === "Today" &&
    !dialog.open &&
    !$("main details[open]") &&
    !main.contains?.(document.activeElement)
  )
    render();
}, 15000);
render();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js");

if (data.role) sync();
setInterval(sync, 5000);
window.ononline = sync;
document.onvisibilitychange = () => {
  if (!document.hidden) {
    if (page === "Today" && !dialog.open) render();
    sync();
  }
};
