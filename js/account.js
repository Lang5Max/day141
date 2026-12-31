// The working-day account of § 16b (3) AufenthG, and the checks around it.
// Pure functions: no page, no clock, no model. The page, the assistant and other agent
// sites all get their numbers from here.
import { ACCOUNT_DAYS, FLAT_WEEK, KINDS, MINIMUM_WAGE, PERMITS, WEEK_HOURS, YEARS, minijobLimit } from "./rules.js";
import { UNIVERSITIES, lecturesOf } from "./universities.js";
import { addDays, daysBetween, isDate, isoWeek, mondayOf, readable, weekday } from "./dates.js";

/** Longest legal week: ten hours on six working days (§§ 3 and 11 (2) ArbZG). */
const LONGEST_WEEK = 60;
/** Stretches of the year that lie in lecture time at nearly every German university. */
const TERMS = [
  { name: "January", from: "01-11", to: "01-29" },
  { name: "May and June", from: "05-03", to: "06-30" },
  { name: "November", from: "11-02", to: "11-30" },
];
const GUESSED = { hours: "the hours a week", days: "the days a week", kind: "the kind of work" };
const FREE_KINDS = ["campus", "mandatory_internship"];
const round = (value) => Math.round(value * 100) / 100;
const sum = (list) => list.reduce((total, value) => total + value, 0);
const euro = (value) => `€${value.toFixed(2)}`;

/** Days as people say them: "2.5 days", "1 day". */
export function days(value) {
  return `${round(value)} ${value === 1 ? "day" : "days"}`;
}

/** What one day costs when counted by day. */
export function dayCost(hours) {
  if (hours <= 0) {
    return 0;
  }
  return hours <= 4 ? 0.5 : 1;
}

/**
 * Check a situation and jobs before anything is computed.
 * Returns the first problem as {ok: false, reason, field}, or {ok: true}.
 */
export function validate(situation, jobs) {
  const refuse = (reason, field) => ({ ok: false, reason, field });
  if (!Object.hasOwn(PERMITS, situation.permit)) {
    return refuse("Choose which permit you have.", "permit");
  }
  if (!YEARS.includes(situation.year)) {
    return refuse(`This site knows the rules for ${YEARS.join(" and ")}.`, "year");
  }
  if (!Number.isFinite(situation.usedDays) || situation.usedDays < 0 || situation.usedDays > 366) {
    return refuse("Days already used must be between 0 and 366.", "usedDays");
  }
  if (Math.round(situation.usedDays * 2) !== situation.usedDays * 2) {
    return refuse("Days already used go in half-day steps, such as 12.5.", "usedDays");
  }
  for (const [name, list] of [["lectures", situation.lectures], ["daysOff", situation.daysOff]]) {
    for (const period of list) {
      if (!isDate(period.from) || !isDate(period.to) || period.from > period.to) {
        return refuse(`Each ${name === "lectures" ? "lecture period" : "time off"} needs a first day and a last day, in that order.`, name);
      }
      if (daysBetween(period.from, period.to) > 400) {
        return refuse("A period can be at most 400 days long.", name);
      }
    }
  }
  for (const job of jobs) {
    if (!Object.hasOwn(KINDS, job.kind)) {
      return refuse("Choose what kind of work it is.", "kind");
    }
    if (!isDate(job.from) || !isDate(job.to) || job.from > job.to) {
      return refuse("The job needs a first day and a last day, in that order.", "from");
    }
    for (const key of ["lectureHours", "breakHours"]) {
      const hours = job[key];
      if (!Array.isArray(hours) || hours.length !== 7 || hours.some((h) => !Number.isFinite(h) || h < 0 || h > 24)) {
        return refuse("Hours need one number from 0 to 24 for each weekday, Monday to Sunday.", key);
      }
    }
    if (sum(job.lectureHours) + sum(job.breakHours) === 0) {
      return refuse("Enter the hours on at least one weekday.", "lectureHours");
    }
    if (job.rate !== null && (!Number.isFinite(job.rate) || job.rate < 0 || job.rate > 1000)) {
      return refuse("The hourly pay must be a number of euros.", "rate");
    }
  }
  return { ok: true };
}

