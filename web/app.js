"use strict";
const $ = (selector) => document.querySelector(selector);
const all = (selector) => [...document.querySelectorAll(selector)];
const show = (selector, value) => {
  $(selector).textContent = value;
};
const warn = () =>
  show(
    "#warning",
    "Storage unavailable or full. Changes cannot be saved. Export existing entries before clearing storage.",
  );
function read(key, fallback) {
  try {
    return (
      JSON.parse(localStorage.getItem("dream." + key) ?? "null") ?? fallback
    );
  } catch {
    warn();
    return fallback;
  }
}
function save(key, value) {
  try {
    localStorage.setItem("dream." + key, JSON.stringify(value));
    return true;
  } catch {
    warn();
    return false;
  }
}
function node(tag, text, parent) {
  const element = document.createElement(tag);
  element.textContent = text;
  parent.append(element);
  return element;
}
function download(name, body, type) {
  const link = document.createElement("a");
  link.download = name;
  link.href = URL.createObjectURL(new Blob([body], { type }));
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
function localDate(date = new Date()) {
  return new Date(date - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}
$("#theme").onclick = () => {
  const root = document.documentElement;
  root.dataset.theme = root.dataset.theme === "light" ? "dark" : "light";
  try {
    localStorage.setItem("theme", root.dataset.theme);
  } catch {
    warn();
  }
};
$("#menu").onclick = () =>
  $("#menu").setAttribute("aria-expanded", $("#nav").classList.toggle("open"));
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && $("#nav").classList.contains("open")) {
    $("#menu").click();
    $("#menu").focus();
  }
});
const complete = read("lessons", []);
const remaining = [1, 2, 3, 4, 5, 6, 7, 8].find((i) => !complete.includes(i));
for (const row of all("[data-lesson]")) {
  if (complete.includes(+row.dataset.lesson)) row.textContent = "✓";
}
if ($("#begin") && complete.length) {
  $("#begin").href = remaining ? "/learn/" + remaining + "/" : "/progress/";
  show("#begin", remaining ? "Continue learning →" : "My progress →");
}
if ($(".quiz")) {
  const id = +$(".quiz").dataset.quiz;
  if (complete.includes(id)) show(".quiz p", "Completed ✓");
  for (const button of all("[data-answer]"))
    button.onclick = () => {
      if (+button.dataset.answer) {
        if (!complete.includes(id)) complete.push(id);
        show(
          ".quiz p",
          save("lessons", complete)
            ? "Correct. Lesson complete ✓"
            : "Correct. Progress could not be saved.",
        );
      } else show(".quiz p", "Take another look at the reading and try again.");
    };
}
let days = read("days", []);
if ($("#count")) {
  const count = () => show("#count", days.length + " of 30 days");
  count();
  for (const input of all(".day input")) {
    input.checked = days.includes(+input.value);
    input.onchange = () => {
      days = all(".day input:checked").map((el) => +el.value);
      save("days", days);
      count();
    };
  }
  $("#calendar").onclick = () => {
    if (!$("#time").reportValidity()) return;
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const start =
      localDate(tomorrow).replaceAll("-", "") +
      "T" +
      $("#time").value.replace(":", "") +
      "00";
    download(
      "dream-remnant.ics",
      [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Dream Remnant//Practice//EN",
        "BEGIN:VEVENT",
        "UID:" + Date.now() + "@dreamremnant.netlify.app",
        "DTSTAMP:" + new Date().toISOString().replace(/[-:]|\.\d+/g, ""),
        "DTSTART:" + start,
        "DURATION:PT2M",
        "RRULE:FREQ=DAILY;COUNT=30",
        "SUMMARY:Dream Remnant practice",
        "URL:" + location.origin + "/practice/",
        "BEGIN:VALARM",
        "TRIGGER:PT0S",
        "ACTION:DISPLAY",
        "DESCRIPTION:Time for a short reflection",
        "END:VALARM",
        "END:VEVENT",
        "END:VCALENDAR",
        "",
      ].join("\r\n"),
      "text/calendar",
    );
  };
}
const last = read("chapter", 1);
const marks = read("marks", []);
if ($("[data-reader]") && last > 1) {
  $("[data-reader]").href = "/read/" + Number(last) + "/";
  show("[data-reader]", "Resume reading →");
}
if ($("#bookmark")) {
  const chapter = +$("article").dataset.chapter;
  save("chapter", chapter);
  const pages = read("pages", []);
  if (!pages.includes(chapter)) save("pages", [...pages, chapter]);
  function mark() {
    show("#bookmark", marks.includes(chapter) ? "Remove bookmark" : "Bookmark");
  }
  mark();
  $("#bookmark").onclick = () => {
    if (marks.includes(chapter)) marks.splice(marks.indexOf(chapter), 1);
    else marks.push(chapter);
    save("marks", marks);
    mark();
  };
}
const audio = $("audio");
if (audio) {
  audio.playbackRate = +read("speed", 1);
  $("#speed").value = audio.playbackRate;
  $("#speed").onchange = (event) => {
    audio.playbackRate = +event.target.value;
    save("speed", audio.playbackRate);
  };
  const resume = () => {
    audio.currentTime = read("position", 0);
  };
  if (audio.readyState) resume();
  else audio.onloadedmetadata = resume;
  $("#back").onclick = () => {
    audio.currentTime -= 15;
  };
  $("#forward").onclick = () => {
    audio.currentTime += 15;
  };
  audio.ontimeupdate = () =>
    save("position", audio.ended ? 0 : audio.currentTime);
}
const progress = $("#progress");
if (progress) {
  const pages = read("pages", []);
  node(
    "h3",
    complete.length + " / 8 lessons · " + days.length + " / 30 days",
    progress,
  );
  node(
    "a",
    remaining ? "Continue with lesson " + remaining : "Review lessons",
    progress,
  ).href = remaining ? "/learn/" + remaining + "/" : "/learn/";
  const next = Array.from({ length: 30 }, (_, i) => i + 1).find(
    (i) => !days.includes(i),
  );
  node("a", next ? "Go to day " + next : "Review practice", progress).href =
    "/practice/" + (next ? "#day" + next : "");
  node("h3", "Book · " + pages.length + " of 8 sections opened", progress);
  node("a", "Resume section " + last, progress).href =
    "/read/" + Number(last) + "/";
  for (const id of marks)
    node("a", "★ Saved section " + id, progress).href =
      "/read/" + Number(id) + "/";
  node("h3", "Achievements", progress);
  for (const [label, earned] of [
    ["First insight", complete.length],
    ["All lessons", complete.length === 8],
    ["Seven days", days.length >= 7],
    ["A full month", days.length === 30],
    ["All chapters opened", pages.length === 8],
  ]) {
    node("p", (earned ? "✦ Earned · " : "○ Locked · ") + label, progress);
  }
}

