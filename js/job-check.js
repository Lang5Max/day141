// One-off checks and rule look-ups, for the assistant here and for other agent sites.
import { assess } from "./account.js";
import { draftJob } from "./ad-reader.js";
import { lecturesOf } from "./plan.js";
import { CHECKED, KINDS, PERMITS, RULES, YEARS } from "./rules.js";
import { UNIVERSITIES } from "./universities.js";

export const DISCLAIMER = "Computed from the published rules. Not legal advice: the immigration office decides.";

const text = (description, max = 80) => ({ type: "string", maxLength: max, description });
const count = (minimum, maximum, description) => ({ type: "number", minimum, maximum, description });

/** The input fields that describe a job, shared by check_job and set_job. */
export const JOB_FIELDS = {
  kind: { type: "string", enum: Object.keys(KINDS), description: "regular = employment, working student or minijob; campus = student assistant at a university or research institute; freelance = own invoice, trade licence, most delivery gigs." },
  hoursPerWeek: count(0.5, 80, "Hours a week in lecture time."),
  daysPerWeek: { type: "integer", minimum: 1, maximum: 7, description: "Working days a week. It changes the result above 20 hours." },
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
    usedDays: count(0, 366, "Working days already used this year, in half days."),
    university: { type: "string", enum: Object.keys(UNIVERSITIES), description: "For its lecture dates." },
  },
};

/** Turn tool arguments into terms the ad reader's draft also uses. */
export function termsOf(args) {
  return {
    kind: args.kind,
    hoursPerWeek: args.hoursPerWeek,
    daysPerWeek: args.daysPerWeek,
    breakHoursPerWeek: args.breakHoursPerWeek,
    rate: args.hourlyPay,
    from: args.from,
    to: args.to,
  };
}

/**
 * Check one job without changing anything.
 * `base` is the plan the job would join, or null for a student with a fresh account.
 */
export function checkJob(args, base = null) {
  const assumed = [];
  const situation = base
    ? JSON.parse(JSON.stringify(base.situation))
    : { permit: "study", year: 2027, usedDays: 0, daysOff: [], log: {}, lectures: [] };
  if (!base) {
    if (!args.permit) {
      assumed.push("a student permit under § 16b");
    }
    if (args.usedDays === undefined) {
      assumed.push("no days used yet this year");
    }
  }
  Object.assign(situation, args.permit && { permit: args.permit }, args.year && { year: args.year }, args.usedDays !== undefined && { usedDays: args.usedDays });
  if (args.university) {
    situation.lectures = lecturesOf(args.university);
  } else if (!base && situation.year === 2027) {
    situation.lectures = lecturesOf("frankfurt");
    assumed.push("the 2027 lecture dates of Goethe University Frankfurt");
  }
  const { job, guesses } = draftJob(termsOf(args), situation.year, "This job");
  const result = assess(situation, [...(base ? base.jobs : []), job]);
  if (!result.ok) {
    return result;
  }
  const { weeks, ...rest } = result;
  return {
    ...rest,
    assumed: [...assumed, ...guesses],
    otherJobsIncluded: base ? base.jobs.length : 0,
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