const inside = (periods, date) => periods.some((period) => date >= period.from && date <= period.to);

/** A week is lecture time as soon as one of its days, Monday to Friday, is. */
export function isLectureWeek(monday, lectures) {
  for (let i = 0; i < 5; i += 1) {
    if (inside(lectures, addDays(monday, i))) {
      return true;
    }
  }
  return false;
}

/** The parts of the year with no lecture dates although a job has hours then. */
export function missingTerms(situation, jobs) {
  const { year, lectures, university } = situation;
  return TERMS.filter(({ name, from, to }) => {
    const [first, last] = [`${year}-${from}`, `${year}-${to}`];
    return !(name === "January" && UNIVERSITIES[university]?.noJanuary)
      && !lectures.some((period) => period.from <= last && period.to >= first)
      && jobs.some((job) => !FREE_KINDS.includes(job.kind) && job.from <= last && job.to >= first);
  }).map((term) => term.name);
}

/** The hours one job has on one day. Time off is zero. */
function plannedHours(job, date, lecture, daysOff) {
  if (date < job.from || date > job.to || inside(daysOff, date)) {
    return 0;
  }
  return (lecture ? job.lectureHours : job.breakHours)[weekday(date)];
}

/**
 * What a week costs after some of its days, counted the cheaper way.
 * `counted` holds the week's hours by weekday; `inYear` marks days of the account's year.
 */
function weekCost(counted, inYear, lecture) {
  const byDay = sum(counted.map((hours, i) => (inYear[i] ? dayCost(hours) : 0)));
  const hours = round(sum(counted));
  const byWeek = !lecture || hours <= WEEK_HOURS ? FLAT_WEEK : null;
  if (byDay === 0) {
    return { byDay, byWeek, cost: 0, rule: "none" };
  }
  if (byWeek !== null && byWeek < byDay) {
    return { byDay, byWeek, cost: byWeek, rule: "week" };
  }
  return { byDay, byWeek, cost: byDay, rule: "day" };
}

/** Work through every calendar week of the year. */
export function runAccount(situation, jobs) {
  const { year, lectures, daysOff, log = {} } = situation;
  const first = `${year}-01-01`;
  const last = `${year}-12-31`;
  const weeks = [];
  let used = situation.usedDays;
  let lastGoodDay = null;
  let day141 = used > ACCOUNT_DAYS ? first : null;
  for (let monday = mondayOf(first); monday <= last; monday = addDays(monday, 7)) {
    const lecture = isLectureWeek(monday, lectures);
    const dates = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
    const inYear = dates.map((date) => date >= first && date <= last);
    const counted = [];
    const all = [];
    let exempt = 0;
    for (const date of dates) {
      let account = 0;
      let free = 0;
      for (const job of jobs) {
        const hours = plannedHours(job, date, lecture, daysOff);
        if (FREE_KINDS.includes(job.kind)) {
          free += hours;
          exempt += job.kind === "mandatory_internship" ? hours : 0;
        } else if (job.kind !== "freelance") {
          account += hours;
        }
      }
      // Hours the visitor wrote down for a day replace the plan for it.
      if (Object.hasOwn(log, date)) {
        account = log[date];
      }
      counted.push(account);
      all.push(account + free);
    }
    const result = weekCost(counted, inYear, lecture);
    if (day141 === null && used + result.cost > ACCOUNT_DAYS) {
      // Find the first working day that no longer fits, counting the week day by day.
      for (let i = 0; i < 7; i += 1) {
        const soFar = counted.map((hours, j) => (j <= i ? hours : 0));
        if (inYear[i] && counted[i] > 0 && used + weekCost(soFar, inYear, lecture).cost > ACCOUNT_DAYS) {
          day141 = dates[i];
          break;
        }
      }
    }
    used += result.cost;
    if (used <= ACCOUNT_DAYS && result.cost > 0) {
      lastGoodDay = dates.filter((_, i) => inYear[i] && counted[i] > 0).at(-1);
    }
    weeks.push({
      week: isoWeek(monday),
      monday,
      lecture,
      hours: round(sum(counted)),
      allHours: round(sum(all)),
      // Mandatory internships do not count toward the student insurance hours limit.
      insuredHours: round(sum(all) - exempt),
      byWeekday: counted,
      allByWeekday: all,
      inYear,
      ...result,
      total: used,
    });
  }
  return { weeks, used, left: ACCOUNT_DAYS - used, day141, lastGoodDay };
}

