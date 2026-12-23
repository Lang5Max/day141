// One-off checks and rule look-ups, for the assistant here and for other agent sites.
import { assess } from "./account.js";
import { draftJob } from "./ad-reader.js";
import { switchYear } from "./plan.js";
import { isDate } from "./dates.js";
import { CHECKED, KINDS, PERMITS, RULES, YEARS } from "./rules.js";
import { UNIVERSITIES, lecturesOf } from "./universities.js";

export const DISCLAIMER = "Computed from the published rules. Not legal advice: the immigration office decides.";

const text = (description, max = 80) => ({ type: "string", maxLength: max, description });
const count = (minimum, maximum, description) => ({ type: "number", minimum, maximum, description });

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** The input fields that describe a job, shared by check_job and set_job. */
export const JOB_FIELDS = {
  kind: { type: "string", enum: Object.keys(KINDS), description: "regular = employment, working student or minijob; campus = student assistant at a university or research institute; freelance = own invoice, trade licence, most delivery gigs. Leave it out if unknown." },
  hoursPerWeek: count(0.5, 80, "Hours a week in lecture time."),
  daysPerWeek: { type: "integer", minimum: 1, maximum: 7, description: "Working days a week. It changes the result above 20 hours." },
  weekdays: { type: "array", minItems: 1, maxItems: 7, items: { type: "string", enum: WEEKDAYS }, description: "If fixed. Replaces daysPerWeek." },
  breakHoursPerWeek: count(0, 80, "Hours a week in the semester break, if different."),
  hourlyPay: count(0, 1000, "Euros an hour before tax."),
  from: text("First day, YYYY-MM-DD.", 10),
  to: text("Last day, YYYY-MM-DD.", 10),
};

/** Describe the check_job input. */
export const CHECK_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["hoursPerWeek"],
  properties: {
    ...JOB_FIELDS,
    permit: { type: "string", enum: Object.keys(PERMITS), description: "study = residence permit under § 16b, the usual one for students from outside the EU." },
    year: { type: "integer", enum: YEARS, description: "Calendar year to check." },
    usedDays: count(0, 366, "Working days already used, in half days."),
    university: { type: "string", enum: Object.keys(UNIVERSITIES), description: "For its lecture dates." },
  },
};

/** Turn tool arguments into terms the ad reader's draft also uses. */
export function termsOf(args) {
  const weekdays = args.weekdays && [...new Set(args.weekdays)].map((name) => WEEKDAYS.indexOf(name));
  return {
    kind: args.kind,
    hoursPerWeek: args.hoursPerWeek,
    daysPerWeek: weekdays?.length || args.daysPerWeek,
    weekdays,
    breakHoursPerWeek: args.breakHoursPerWeek,
    rate: args.hourlyPay,
    from: args.from,
    to: args.to,
  };
}

/** The other way round: what an ad says, under the names check_job and set_job take. */
export function argsOf(terms) {
  return {
    ...(terms.kind && !terms.kindUnclear && { kind: terms.kind }),
    // The least the ad names is not the usual week. The assistant has to ask.
    hoursPerWeek: terms.hoursLeast ? undefined : terms.hoursPerWeek,
    daysPerWeek: terms.daysPerWeek,
    breakHoursPerWeek: terms.breakHoursPerWeek,
    hourlyPay: terms.rate,
    from: terms.from,
    to: terms.to,
  };
}

/**
 * Read the job terms from a link such as #job?kind=regular&hours=24&days=3, or null.
 * The names are the attributes of the <day-141> badge. Anything unusable is left out.
 */
export function termsFromLink(hash) {
  if (!hash.startsWith("#job?")) {
    return null;
  }
  const query = new URLSearchParams(hash.slice(5));
  const number = (name, least, most) => {
    const value = Number((query.get(name) || "x").replace(",", "."));
    return value >= least && value <= most ? value : undefined;
  };
  const date = (name) => (isDate(query.get(name) || "") ? query.get(name) : undefined);
  const days = number("days", 1, 7);
  const terms = {
    kind: Object.hasOwn(KINDS, query.get("kind") || "") ? query.get("kind") : undefined,
    hoursPerWeek: number("hours", 0.5, 80),
    daysPerWeek: Number.isInteger(days) ? days : undefined,
    breakHoursPerWeek: number("break-hours", 0, 80),
    rate: number("pay", 0, 1000),
    from: date("from"),
    to: date("to"),
  };
  if (terms.from && terms.to && terms.from > terms.to) {
    // One of them is wrong, and nobody knows which. The whole year is the careful guess.
    delete terms.from;
    delete terms.to;
  }
  const known = Object.entries(terms).filter(([, value]) => value !== undefined);
  return known.length ? Object.fromEntries(known) : null;
}

/** What a board's link says about the student, as a change to the situation. */
export function situationFromLink(hash) {
  const query = new URLSearchParams(hash.startsWith("#job?") ? hash.slice(5) : "");
  const used = Number((query.get("used-days") || "x").replace(",", "."));
  return {
    ...(YEARS.includes(Number(query.get("year"))) && { year: Number(query.get("year")) }),
    ...(Object.hasOwn(PERMITS, query.get("permit") || "") && { permit: query.get("permit") }),
    ...(Object.hasOwn(UNIVERSITIES, query.get("university") || "") && { university: query.get("university") }),
    ...(used >= 0 && used <= 366 && Number.isInteger(used * 2) && { usedDays: used }),
  };
}

/**
 * Check one job without changing anything.
 * `base` is the plan the job would join, or null for a student with a fresh account.
 */
export function checkJob(args, base = null) {
  const assumed = [];
  const own = base?.situation || { permit: "study", year: 2027, usedDays: 0, daysOff: [], log: {}, lectures: [], university: null };
  const situation = { ...switchYear(own, args.year || own.year) };
  if (!base) {
    if (!args.permit) {
      assumed.push("a student permit under § 16b");
    }
    if (!args.year) {
      assumed.push(`the year ${situation.year}`);
    }
    if (args.usedDays === undefined) {
      assumed.push("no days used yet this year");
    }
  }
  Object.assign(situation, args.permit && { permit: args.permit }, args.usedDays !== undefined && { usedDays: args.usedDays });
  const university = args.university || (base ? null : "frankfurt");
  if (university) {
    Object.assign(situation, { university, lectures: lecturesOf(university, situation.year) });
  }
  if (!base && !args.university) {
    assumed.push(`the ${situation.year} lecture dates of Goethe University Frankfurt`);
  }
  const jobs = base ? base.jobs : [];
  const { job, guesses } = draftJob(termsOf(args), situation.year, "This job", jobs);
  const result = assess(situation, [...jobs, job]);
  if (!result.ok) {
    return result;
  }
  const { weeks, ...rest } = result;
  return {
    ...rest,
    year: situation.year,
    assumed: [...assumed, ...guesses],
    otherJobsIncluded: jobs.length,
    note: DISCLAIMER,
  };
}

export const RULE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["topics"],
  properties: {
    topics: {
      type: "array",
      minItems: 1,
      maxItems: 6,
      items: { type: "string", enum: Object.keys(RULES) },
      description: "The rules to read.",
    },
  },
};

/** Give rules with their original German sentence, source and link. */
export function getRules(args) {
  return { checked: CHECKED, note: DISCLAIMER, rules: args.topics.map((id) => ({ id, ...RULES[id] })) };
}
