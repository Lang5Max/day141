// The visitor's plan: their situation, their jobs and the hours they really worked.
// It lives in this browser only. The page's controls and the assistant change it through
// the same methods, and each method checks the whole plan before it changes anything.
import { assess, validate } from "./account.js";
import { UNIVERSITIES, lecturesOf } from "./universities.js";
import { PERMITS, YEARS } from "./rules.js";
import { isDate } from "./dates.js";
import { spread } from "./ad-reader.js";

const STORAGE_KEY = "day141.plan.v1";
const UNDO_STEPS = 30;
const copy = (value) => JSON.parse(JSON.stringify(value));

/**
 * The situation in another year. Days used, time off, logged hours and lecture dates belong
 * to one year each, so they are put away in `years` and come back when the year does.
 */
export function switchYear(situation, year) {
  if (year === situation.year) {
    return situation;
  }
  const { usedDays, daysOff, log, lectures, university = null, years = {}, ...rest } = situation;
  const { [year]: kept, ...others } = { ...years, [situation.year]: { usedDays, daysOff, log, lectures, university } };
  return { ...rest, year, usedDays: 0, daysOff: [], log: {}, university, lectures: lecturesOf(university, year), ...kept, years: others };
}

/** The jobs that are the visitor's own. The made-up one leaves when a real one comes. */
export const ownJobs = (data) => data.jobs.filter((job) => !job.sample);

/** A made-up plan, so a first visit shows what the site does. */
export function examplePlan() {
  return {
    example: true,
    situation: { permit: "study", year: 2027, university: "frankfurt", lectures: lecturesOf("frankfurt"), usedDays: 0, daysOff: [], log: {} },
    jobs: [{ id: "job1", sample: true, name: "Warehouse job, 3 long days", kind: "regular", from: "2027-01-01", to: "2027-12-31", lectureHours: spread(24, 3), breakHours: spread(24, 3), rate: 15.2 }],
  };
}

export class Plan {
  /** storage: an object like localStorage, or null to keep the plan in memory only. */
  constructor(storage = null) {
    this.storage = storage;
    this.version = 1;
    this.history = [];
    this.listeners = [];
    this.data = this.load() || examplePlan();
  }

  load() {
    try {
      const saved = JSON.parse(this.storage?.getItem(STORAGE_KEY) || "null");
      return saved && validate(saved.situation, saved.jobs).ok ? saved : null;
    } catch {
      return null;
    }
  }

  subscribe(listener) {
    this.listeners.push(listener);
  }

  /** Apply a new plan if it is valid, and keep the old one for undo. */
  commit(next) {
    const valid = validate(next.situation, next.jobs);
    if (!valid.ok) {
      return valid;
    }
    this.history.push(this.data);
    this.history.splice(0, this.history.length - UNDO_STEPS);
    this.replace(next);
    return { ok: true, version: this.version };
  }

  replace(next) {
    this.data = next;
    this.version += 1;
    try {
      if (next.example) {
        this.storage?.removeItem(STORAGE_KEY);
      } else {
        this.storage?.setItem(STORAGE_KEY, JSON.stringify(next));
      }
    } catch {
      // Private windows may refuse storage. The plan then lasts until the tab closes.
    }
    for (const listener of this.listeners) {
      listener();
    }
  }

  /** Change parts of the situation. A university id also sets the lecture periods. */
  setSituation(patch, example = false) {
    const next = copy(this.data);
    next.example = example;
    if (patch.university !== undefined && patch.university !== null && patch.university !== "" && !Object.hasOwn(UNIVERSITIES, patch.university)) {
      return { ok: false, reason: `This site has lecture dates for: ${Object.values(UNIVERSITIES).map((u) => u.name).join(", ")}. For another university, enter the lecture periods.`, field: "university" };
    }
    const { year = next.situation.year, ...others } = patch;
    if (!YEARS.includes(year)) {
      return { ok: false, reason: `This site knows the rules for ${YEARS.join(" and ")}.`, field: "year" };
    }
    next.situation = switchYear(next.situation, year);
    if (others.university !== undefined) {
      // Another university's dates must not stay behind.
      next.situation.lectures = lecturesOf(others.university, year);
    }
    Object.assign(next.situation, others);
    if (others.lectures) {
      next.situation.university = null;
    }
    return this.commit(next);
  }