/**
 * What a job does in the calendar years this answer is not about. Every year has its own
 * 140 days, so a job that fits one year can break the next.
 */
function addOtherYears(add, situation, jobs) {
  const study = situation.permit === "study";
  const { year } = situation;
  const paid = jobs.filter((job) => job.kind !== "freelance");
  const last = paid.reduce((latest, job) => (job.to > latest ? job.to : latest), "");
  for (const other of YEARS.filter((entry) => entry !== year)) {
    const there = paid.filter((job) => job.from <= `${other}-12-31` && job.to >= `${other}-01-01`);
    // Jobs that only run in the other year have no part in this one.
    if (!there.some((job) => job.from <= `${year}-12-31` && job.to >= `${year}-01-01`)) {
      continue;
    }
    const kept = situation.years?.[other];
    const lectures = (kept?.university === situation.university && kept?.lectures) || (situation.university ? lecturesOf(situation.university, other) : []);
    const then = { ...situation, year: other, usedDays: 0, daysOff: [], log: {}, ...kept, lectures };
    const { used } = runAccount(then, there);
    if (study && used > ACCOUNT_DAYS) {
      add("stop", "other_year", `Over the account in ${other} by ${days(used - ACCOUNT_DAYS)}`, `The plan also runs in ${other} and costs ${days(used)} there. Every calendar year has its own 140 days. Switch the year to see it week by week.`, ["account", "calendar_year"]);
    } else if (study && missingTerms(then, there).length) {
      add("ask", "other_year", `No lecture dates for ${other}`, `The plan also runs in ${other}. Switch the year and add your university's lecture periods.`, ["calendar_year", "week_count"]);
    } else if (study && there.some((job) => !FREE_KINDS.includes(job.kind))) {
      add("ok", "other_year", `${other}: ${days(used)} of 140 used`, `The plan also runs in ${other}, which has its own 140 days.`, ["calendar_year"]);
    }
    for (const job of there) {
      if (job.rate !== null && job.kind !== "mandatory_internship" && !(job.kind === "voluntary_internship" && daysBetween(job.from, job.to) <= 92) && job.rate < MINIMUM_WAGE[other] && job.rate >= MINIMUM_WAGE[year]) {
        add("stop", "pay_low", `${job.name || "This job"}: pays less than the ${other} minimum wage`, `${euro(job.rate)} an hour is below ${euro(MINIMUM_WAGE[other])}, the minimum in ${other}.`, ["minimum_wage"]);
      }
    }
  }
  const next = YEARS.at(-1) + 1;
  if (last >= `${next}-01-01`) {
    const later = paid.filter((job) => job.to >= `${next}-01-01`);
    // Treat the whole unknown year as lecture time. What fits then fits any year.
    const { used } = runAccount({ ...situation, year: next, usedDays: 0, daysOff: [], log: {}, lectures: [{ from: `${next}-01-01`, to: `${next}-12-31` }] }, later);
    const safe = !study || used <= ACCOUNT_DAYS;
    add(safe ? "watch" : "ask", "later_year", `The time from ${next} on is not checked`, `${safe ? (study ? "The days would fit there too under the same rules." : "") : "These hours may be too many there."} The ${next} minimum wage and lecture dates are not on this site yet. Check again before that year starts.`.trim(), ["calendar_year"]);
  }
}

/** Cap the hours in lecture weeks at 20 by shortening each day in proportion. */
function capped(job) {
  const total = sum(job.lectureHours);
  if (total <= WEEK_HOURS) {
    return job;
  }
  return { ...job, lectureHours: job.lectureHours.map((hours) => Math.floor(hours * WEEK_HOURS / total * 100) / 100) };
}

