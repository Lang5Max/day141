// Registers this page's functions with the agent runtime. agent-manifest.json names this
// module. The assistant and the page's own controls call the same code in js/.
import { MAX_AD, draftJob, readAd, spread } from "./js/ad-reader.js";
import { CHECK_SCHEMA, DISCLAIMER, JOB_FIELDS, RULE_SCHEMA, argsOf, checkJob, getRules, termsOf } from "./js/job-check.js";
import { plan } from "./js/plan.js";
import { PERMITS, YEARS } from "./js/rules.js";
import { UNIVERSITIES } from "./js/universities.js";

const NO_INPUT = { type: "object", properties: {}, additionalProperties: false };
const jobId = { type: "string", maxLength: 12, description: "A job id from website_get_plan, such as job1." };
const HEALTH_GUIDE = "https://ankommen-insurance.pages.dev/";

/** The state after a change, short enough to answer from. */
function changed(result) {
  return result.ok ? { ...result, plan: plan.getState() } : result;
}

/** The ad in the page's text box, if the page is open. */
function adOnPage() {
  return globalThis.document?.querySelector?.("#ad")?.value || "";
}

/** What an ad says, with the job's terms named as check_job and set_job take them. */
function adForAgent(text) {
  const { terms, ...reading } = readAd(text, plan.data.situation.year);
  return reading.ok ? { ...reading, job: argsOf(terms), monthlyPay: terms.monthly } : reading;
}

/** New hours for a job in the plan. Terms the request leaves out stay as they are. */
function patchOf(job, args) {
  const patch = {};
  for (const [from, to] of [["name", "name"], ["kind", "kind"], ["hourlyPay", "rate"], ["from", "from"], ["to", "to"]]) {
    if (args[from] !== undefined) {
      patch[to] = args[from];
    }
  }
  const keys = ["hoursPerWeek", "daysPerWeek", "weekdays", "breakHoursPerWeek"];
  if (!keys.some((key) => args[key] !== undefined)) {
    return patch;
  }
  const { weekdays, daysPerWeek } = termsOf(args);
  const same = String(job.lectureHours) === String(job.breakHours);
  for (const [key, given] of [["lectureHours", args.hoursPerWeek], ["breakHours", args.breakHoursPerWeek ?? (same ? args.hoursPerWeek : undefined)]]) {
    const hours = given ?? job[key].reduce((a, b) => a + b, 0);
    const now = job[key].flatMap((value, day) => (value > 0 ? [day] : []));
    patch[key] = hours === 0 ? Array(7).fill(0) : spread(hours, daysPerWeek, undefined, weekdays || (daysPerWeek ? null : now));
  }
  return patch;
}

