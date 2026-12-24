// The page: shows the plan and turns every control into a call on it.
import { assess, days } from "./account.js";
import { draftJob, questions, readAd } from "./ad-reader.js";
import { drawYear, weekNote } from "./chart.js";
import { addDays, readable, weekdayName } from "./dates.js";
import { EXAMPLES, runExample } from "./example-chat.js";
import { situationFromLink, termsFromLink } from "./job-check.js";
import { ownJobs, plan } from "./plan.js";
import { ACCOUNT_DAYS, CHECKED, KINDS, PERMITS, RULES, YEARS } from "./rules.js";
import { UNIVERSITIES } from "./universities.js";

const $ = (selector) => document.querySelector(selector);
const LEVELS = { stop: "Not allowed", ask: "Settle first", watch: "Know this", ok: "Fine" };
const WEIGHT = { statute: "Law", guidance: "Ministry guidance", authority: "One authority's view" };
const SAMPLE_AD = `Werkstudent (m/w/d) im Lager gesucht!

Wir suchen ab 01.02.2027 Unterstützung für unser Team in der Kommissionierung.
- 24 Stunden pro Woche, verteilt auf 3 Tage pro Woche
- In den Semesterferien gerne bis zu 40 Stunden
- 14,20 € pro Stunde brutto
- Schichten auch am Sonntag möglich
- befristet bis 31.12.2027
Selbstständige Arbeitsweise und gute Deutschkenntnisse setzen wir voraus.`;

let picked = null;
let current = null;
let ad = null;
let linkRead = "";
let trialShown = false;

/** Build an element: make("p", {class: "x"}, "text", child). */
function make(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attributes)) {
    if (key.startsWith("on")) {
      node.addEventListener(key.slice(2), value);
    } else if (value === true) {
      node.setAttribute(key, "");
    } else if (value !== false && value !== null && value !== undefined) {
      node.setAttribute(key, value);
    }
  }
  node.append(...children.filter((child) => child !== null && child !== undefined));
  return node;
}

function options(select, entries, value) {
  select.replaceChildren(...entries.map(([id, label]) => make("option", { value: id }, label)));
  select.value = value;
}

/** Show the site's reason for a refused change, or take the old one away. */
function report(result) {
  const box = $("#form-error");
  box.hidden = result.ok;
  box.textContent = result.ok ? "" : result.reason;
  if (!result.ok) {
    // Put the old value back, and keep the keyboard on the field that was refused.
    refresh();
  }
  return result.ok;
}

const asNumber = (text) => (text.trim() === "" ? 0 : Number(text.replace(",", ".")));

// ---- Inputs ----

function periodRow(list, index, key) {
  const period = list[index];
  const change = (field) => (event) => {
    if (!event.target.value) {
      return;
    }
    const next = list.map((entry) => ({ ...entry }));
    next[index][field] = event.target.value;
    report(plan.setSituation({ [key]: next }));
  };
  const label = key === "lectures" ? "Lectures" : "Off";
  return make("div", { class: "period" },
    make("input", { type: "date", value: period.from, "aria-label": `${label} ${index + 1}, first day`, onchange: change("from") }),
    make("span", {}, "to"),
    make("input", { type: "date", value: period.to, "aria-label": `${label} ${index + 1}, last day`, onchange: change("to") }),
    make("button", { type: "button", class: "quiet small", "aria-label": `Take out ${label.toLowerCase()} ${index + 1}`, onclick: () => report(plan.setSituation({ [key]: list.filter((_, i) => i !== index) })) }, "Remove"));
}

function hoursRow(job, key, label) {
  const total = job[key].reduce((a, b) => a + b, 0);
  return make("tr", {},
    make("th", { scope: "row" }, label),
    ...job[key].map((value, i) => make("td", {}, make("input", {
      type: "text", inputmode: "decimal", value: value || "", "aria-label": `${label}, ${weekdayName(i)}, hours`,
      onchange: (event) => {
        const hours = [...job[key]];
        hours[i] = asNumber(event.target.value);
        report(plan.setJob({ id: job.id, [key]: hours }));
      },
    }))),
    make("td", { class: "sum" }, String(Math.round(total * 100) / 100)));
}

