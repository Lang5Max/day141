// Draws the year as two charts that share one time axis: the days left on the account
// after each week, and what each week costs. Plain SVG, built with DOM calls.
import { ACCOUNT_DAYS } from "./rules.js";
import { addDays, monthName, readable } from "./dates.js";
import { days } from "./account.js";

const NS = "http://www.w3.org/2000/svg";
const LEFT = 44;
const TOP = 26;
const BALANCE = 150;
const GAP = 40;
const COST = 74;

function el(name, attributes = {}, text) {
  const node = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attributes)) {
    node.setAttribute(key, value);
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

/** One line on how a week was counted. */
export function weekNote(week) {
  if (week.rule === "none") {
    return "No work that uses the account";
  }
  if (week.rule === "week") {
    return `Counted by week: 2.5 days, instead of ${days(week.byDay)} by day`;
  }
  return week.byWeek === null ? `Counted by day: ${days(week.cost)}. Above 20 hours in lecture time, the flat 2.5 is not open` : `Counted by day: ${days(week.cost)}`;
}

/** Draw into `box`. `onPick` gets the index of a week the visitor clicks. */
export function drawYear(box, { weeks, usedDays, day141, year, picked }, onPick) {
  const width = Math.max(320, box.clientWidth || 960);
  const right = 12;
  const plot = width - LEFT - right;
  const step = plot / weeks.length;
  const height = TOP + BALANCE + GAP + COST + 22;
  const svg = el("svg", { viewBox: `0 0 ${width} ${height}`, width, height, role: "img", "aria-label": `Days left on the account through ${year}. The table below has every week.` });

  // Balance: days left, down to zero and below when the plan is over.
  const lowest = Math.min(0, ...weeks.map((week) => ACCOUNT_DAYS - week.total));
  const floor = lowest < 0 ? Math.floor(lowest / 35) * 35 : 0;
  const y = (left) => TOP + (ACCOUNT_DAYS - left) / (ACCOUNT_DAYS - floor) * BALANCE;
  svg.append(el("text", { x: LEFT, y: 14, class: "chart-title" }, "Days left on the account"));
  for (const tick of [140, 70, 0]) {
    svg.append(el("line", { x1: LEFT, x2: width - right, y1: y(tick), y2: y(tick), class: tick === 0 ? "zero" : "grid" }));
    svg.append(el("text", { x: LEFT - 8, y: y(tick) + 4, class: "tick", "text-anchor": "end" }, tick));
  }
  let line = `M${LEFT},${y(ACCOUNT_DAYS - usedDays)}`;
  weeks.forEach((week, i) => {
    line += `L${(LEFT + (i + 1) * step).toFixed(1)},${y(ACCOUNT_DAYS - week.total).toFixed(1)}`;
  });
  const clipTop = `clip-top-${year}`;
  const defs = el("defs");
  const above = el("clipPath", { id: clipTop });
  above.append(el("rect", { x: 0, y: 0, width, height: y(0) }));
  const below = el("clipPath", { id: `${clipTop}-over` });
  below.append(el("rect", { x: 0, y: y(0), width, height: BALANCE + 20 }));
  defs.append(above, below);
  svg.append(defs);
  svg.append(el("path", { d: line, class: "balance", "clip-path": `url(#${clipTop})` }));
  svg.append(el("path", { d: line, class: "balance over", "clip-path": `url(#${clipTop}-over)` }));

  // Costs, one bar a week.
  const base = TOP + BALANCE + GAP + COST;
  const top = Math.max(5, ...weeks.map((week) => week.cost));
  const barY = (cost) => base - cost / top * (COST - 8);
  svg.append(el("text", { x: LEFT, y: TOP + BALANCE + GAP - 10, class: "chart-title" }, "Days each week costs"));
  for (const tick of [0, 2.5, 5]) {
    svg.append(el("line", { x1: LEFT, x2: width - right, y1: barY(tick), y2: barY(tick), class: tick === 0 ? "axis" : "grid" }));
    svg.append(el("text", { x: LEFT - 8, y: barY(tick) + 4, class: "tick", "text-anchor": "end" }, tick));
  }
  const barWidth = Math.max(2, Math.min(14, step - 2));
  weeks.forEach((week, i) => {
    const x = LEFT + i * step + (step - barWidth) / 2;
    if (week.cost > 0) {
      const barTop = barY(week.cost);
      const r = Math.min(3, barWidth / 2);
      svg.append(el("path", { d: `M${x},${base}V${barTop + r}Q${x},${barTop} ${x + r},${barTop}H${x + barWidth - r}Q${x + barWidth},${barTop} ${x + barWidth},${barTop + r}V${base}Z`, class: `bar ${week.lecture ? "lecture" : "break"}${i === picked ? " picked" : ""}` }));
    }
    const start = week.monday;
    for (let d = 0; d < 7; d += 1) {
      const date = addDays(start, d);
      if (date.endsWith("-01") && date.startsWith(String(year))) {
        const month = Number(date.slice(5, 7)) - 1;
        if (width > 560 || month % 2 === 0) {
          svg.append(el("text", { x: LEFT + (i + d / 7) * step, y: base + 16, class: "tick" }, monthName(month)));
        }
      }
    }
  });

  if (day141) {
    const index = weeks.findIndex((week) => day141 <= addDays(week.monday, 6));
    const x = LEFT + (index + 0.5) * step;
    const flip = x > width - 190;
    svg.append(el("line", { x1: x, x2: x, y1: TOP, y2: base, class: "stamp-line" }));
    const label = `Day 141: ${readable(day141, false)}`;
    svg.append(el("text", { x: flip ? x - 8 : x + 8, y: TOP + 12, class: "stamp-text", "text-anchor": flip ? "end" : "start" }, label));
  }

  // Hover and click cover the full height of a week, much wider than its bar.
  const cursor = el("line", { y1: TOP, y2: base, class: "cursor", visibility: "hidden" });
  svg.append(cursor);
  const tip = document.createElement("div");
  tip.className = "tip";
  tip.hidden = true;
  const indexAt = (event) => {
    const x = (event.clientX - svg.getBoundingClientRect().left) * width / svg.getBoundingClientRect().width;
    return Math.min(weeks.length - 1, Math.max(0, Math.floor((x - LEFT) / step)));
  };
  svg.addEventListener("pointermove", (event) => {
    const i = indexAt(event);
    const week = weeks[i];
    const x = LEFT + (i + 0.5) * step;
    cursor.setAttribute("x1", x);
    cursor.setAttribute("x2", x);
    cursor.setAttribute("visibility", "visible");
    tip.replaceChildren();
    for (const [tag, text] of [["b", `Week ${week.week}, from ${readable(week.monday, false)}`], ["span", `${week.hours} hours, ${week.lecture ? "lecture time" : "semester break"}`], ["span", weekNote(week)], ["span", `${days(ACCOUNT_DAYS - week.total)} left after it`]]) {
      const node = document.createElement(tag);
      node.textContent = text;
      tip.append(node);
    }
    tip.hidden = false;
    tip.style.left = `${Math.min(Math.max(0, x - 110), width - 230)}px`;
  });
  svg.addEventListener("pointerleave", () => {
    tip.hidden = true;
    cursor.setAttribute("visibility", "hidden");
  });
  svg.addEventListener("click", (event) => onPick(indexAt(event)));

  const legend = document.createElement("p");
  legend.className = "legend";
  for (const [kind, text] of [["lecture", "Lecture time"], ["break", "Semester break"]]) {
    const item = document.createElement("span");
    const key = document.createElement("i");
    key.className = kind;
    item.append(key, text);
    legend.append(item);
  }
  box.replaceChildren(legend, svg, tip);
}