/** Ways to bring a plan that breaks the account back under 140 days. */
function fixes(situation, jobs, account) {
  const list = [];
  const over = account.used - ACCOUNT_DAYS;
  const heavy = account.weeks
    .filter((week) => week.lecture && week.byWeek === null && week.cost > FLAT_WEEK)
    .map((week) => week.cost - FLAT_WEEK)
    .sort((a, b) => b - a);
  let saved = 0;
  let count = 0;
  while (saved < over && count < heavy.length) {
    saved += heavy[count];
    count += 1;
  }
  if (saved >= over) {
    const all = count === heavy.length;
    list.push({
      id: "cap_weeks",
      text: `Work 20 hours or less in ${all ? "all" : `at least ${count} of the`} ${heavy.length} lecture weeks that are above 20 hours now. Each one then costs 2.5 days at most.`,
      weeks: count,
    });
  }
  const counting = jobs.filter((job) => !FREE_KINDS.includes(job.kind) && job.kind !== "freelance");
  if (counting.length === 1 && Object.keys(situation.log || {}).length === 0) {
    const cappedPlan = runAccount(situation, [capped(counting[0])]);
    if (cappedPlan.used <= ACCOUNT_DAYS && heavy.length) {
      list.push({
        id: "cap_all",
        text: `Cap every lecture week at 20 hours. The year then costs ${days(cappedPlan.used)}, and ${days(cappedPlan.left)} stay free.`,
        used: cappedPlan.used,
      });
    }
  }
  if (account.lastGoodDay) {
    list.push({
      id: "stop_early",
      text: `Keep the hours and stop for the year on ${readable(account.lastGoodDay)}, the last working day of the last week that still fits.`,
      date: account.lastGoodDay,
    });
  }
  return list;
}

/** Average gross pay per month over the job's days in the year. */
export function monthlyPay(job, situation) {
  if (!job.rate) {
    return null;
  }
  const from = job.from > `${situation.year}-01-01` ? job.from : `${situation.year}-01-01`;
  const to = job.to < `${situation.year}-12-31` ? job.to : `${situation.year}-12-31`;
  if (from > to) {
    return null;
  }
  let hours = 0;
  let count = 0;
  for (let date = from; date <= to; date = addDays(date, 1)) {
    const lecture = isLectureWeek(mondayOf(date), situation.lectures);
    hours += (lecture ? job.lectureHours : job.breakHours)[weekday(date)];
    count += 1;
  }
  return Math.round(hours * job.rate / (count / (365.25 / 12)));
}

/**
 * Judge a whole plan.
 * Each check has a level: "stop" (not allowed as planned), "ask" (settle it before you
 * sign), "watch" (allowed, with something to know) or "ok".
 */