function jobCard(job) {
  const set = (field, read = (value) => value) => (event) => report(plan.setJob({ id: job.id, [field]: read(event.target.value) }));
  const kind = make("select", { onchange: set("kind") });
  options(kind, Object.entries(KINDS), job.kind);
  return make("fieldset", { class: "job" },
    make("legend", {}, job.name || "Job"),
    job.open?.length ? make("p", { class: "guess" }, `Still a guess: ${job.open.map((id) => ({ hours: "hours", days: "days a week", kind: "kind of work" })[id]).join(", ")}. `, make("button", { type: "button", class: "quiet small", onclick: () => report(plan.setJob({ id: job.id, open: [] })) }, "It is right")) : null,
    make("div", { class: "grid2" },
      make("label", {}, "Name ", make("input", { type: "text", maxlength: 60, value: job.name, onchange: set("name") })),
      make("label", {}, "Kind of work ", kind),
      make("label", {}, "First day ", make("input", { type: "date", value: job.from, onchange: set("from") })),
      make("label", {}, "Last day ", make("input", { type: "date", value: job.to, onchange: set("to") })),
      make("label", {}, "Pay an hour before tax, € ", make("input", { type: "text", inputmode: "decimal", value: job.rate ?? "", onchange: set("rate", (value) => (value.trim() === "" ? null : asNumber(value))) }))),
    make("div", { class: "scroll" }, make("table", { class: "hours" },
      make("caption", {}, "Hours a day, without breaks"),
      make("thead", {}, make("tr", {}, make("td", {}), ...Array.from({ length: 7 }, (_, i) => make("th", { scope: "col" }, weekdayName(i))), make("th", { scope: "col" }, "Week"))),
      make("tbody", {}, hoursRow(job, "lectureHours", "Lecture time"), hoursRow(job, "breakHours", "Semester break")))),
    make("button", { type: "button", class: "quiet small", onclick: () => {
      report(plan.dropJob(job.id));
      $("#add-job").focus({ preventScroll: true });
    } }, "Take this job out"));
}

function renderInputs() {
  const { situation, jobs } = plan.data;
  options($("#permit"), Object.entries(PERMITS), situation.permit);
  options($("#year-select"), YEARS.map((year) => [year, year]), situation.year);
  options($("#university"), [["", "Another, I enter the dates"], ...Object.entries(UNIVERSITIES).map(([id, entry]) => [id, entry.name])], situation.university || "");
  $("#used").value = situation.usedDays;
  const university = UNIVERSITIES[situation.university];
  $("#lecture-source").replaceChildren(...(university
    ? ["From ", make("a", { href: university.url, rel: "noopener" }, university.name), ". Change them if your department differs."]
    : ["Enter the first and last day of lectures. Your university publishes them."]));
  $("#lectures").replaceChildren(...situation.lectures.map((_, i) => periodRow(situation.lectures, i, "lectures")));
  $("#days-off").replaceChildren(...situation.daysOff.map((_, i) => periodRow(situation.daysOff, i, "daysOff")));
  $("#jobs").replaceChildren(...jobs.map(jobCard));
  if (!jobs.length) {
    $("#jobs").append(make("p", { class: "hint" }, "No job yet. Read an ad above or add one by hand."));
  }
  $("#example-note").hidden = !jobs.some((job) => job.sample);
}

// ---- Result ----

function ruleLinks(ids) {
  return make("span", { class: "cites" }, ...ids.map((id) => make("a", { href: `#rule-${id}`, onclick: () => { $(`#rule-${id}`).open = true; } }, RULES[id].source)));
}

/** With no job of their own yet, visitors see the job from the ad or link in full. */
function renderOutcome() {
  const { situation, jobs } = plan.data;
  const example = jobs.some((job) => job.sample);
  const trial = ad && !ownJobs(plan.data).length ? assess(situation, [draftJob(ad.terms, situation.year, ad.linked ? "The linked job" : undefined).job]) : null;
  trialShown = Boolean(trial?.ok);
  current = trialShown ? trial : plan.assess();
  $("#example-tag").hidden = !trial?.ok && !example;
  $("#example-tag").textContent = trial?.ok ? `${ad.linked ? "The job you came from" : "The job in this ad"}, not in your plan yet` : "Example, not your plan";
  $("#result").dataset.verdict = trial?.ok || jobs.length ? current.verdict : "ok";
  renderResult();
  renderYear();
}