  /**
   * Show the example page with what a board's link says about the student. Nothing is saved
   * until the visitor changes something, and a saved plan is never touched.
   */
  showStudent(patch) {
    if (!this.data.example) {
      return;
    }
    const kept = this.data;
    this.data = examplePlan();
    const result = this.setSituation(patch, true);
    if (!result.ok) {
      this.data = kept;
    }
  }

  /** Add a job, or replace the one with the same id. An example job makes room for it. */
  setJob(job) {
    const next = copy(this.data);
    const index = next.jobs.findIndex((entry) => entry.id === job.id);
    if (job.id && index < 0) {
      return { ok: false, reason: `There is no job with the id ${job.id}.`, field: "id" };
    }
    if (index >= 0) {
      // What the visitor sets is no longer a guess.
      const settled = [job.lectureHours || job.breakHours ? ["hours", "days"] : [], job.kind ? ["kind"] : []].flat();
      const open = (next.jobs[index].open || []).filter((id) => !settled.includes(id));
      next.jobs[index] = { ...next.jobs[index], open, ...job };
      delete next.jobs[index].sample;
    } else {
      next.jobs = ownJobs(next);
      if (next.jobs.length >= 6) {
        return { ok: false, reason: "The plan holds six jobs at most. Take one out first.", field: "id" };
      }
      const taken = next.jobs.map((entry) => Number(entry.id.slice(3)));
      next.jobs.push({ ...job, id: `job${Math.max(0, ...taken) + 1}` });
    }
    next.example = false;
    const result = this.commit(next);
    return result.ok ? { ...result, id: index >= 0 ? job.id : next.jobs.at(-1).id } : result;
  }

  dropJob(id) {
    const next = copy(this.data);
    next.jobs = next.jobs.filter((job) => job.id !== id);
    if (next.jobs.length === this.data.jobs.length) {
      return { ok: false, reason: `There is no job with the id ${id}.`, field: "id" };
    }
    next.example = false;
    return this.commit(next);
  }

  /** Write down the hours really worked on a day, or null to go back to the plan. */
  logDay(date, hours) {
    if (!isDate(date) || Number(date.slice(0, 4)) !== this.data.situation.year) {
      return { ok: false, reason: `Give a day in ${this.data.situation.year}.`, field: "date" };
    }
    if (hours !== null && (!Number.isFinite(hours) || hours < 0 || hours > 24)) {
      return { ok: false, reason: "Hours go from 0 to 24.", field: "hours" };
    }
    const next = copy(this.data);
    next.example = false;
    if (hours === null) {
      delete next.situation.log[date];
    } else {
      next.situation.log[date] = hours;
    }
    return this.commit(next);
  }

  undo() {
    const previous = this.history.pop();
    if (!previous) {
      return { ok: false, reason: "There is nothing to undo." };
    }
    this.replace(previous);
    return { ok: true, version: this.version };
  }

  /** The read-only check that clear() and its dialog both use. */
  checkClear(expectedVersion) {
    if (this.data.example) {
      return { ok: false, reason: "There is no saved plan. The page shows the example." };
    }
    if (expectedVersion !== this.version) {
      return { ok: false, reason: "The plan has changed since it was read. Read it again first.", field: "expectedVersion" };
    }
    return { ok: true, jobs: this.data.jobs.length, loggedDays: Object.keys(this.data.situation.log).length };
  }

  /** Delete the plan and its undo steps for good, and show the example again. */
  clear(expectedVersion) {
    const check = this.checkClear(expectedVersion);
    if (!check.ok) {
      return check;
    }
    this.history = [];
    this.replace(examplePlan());
    return { ok: true, version: this.version };
  }

  assess() {
    return assess(this.data.situation, this.data.jobs);
  }

  /** The plan and its result as plain data, without the 53 weeks. */
  getState() {
    const { weeks, ...result } = this.assess();
    const { log, university, years, ...situation } = this.data.situation;
    return copy({
      version: this.version,
      example: this.data.jobs.some((job) => job.sample),
      situation: {
        ...situation,
        permitName: PERMITS[situation.permit],
        university: university ? UNIVERSITIES[university].name : null,
        loggedDays: Object.keys(log).length,
      },
      jobs: this.data.jobs,
      result,
    });
  }
}

/** The page's one plan. */
export const plan = new Plan((() => {
  try {
    return globalThis.localStorage && typeof window !== "undefined" ? globalThis.localStorage : null;
  } catch {
    return null;
  }
})());