export function assess(situation, jobs) {
  const valid = validate(situation, jobs);
  if (!valid.ok) {
    return valid;
  }
  const account = runAccount(situation, jobs);
  const checks = [];
  const add = (level, id, title, text, rules) => checks.push({ level, id, title, text, rules });
  const study = situation.permit === "study";
  const name = (job) => job.name || "This job";
  const weekLimited = { language: "language_course", training: "training" }[situation.permit];

  if (study) {
    const missing = missingTerms(situation, jobs);
    if (missing.length) {
      add("ask", "lectures", `No lecture dates for ${missing.join(", ")}`, "Those weeks are counted as semester break, which may be too generous. Add your university's lecture periods.", ["week_count"]);
    }
    if (account.used > ACCOUNT_DAYS) {
      add("stop", "account", `Over the account by ${days(account.used - ACCOUNT_DAYS)}`, `The plan costs ${days(account.used)} of 140. From ${readable(account.day141)}, you would need a permit from the immigration office before you work on.`, ["account", "more_days", "consequence"]);
    } else {
      add("ok", "account", `${days(account.used)} of 140 used`, `${days(account.left)} stay free in ${situation.year}. Each week is counted the cheaper of the two ways.`, ["account", "cheaper", "break_hours"]);
    }
  } else if (weekLimited) {
    const heavy = account.weeks.filter((week) => week.allHours > WEEK_HOURS);
    if (heavy.length) {
      add("stop", "week_limit", "More than 20 hours a week", `${heavy.length} ${heavy.length === 1 ? "week has" : "weeks have"} more than 20 hours. Your permit allows 20 at most, in every week of the year.`, [weekLimited, "more_days"]);
    } else {
      add("ok", "week_limit", "Within 20 hours a week", "Your permit has a weekly limit and no working-day account.", [weekLimited]);
    }
  } else if (situation.permit === "eu") {
    add("ok", "account", "No working-day account", "As an EU citizen you need no work permit. The other checks still apply to you.", ["eu_citizen"]);
  } else {
    add("ask", "account", "Read the note on your permit first", "The limit for your job is printed on your residence permit or its extra sheet (Zusatzblatt). This site only knows the student, language course and training permits.", ["more_days"]);
  }

  for (const job of jobs) {
    if (job.open?.length) {
      add("ask", "guessed", `${name(job)}: ${job.open.map((id) => GUESSED[id]).join(" and ")} ${job.open.length > 1 ? "are" : "is"} a guess`, "The ad or the request did not say. The answer can change once you know, so ask the employer.", []);
    }
    if (job.kind === "freelance" && situation.permit === "other") {
      add("ask", "freelance", `${name(job)}: does your permit allow self-employment?`, "Look for “selbständige Tätigkeit” or “Erwerbstätigkeit” on your permit or its extra sheet. If it says only “Beschäftigung”, freelance work needs permission first.", ["self_employed_permission"]);
    } else if (job.kind === "freelance" && situation.permit !== "eu") {
      add("stop", "freelance", `${name(job)}: freelance work needs permission first`, "Your permit covers employment only. Ask the immigration office before you start. The days are not in the account above.", ["self_employed", "self_employed_permission", "consequence"]);
    }
    if (study && job.kind === "campus") {
      add("watch", "campus", `${name(job)}: costs no days, if it is a student side job`, "Ask the employer to confirm in writing that it is a “studentische Nebentätigkeit”. A cafeteria or office job on campus may not be one.", ["campus_job"]);
    }
    if (study && job.kind === "mandatory_internship") {
      add("watch", "mandatory", `${name(job)}: costs no days, if your study rules require it`, "Keep the page of your study rules, or a note from your university, that says the internship is mandatory and how long it must be.", ["mandatory_internship", "insurance_internship"]);
    }
    if (study && job.kind === "voluntary_internship") {
      add("ask", "voluntary", `${name(job)}: ask your immigration office first`, "The days are counted above. Leipzig says a voluntary internship also needs approval, but counts no days for one your university recommends for your subject. Offices differ.", ["voluntary_internship"]);
    }
    addPayChecks(add, job, situation, name(job));
  }
  addTimeChecks(add, account, situation.permit);
  addOtherYears(add, situation, jobs);

  const order = ["stop", "ask", "watch", "ok"];
  checks.sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level));
  const verdict = checks[0].level;
  return {
    ok: true,
    verdict,
    headline: headline(verdict, checks[0], jobs),
    account: study ? { limit: ACCOUNT_DAYS, used: account.used, left: account.left, day141: account.day141 } : null,
    savedByWeekRule: study ? round(sum(account.weeks.map((week) => week.byDay - week.cost))) : 0,
    checks,
    fixes: study && account.used > ACCOUNT_DAYS ? fixes(situation, jobs, account) : [],
    weeks: account.weeks,
  };
}

function headline(verdict, top, jobs) {
  if (jobs.length === 0) {
    return "Add a job to see what it costs.";
  }
  return {
    stop: "Not like this.",
    ask: "Maybe. Settle one thing first.",
    watch: "Yes, with something to know.",
    ok: "Yes, this fits.",
  }[verdict];
}