function renderResult() {
  const result = current;
  const study = plan.data.situation.permit === "study";
  $("#headline").textContent = result.headline;
  const balance = $("#balance");
  balance.replaceChildren();
  if (study) {
    const over = result.account.left < 0;
    balance.append(
      make("p", { class: "big" }, make("b", {}, String(result.account.used)), " of 140 days"),
      make("div", { class: "meter", role: "img", "aria-label": `${result.account.used} of 140 days used` }, make("i", { class: over ? "over" : "", style: `width:${Math.min(100, result.account.used / ACCOUNT_DAYS * 100)}%` })),
      make("p", {}, over ? `The account runs out. Day 141 is ${readable(result.account.day141)}.` : `${days(result.account.left)} left in ${plan.data.situation.year}.`));
  }
  $("#checks").replaceChildren(...result.checks.map((check) => make("li", { class: check.level },
    make("span", { class: "level" }, LEVELS[check.level]),
    make("div", {}, make("h3", {}, check.title), make("p", {}, check.text, check.id === "insurance" ? " " : null, check.id === "insurance" ? make("a", { href: "https://ankommen-insurance.pages.dev/", rel: "noopener" }, "Read about student health insurance.") : null), ruleLinks(check.rules)))));
  $("#fixes").replaceChildren();
  if (result.fixes.length) {
    $("#fixes").append(make("h3", {}, "What would make it fit"), make("ul", { class: "plain" }, ...result.fixes.map((fix) => make("li", {}, fix.text))));
  }
}

// ---- Year ----

function pick(index) {
  picked = index;
  renderYear();
}

function renderWeek() {
  const box = $("#week");
  if (picked === null) {
    box.replaceChildren(make("p", { class: "hint" }, "Click a week to write down what you really worked. The immigration office can ask you for that record."));
    return;
  }
  const week = current.weeks[picked];
  const { log, year } = plan.data.situation;
  const fields = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(week.monday, i);
    const logged = Object.hasOwn(log, date);
    return make("label", { class: logged ? "logged" : "" }, readable(date, false), make("input", {
      type: "text", inputmode: "decimal", value: week.byWeekday[i], disabled: !date.startsWith(String(year)),
      onchange: (event) => report(plan.logDay(date, event.target.value.trim() === "" ? null : asNumber(event.target.value))),
    }), make("small", {}, logged ? "written down" : "planned"));
  });
  box.replaceChildren(make("div", { class: "week-panel" },
    make("div", { class: "week-head" },
      make("h3", {}, `Week ${week.week}: ${week.hours} hours cost ${days(week.cost)}`),
      make("div", { class: "row" },
        make("button", { type: "button", class: "quiet small", disabled: picked === 0, onclick: () => pick(picked - 1) }, "Week before"),
        make("button", { type: "button", class: "quiet small", disabled: picked === current.weeks.length - 1, onclick: () => pick(picked + 1) }, "Week after"),
        make("button", { type: "button", class: "quiet small", onclick: () => pick(null) }, "Close"))),
    make("p", {}, `${weekNote(week)}. ${week.lecture ? "Lecture time" : "Semester break"}.`),
    make("div", { class: "week-days" }, ...fields),
    make("p", { class: "hint" }, "Enter the hours you really worked in jobs that use the account. 0 is a day off. Empty goes back to the plan.")));
}

function renderYear() {
  const { situation } = plan.data;
  const study = situation.permit === "study";
  $("#chart").hidden = !study;
  $("#year-lead").textContent = !study
    ? "The account applies to student permits only. The table still shows your weekly hours."
    : current.savedByWeekRule > 0
      ? `Counting each week the cheaper way saves you ${days(current.savedByWeekRule)} this year.`
      : "In this plan, counting by day is never dearer than the flat 2.5 days a week.";
  if (study) {
    drawYear($("#chart"), { weeks: current.weeks, usedDays: situation.usedDays, day141: current.account.day141, year: situation.year, picked }, pick);
  }
  renderWeek();
  $("#table").replaceChildren(make("table", {},
    make("thead", {}, make("tr", {}, ...["Week", "From", "Time", "Hours", "By day", "By week", "Costs", "Total"].map((title) => make("th", { scope: "col" }, title)), make("td", {}))),
    make("tbody", {}, ...current.weeks.map((week, i) => make("tr", { class: week.total > ACCOUNT_DAYS && study ? "over" : "" },
      ...[week.week, readable(week.monday, false), week.lecture ? "Lectures" : "Break", week.hours, week.byDay, week.byWeek ?? "not open", week.cost, week.total].map((value) => make("td", {}, String(value))),
      make("td", {}, make("button", { type: "button", class: "quiet small", "aria-label": `Open week ${week.week}`, onclick: () => { pick(i); $("#week").scrollIntoView({ block: "center" }); $("#week").focus({ preventScroll: true }); } }, "Open")))))));
}