export function registerActions(actions) {
  actions.register({
    name: "get_plan",
    description: "Read the visitor's plan on this page: permit, university, days used, jobs, the version and the computed result with its checks, fixes and the day the account runs out (day141). example true means it is this site's made-up example, not theirs. Call it before you answer about their plan, and again in each turn that needs it.",
    effect: "read",
    inputSchema: NO_INPUT,
    execute: () => ({ ...plan.getState(), note: DISCLAIMER, healthInsuranceGuide: HEALTH_GUIDE }),
  });
  actions.register({
    name: "read_job_ad",
    description: "Read the terms of a job ad in German or English with fixed patterns: kind, hours, days, pay, dates, each with the quoted words, plus warnings and the questions to ask the employer in German and English. Give text, or leave it out to read the ad in the page's box. Changes nothing. Then call website_check_job with the fields of its job as they are.",
    effect: "read",
    inputSchema: { type: "object", additionalProperties: false, properties: { text: { type: "string", maxLength: MAX_AD, description: "The ad, word for word." } } },
    execute: (args) => adForAgent(args.text || adOnPage()),
  });
  actions.register({
    name: "check_job",
    description: "Compute whether a job fits, together with the visitor's own plan on this page if they have one. Changes nothing. Use it for every what-if question, also to compare hours or days. Pass only what the visitor or the ad said: \"assumed\" lists what was filled in, so tell the visitor.",
    effect: "read",
    inputSchema: CHECK_SCHEMA,
    execute: (args) => checkJob(args, plan.data.example ? null : plan.data),
  });
  actions.register({
    name: "get_rule",
    description: "Read rules with a plain summary, the original German sentence, the source and a link. kind says how much weight the source has: statute, guidance (ministry, to the offices) or authority (one city's or agency's view).",
    effect: "read",
    inputSchema: RULE_SCHEMA,
    execute: getRules,
  });
  actions.register({
    name: "set_situation",
    description: "Change the visitor's situation on the page. Call it only when the visitor asks or tells you these facts about themselves. Pass only what changes. The visitor can undo it.",
    effect: "write",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        permit: { type: "string", enum: Object.keys(PERMITS), description: "study = § 16b, language = § 16f course, training = § 16a, eu = EU citizen." },
        year: { type: "integer", enum: YEARS, description: "Calendar year." },
        university: { type: "string", enum: Object.keys(UNIVERSITIES), description: "Sets the lecture dates." },
        lectures: { type: "array", maxItems: 8, description: "For a university that is not in the list: its lecture periods. Replaces all of them.", items: { type: "object", additionalProperties: false, required: ["from", "to"], properties: { from: { type: "string", format: "date" }, to: { type: "string", format: "date" } } } },
        usedDays: { type: "number", minimum: 0, maximum: 366, description: "Days already used this year in jobs that are not in the plan." },
      },
    },
    execute: (args) => changed(plan.setSituation(args)),
  });
  actions.register({
    name: "set_job",
    description: "Put a job into the plan, or change one by its id. Call it only when the visitor asks. For a change, pass the id and only what changes. A new job needs a name and its hours. Returns the new result and what was assumed. The visitor can undo it.",
    effect: "write",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: { id: jobId, name: { type: "string", minLength: 1, maxLength: 60, description: "A short name." }, ...JOB_FIELDS },
    },
    execute: (args) => {
      if (args.id) {
        const old = plan.data.jobs.find((job) => job.id === args.id);
        return changed(plan.setJob({ ...(old && patchOf(old, args)), id: args.id }));
      }
      if (!args.name || !args.hoursPerWeek) {
        return { ok: false, reason: "A new job needs a name and its hours a week.", field: args.name ? "hoursPerWeek" : "name" };
      }
      const { job, guesses } = draftJob(termsOf(args), plan.data.situation.year, args.name, plan.data.example ? [] : plan.data.jobs);
      const result = changed(plan.setJob(job));
      return result.ok ? { ...result, assumed: guesses } : result;
    },
  });
  actions.register({
    name: "drop_job",
    description: "Take one job out of the plan, only when the visitor asks. The visitor can undo it.",
    effect: "write",
    inputSchema: { type: "object", additionalProperties: false, required: ["id"], properties: { id: jobId } },
    execute: (args) => changed(plan.dropJob(args.id)),
  });
  actions.register({
    name: "log_day",
    description: "Write down the hours the visitor really worked on a day, only when the visitor asks. They replace the planned hours of that day. 0 means a day off.",
    effect: "write",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["date", "hours"],
      properties: {
        date: { type: "string", format: "date", description: "The day, YYYY-MM-DD." },
        hours: { type: "number", minimum: 0, maximum: 24, description: "Hours without breaks." },
      },
    },
    execute: (args) => changed(plan.logDay(args.date, args.hours)),
  });
  actions.register({
    name: "undo_change",
    description: "Undo the last change to the plan, only when the visitor asks.",
    effect: "write",
    inputSchema: NO_INPUT,
    execute: () => changed(plan.undo()),
  });
  actions.register({
    name: "clear_plan",
    description: "Delete the visitor's saved plan and work log for good, only when the visitor asks. In the same turn, first call website_get_plan and pass its version. The browser asks the visitor to confirm.",
    effect: "irreversible",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["expectedVersion"],
      properties: { expectedVersion: { type: "integer", minimum: 1, description: "The version from website_get_plan in this turn." } },
    },
    execute: (args) => plan.clear(args.expectedVersion),
  });
}