function addPayChecks(add, job, situation, label) {
  if (job.kind === "freelance") {
    return;
  }
  const start = job.from > `${situation.year}-01-01` ? job.from : `${situation.year}-01-01`;
  if (job.to < start || job.from > `${situation.year}-12-31`) {
    add("ask", "dates", `${label} is not in ${situation.year}`, `Its dates are outside the year you are checking, so it costs nothing here.`, ["calendar_year"]);
    return;
  }
  if (job.rate === null) {
    if (job.kind !== "mandatory_internship") {
      add("ask", "pay_missing", `${label}: the pay is missing`, `Ask for the hourly pay before tax. In ${situation.year} it must be at least ${euro(MINIMUM_WAGE[situation.year])}.`, ["minimum_wage"]);
    }
    return;
  }
  const minimum = MINIMUM_WAGE[situation.year];
  if (job.rate < minimum) {
    const shortfall = `${euro(job.rate)} an hour is ${euro(minimum - job.rate)} below the ${situation.year} minimum wage of ${euro(minimum)}.`;
    if (job.kind === "mandatory_internship") {
      add("watch", "pay_low", `${label}: pay below minimum wage is allowed here`, `${shortfall} Mandatory internships are exempt.`, ["minimum_wage_interns"]);
    } else if (job.kind === "voluntary_internship" && daysBetween(job.from, job.to) <= 92) {
      add("watch", "pay_low", `${label}: pay may be below minimum wage`, `${shortfall} Voluntary internships of up to three months alongside your studies can be exempt.`, ["minimum_wage_interns"]);
    } else {
      add("stop", "pay_low", `${label}: pays less than the minimum wage`, `${shortfall} You are owed the difference by law, whatever the contract says.`, ["minimum_wage"]);
    }
  } else {
    const monthly = monthlyPay(job, situation);
    const limit = minijobLimit(situation.year);
    add("ok", "pay", `${label}: pay is at or above the minimum wage`, `About €${monthly} a month before tax. The ${situation.year} minijob limit is €${limit} a month.`, ["minimum_wage", "minijob"]);
  }
}

function addTimeChecks(add, account, permit) {
  const worked = account.weeks.filter((week) => week.allHours > 0);
  const longest = Math.max(0, ...worked.flatMap((week) => week.allByWeekday));
  if (longest > 10) {
    add("stop", "long_day", `A ${round(longest)}-hour day is not allowed`, "Ten hours is the limit for one day, over all your jobs together.", ["daily_hours"]);
  } else if (longest > 8) {
    add("watch", "long_day", `Days of ${round(longest)} hours`, "More than 8 hours is fine only if your average over six months stays at 8 or less.", ["daily_hours"]);
  }
  const longestWeek = Math.max(0, ...worked.map((week) => week.allHours));
  if (longestWeek > LONGEST_WEEK) {
    add("stop", "long_week", `A ${longestWeek}-hour week is not allowed`, "Sixty hours is the limit for one week, over all your jobs together.", ["daily_hours"]);
  } else if (longestWeek > 48) {
    add("watch", "long_week", `Weeks of ${longestWeek} hours`, "More than 48 hours is fine only for a while: the average over six months must stay at 48 or less.", ["daily_hours"]);
  }
  if (worked.some((week) => week.allByWeekday[6] > 0)) {
    add("watch", "sunday", "There is Sunday work in the plan", "Restaurants, hotels, hospitals and events may do this. Most shops and offices may not.", ["sunday"]);
  }
  const heavy = worked.filter((week) => week.insuredHours > WEEK_HOURS);
  const heavyLecture = heavy.filter((week) => week.lecture);
  if (["study", "eu"].includes(permit) && heavyLecture.length) {
    add("watch", "insurance", `${heavyLecture.length} lecture ${heavyLecture.length === 1 ? "week" : "weeks"} above 20 hours`, `${permit === "study" ? "Your permit allows this while days last, but you" : "If you are a student, you"} may lose student status in health insurance. Ask your health insurer before you sign.`, ["insurance_20h", "week_count"]);
  } else if (heavy.length > 26) {
    add("watch", "insurance", `${heavy.length} weeks above 20 hours`, "Above 26 such weeks in 12 months, you are usually insured as an employee and not as a student. Ask your health insurer.", ["insurance_20h"]);
  }
}