function csv() {
  const { situation } = plan.data;
  const head = ["week", "monday", "period", ...Array.from({ length: 7 }, (_, i) => `${weekdayName(i)} hours`), "week hours", "days by day", "days by week", "days counted", "days used so far", "days written down"];
  const rows = current.weeks.map((week) => [week.week, week.monday, week.lecture ? "lecture" : "break", ...week.byWeekday, week.hours, week.byDay, week.byWeek ?? "", week.cost, week.total, week.byWeekday.filter((_, i) => Object.hasOwn(situation.log, addDays(week.monday, i))).length]);
  const url = URL.createObjectURL(new Blob([[head, ...rows].map((row) => row.join(",")).join("\r\n")], { type: "text/csv" }));
  const link = make("a", { href: url, download: `working-days-${situation.year}${trialShown ? "-if-you-take-this-job" : ""}.csv` });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---- Job ad ----

/** The fields of a reading: what the ad says, and what the visitor corrects. */
const AD_FIELDS = [
  ["kind", "Kind of work"],
  ["hoursPerWeek", "Hours a week, lecture time"],
  ["breakHoursPerWeek", "Hours a week, semester break"],
  ["daysPerWeek", "Days a week"],
  ["rate", "Pay an hour before tax, €"],
  ["from", "First day"],
  ["to", "Last day"],
];

function readTheAd() {
  const reading = readAd($("#ad").value, plan.data.situation.year);
  if (!reading.ok) {
    ad = null;
    $("#ad-result").replaceChildren(make("p", { class: "error" }, reading.reason));
    renderOutcome();
    return;
  }
  ad = { ...reading, terms: { ...reading.terms }, edited: new Set() };
  renderAd();
}

/** Open a job another site linked to. Nothing is added to the plan until the visitor says so. */
function readTheLink() {
  // Coming back from a rule must not undo what the visitor corrected.
  if (!location.hash.startsWith("#job?") || (ad && linkRead === location.hash)) {
    return;
  }
  linkRead = location.hash;
  const terms = termsFromLink(location.hash);
  if (!terms) {
    ad = null;
    $("#ad-result").replaceChildren(make("p", { class: "error" }, "This link holds no job terms this page can read. Paste the ad instead."));
    renderOutcome();
    return;
  }
  // The board's word on the student counts only for visitors who saved nothing here.
  ad = null;
  plan.showStudent(situationFromLink(location.hash));
  ad = { facts: [], warnings: [], terms, edited: new Set(), linked: true };
  renderAd();
  $("#ad-result").scrollIntoView({ block: "start" });
}

/** One field of the reading, with the words it was read from or the guess in its place. */
function adField([key, label], job) {
  const { terms, facts, edited } = ad;
  const quote = facts.find((fact) => fact.field === key) || facts.find((fact) => (key === "rate" && fact.field === "monthly") || (key === "to" && fact.field === "from" && terms.to));
  const known = terms[key] !== undefined && terms[key] !== null && !(key === "kind" && terms.kindUnclear);
  const guess = { hoursPerWeek: "20", daysPerWeek: String(job.lectureHours.filter(Boolean).length), breakHoursPerWeek: "the same", from: readable(job.from), to: readable(job.to), kind: "a normal job" }[key];
  const change = (event) => {
    const value = event.target.value.trim();
    const number = !["kind", "from", "to"].includes(key);
    edited.add(key);
    if (key === "kind") {
      terms.kindUnclear = false;
    }
    if (key === "hoursPerWeek") {
      delete terms.hoursLeast;
    }
    if (key === "daysPerWeek" && value !== "") {
      // 3.5 days are 3 in one week and 4 in the next. Count the dearer one.
      terms[key] = Math.min(7, Math.max(1, Math.ceil(asNumber(value) || 1)));
    } else
    if (value === "") {
      delete terms[key];
    } else {
      terms[key] = number ? asNumber(value) : value;
    }
    renderAd();
    $(`#ad-${key}`).focus({ preventScroll: true });
  };
  let input;
  if (key === "kind") {
    input = make("select", { id: "ad-kind", onchange: change });
    options(input, [["", "Not clear yet"], ...Object.entries(KINDS)], known ? terms.kind : "");
  } else {
    const date = key === "from" || key === "to";
    input = make("input", { id: `ad-${key}`, type: date ? "date" : "text", inputmode: date ? null : "decimal", value: known ? terms[key] : "", onchange: change });
  }
  const missing = ad.linked ? "Not in the link." : "Not in the ad.";
  const source = edited.has(key) ? "Set by you"
    : known && ad.linked ? "From the link"
    : known && quote ? make("q", {}, quote.quote)
      : guess ? `${missing} Counted as ${guess}.` : missing;
  return make("label", { class: known ? "" : "open" }, `${label} `, input, make("small", {}, source));
}

function renderAd() {
  const box = $("#ad-result");
  const { year } = plan.data.situation;
  const own = ownJobs(plan.data);
  const { job, guesses } = draftJob(ad.terms, year, ad.linked ? "The linked job" : undefined, own);
  const preview = assess(plan.data.situation, [...own, { ...job, id: "preview" }]);
  const add = make("button", { type: "button", disabled: !preview.ok, onclick: () => {
    const kept = ad;
    const { terms } = ad;
    ad = null;
    if (!report(plan.setJob(job))) {
      ad = kept;
      renderAd();
    } else {
      if (location.hash.startsWith("#job?")) {
        // A reload must not offer the same job again.
        history.replaceState(null, "", location.pathname + location.search);
      }
      box.replaceChildren(make("p", { class: "hint", id: "ad-added" }, "Added to your jobs below. You can change it there."));
      askEmployer(terms);
      $("#result").focus({ preventScroll: true });
      $("#result").scrollIntoView({ block: "nearest" });
    }
  } }, own.length ? "Add it to my jobs" : "Check this job");
  const reasons = preview.ok ? preview.checks.filter((check) => check.level === preview.verdict).map((check) => check.title) : [];
  const spreadNote = guesses.find((guess) => guess.startsWith("its days"));
  const answer = preview.ok
    ? make("p", { class: `preview ${preview.verdict}` }, make("b", {}, preview.headline), ` ${reasons.join(". ")}.${preview.account && preview.verdict !== "ok" ? ` ${preview.account.used} of 140 days in ${year}.` : ""}`)
    : make("p", { class: "error" }, preview.reason);
  box.replaceChildren(...[
    make("h3", {}, ad.linked ? "The job you came from" : "What the ad says"),
    ad.linked ? answer : null,
    make("p", { class: "hint" }, ad.linked ? "Another site sent these terms. They are counted with the university and the days used under “About you”, so check those." : "Correct anything that is wrong. The answer follows."),
    make("div", { class: "grid2 ad-fields" }, ...AD_FIELDS.map((field) => adField(field, job))),
    ...ad.warnings.map((warning) => make("p", { class: "warning" }, warning.text)),
    ad.linked ? null : answer,
    spreadNote ? make("p", { class: "hint" }, `Counted together with your other jobs: ${spreadNote}.`) : null,
    add,
  ].filter(Boolean));
  askEmployer(ad.terms);
  renderOutcome();
}

/** Questions on what the ad leaves open, ready to send. */
function askEmployer(terms) {
  const box = $("#ad-result");
  const open = questions(terms);
  if (open.length) {
    const german = open.map((question) => question.de).join("\n");
    box.append(make("details", { class: "questions", open: true },
      make("summary", {}, "Ask the employer"),
      make("ul", { class: "plain" }, ...open.map((question) => make("li", {}, make("span", { lang: "de" }, question.de), make("small", {}, question.en)))),
      make("button", { type: "button", class: "quiet small", onclick: async (event) => {
        const button = event.target;
        try {
          await navigator.clipboard.writeText(german);
          button.textContent = "Copied";
        } catch {
          button.textContent = "Copying is blocked. Select the text instead.";
        }
      } }, "Copy in German")));
  }
}

// ---- Rules ----

function renderRules() {
  $("#rules-lead").textContent = `Each answer above links to one of these. The quotes were compared with their sources on ${readable(CHECKED)}.`;
  $("#rule-list").replaceChildren(...Object.entries(RULES).map(([id, rule]) => make("details", { id: `rule-${id}` },
    make("summary", {}, make("b", {}, rule.title), make("span", {}, WEIGHT[rule.kind])),
    make("p", {}, rule.plain),
    make("blockquote", { lang: "de" }, rule.quote),
    make("p", {}, make("a", { href: rule.url, rel: "noopener" }, rule.source)))));
}

// ---- Example conversation ----

function showExample(example) {
  const { ask, lang, calls, answer, rule } = runExample(example);
  $("#example-chat").replaceChildren(
    make("p", { class: "said visitor", lang }, make("b", {}, "Visitor"), ask),
    ...calls.map(({ agent, name, args, result }) => make("details", { class: "call" },
      make("summary", {}, make("b", {}, agent), " calls ", make("code", {}, name)),
      make("pre", { tabindex: "0", role: "region", "aria-label": `Call and result of ${name}` }, `${name}(${JSON.stringify(args, null, 2)})\n\n${JSON.stringify(result, null, 2)}`))),
    make("p", { class: "said", lang }, make("b", {}, "Day 141"), answer, " ",
      make("q", { lang: "de" }, rule.quote), " ", make("a", { href: rule.url, rel: "noopener" }, rule.source)));
}

// ---- Start ----

function render() {
  renderInputs();
  renderOutcome();
  $("#undo").disabled = plan.history.length === 0;
  $("#clear").disabled = Boolean(plan.data.example);
}

/** Redraw, and keep the keyboard where it was although the controls are new. */
function refresh() {
  const active = document.activeElement;
  const label = active?.getAttribute("aria-label") || active?.closest("label")?.firstChild?.textContent;
  const area = active?.closest("#jobs, #week, #lectures, #days-off");
  render();
  if (ad) {
    renderAd();
  }
  if (area && label) {
    const match = [...area.querySelectorAll("input, select, button")].find((node) => (node.getAttribute("aria-label") || node.closest("label")?.firstChild?.textContent) === label);
    match?.focus({ preventScroll: true });
  }
}

$("#permit").addEventListener("change", (event) => report(plan.setSituation({ permit: event.target.value })));
$("#year-select").addEventListener("change", (event) => {
  picked = null;
  report(plan.setSituation({ year: Number(event.target.value) }));
});
$("#university").addEventListener("change", (event) => {
  report(plan.setSituation({ university: event.target.value || null }));
  if (!event.target.value) {
    $("#dates-details").open = true;
  }
});
$("#used").addEventListener("change", (event) => report(plan.setSituation({ usedDays: asNumber(event.target.value) })));
$("#add-lecture").addEventListener("click", () => {
  const year = plan.data.situation.year;
  report(plan.setSituation({ lectures: [...plan.data.situation.lectures, { from: `${year}-04-12`, to: `${year}-07-16` }] }));
});
$("#add-off").addEventListener("click", () => {
  const year = plan.data.situation.year;
  report(plan.setSituation({ daysOff: [...plan.data.situation.daysOff, { from: `${year}-08-02`, to: `${year}-08-15` }] }));
});
$("#add-job").addEventListener("click", () => report(plan.setJob(draftJob({ kind: "regular", hoursPerWeek: 16 }, plan.data.situation.year, `Job ${ownJobs(plan.data).length + 1}`, ownJobs(plan.data)).job)));
$("#read-ad").addEventListener("click", readTheAd);
$("#sample-ad").addEventListener("click", () => {
  $("#ad").value = SAMPLE_AD;
  readTheAd();
});
$("#undo").addEventListener("click", () => report(plan.undo()));
$("#csv").addEventListener("click", csv);
$("#print").addEventListener("click", () => {
  $("#table-details").open = true;
  window.print();
});
$("#clear").addEventListener("click", async () => {
  // The same dialog the assistant's request opens.
  const { AssistantMount } = await import("../site.js");
  const args = { expectedVersion: plan.version };
  const content = AssistantMount.dialogContent({ action: "clear_plan", origin: location.origin, effect: "irreversible", arguments: args });
  if (await new Promise((resolve) => { AssistantMount.openDialog(content, resolve); })) {
    picked = null;
    report(plan.clear(args.expectedVersion));
  }
});
$("#network-url").textContent = new URL("day141", document.baseURI).href;
plan.subscribe(refresh);
$("#examples").append(...EXAMPLES.map((example) => make("button", { type: "button", class: "quiet small", lang: example.lang || "en", onclick: () => showExample(example) }, example.ask)));
renderRules();
render();
readTheLink();
window.addEventListener("hashchange", readTheLink);
let width = window.innerWidth;
window.addEventListener("resize", () => {
  if (window.innerWidth !== width) {
    width = window.innerWidth;
    renderYear();
  }
});