function valid(entry) {
  if (!entry || typeof entry !== "object" || Object.keys(entry).length !== 8)
    return false;
  const limits = {
    date: 10,
    title: 120,
    recall: 20,
    lucid: 6,
    rest: 6,
    memory: 10000,
    thoughts: 5000,
    tags: 300,
  };
  if (
    !Object.entries(limits).every(
      ([k, n]) => typeof entry[k] === "string" && entry[k].length <= n,
    )
  )
    return false;
  return (
    /^\d{4}-\d\d-\d\d$/.test(entry.date) &&
    Number.isFinite(Date.parse(entry.date)) &&
    new Date(entry.date).toISOString().startsWith(entry.date) &&
    ["Fragment", "Scene", "Multiple scenes", "None"].includes(entry.recall) &&
    ["Yes", "No", "Unsure"].includes(entry.lucid) &&
    ["Yes", "No", "Partly", "Unsure"].includes(entry.rest) &&
    !(entry.recall === "None" && entry.lucid === "Yes")
  );
}
function stats(entries) {
  const box = $("#stats");
  box.replaceChildren();
  node("h2", "Morning patterns", box);
  if (!entries.length) {
    node("a", "Record your first morning →", box).href = "/journal/";
    return;
  }
  const total = entries.length;
  const rate = (n) =>
    n + " of " + total + " (" + Math.round((100 * n) / total) + "%)";
  node(
    "p",
    "Any recall · " + rate(entries.filter((e) => e.recall !== "None").length),
    box,
  );
  node(
    "p",
    "Lucid · " + rate(entries.filter((e) => e.lucid === "Yes").length),
    box,
  );
  node(
    "p",
    "Fully rested · " + rate(entries.filter((e) => e.rest === "Yes").length),
    box,
  );
  const tags = new Map();
  for (const entry of entries) {
    for (const tag of new Set(
      entry.tags
        .toLowerCase()
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    )) {
      tags.set(tag, (tags.get(tag) || 0) + 1);
    }
  }
  const repeated = [...tags]
    .filter(([, n]) => n > 1)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);
  node(
    "p",
    repeated.length
      ? "Recurring tags by morning · " +
          repeated.map(([t, n]) => t + " × " + n).join(" · ")
      : "Use the same tag on two mornings to spot a pattern.",
    box,
  );
  node(
    "p",
    entries[0].rest === "No"
      ? "You logged low rest. Take a break and prioritize sleep."
      : "Rates use logged mornings only. Missed dates are excluded.",
    box,
  );
}
if ($("#stats")) {
  const entries = read("journal", []);
  stats(entries);
  if ($("#entry")) journal(entries);
}
function journal(entries) {
  const form = $("#entry");
  const message = (text) => show("#notice", text);
  let editing;
  function edit(entry) {
    form.reset();
    editing = entry?.date;
    form.elements.date.value = localDate();
    if (entry)
      for (const [k, v] of Object.entries(entry)) form.elements[k].value = v;
    form.hidden = false;
    message("");
    form.elements.title.focus();
  }
  function commit(next) {
    if (JSON.stringify(read("journal", [])) !== JSON.stringify(entries)) {
      return message("Another tab changed the journal. Reload before saving.");
    }
    next.sort((a, b) => b.date.localeCompare(a.date));
    if (!save("journal", next))
      return message("Save failed. Your previous records are unchanged.");
    entries = next;
    form.hidden = true;
    $("#search").value = "";
    render();
    message("Journal updated.");
  }
  function render() {
    stats(entries);
    const list = $("#entries");
    list.replaceChildren();
    const term = $("#search").value.toLowerCase();
    for (const entry of entries.filter((e) =>
      Object.values(e).join(" ").toLowerCase().includes(term),
    )) {
      const row = node("details", "", list);
      node("summary", entry.date + " · " + (entry.title || entry.recall), row);
      node(
        "p",
        entry.recall + " · Lucid? " + entry.lucid + " · Rested? " + entry.rest,
        row,
      );
      node("p", entry.memory, row);
      node("p", "Later thoughts · " + entry.thoughts, row);
      node("p", "Tags · " + entry.tags, row);
      node("button", "Edit", row).onclick = () => edit(entry);
      node("button", "Delete", row).onclick = () => {
        if (confirm("Permanently delete " + entry.date + "?"))
          commit(entries.filter((e) => e !== entry));
      };
    }
    if (!list.children.length && term) node("p", "No matching entries.", list);
  }
  render();
  $("#new").onclick = () => edit();
  $("#cancel").onclick = () => {
    form.hidden = true;
  };
  $("#search").oninput = render;
  form.onsubmit = (event) => {
    event.preventDefault();
    const entry = Object.fromEntries(new FormData(form));
    if (!valid(entry))
      return message(
        "Check the date and fields. Lucid recall needs at least a fragment.",
      );
    const others = entries.filter((e) => e.date !== editing);
    if (others.some((e) => e.date === entry.date))
      return message(
        "Morning already logged. Edit that entry or choose another date.",
      );
    commit([...others, entry]);
  };
  $("#export").onclick = () =>
    download(
      "dream-journal.json",
      JSON.stringify({ version: 1, entries }),
      "application/json",
    );
  $("#import").onclick = () => $("#file").click();
  $("#file").onchange = async (event) => {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    try {
      if (file.size > 8000000) throw Error();
      const data = JSON.parse(await file.text());
      if (
        data.version !== 1 ||
        !Array.isArray(data.entries) ||
        !data.entries.every(valid) ||
        new Set(data.entries.map((e) => e.date)).size !== data.entries.length
      )
        throw Error();
      const fresh = data.entries.filter(
        (item) => !entries.some((e) => e.date === item.date),
      );
      if (!fresh.length)
        return message("No new mornings. Existing dates are kept.");
      if (
        confirm(
          "Add " + fresh.length + " mornings? Existing dates will be skipped.",
        )
      )
        commit([...entries, ...fresh]);
    } catch {
      message("Invalid backup. Choose a Dream Remnant JSON export under 8 MB.");
    }
  };
}
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js").catch(() => {});
