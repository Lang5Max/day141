// What visitors without an AI key and visitors from other sites get.
import assert from "node:assert/strict";
import test from "node:test";
import { validateData } from "../runtime/actions.js";
import { EXAMPLES, runExample } from "../js/example-chat.js";
import { readAd, spread } from "../js/ad-reader.js";
import { Plan, ownJobs } from "../js/plan.js";
import { CHECK_SCHEMA, argsOf, checkJob, situationFromLink, termsFromLink } from "../js/job-check.js";
import { RULES } from "../js/rules.js";

test("a link from a job board carries the job's terms", () => {
  assert.deepEqual(termsFromLink("#job?kind=regular&hours=24&days=3&pay=15.2&from=2027-04-01&to=2027-09-30"), { kind: "regular", hoursPerWeek: 24, daysPerWeek: 3, rate: 15.2, from: "2027-04-01", to: "2027-09-30" });
});

test("unusable parts of a link are left out", () => {
  assert.equal(termsFromLink("#rules"), null);
  assert.equal(termsFromLink("#job?"), null);
  assert.equal(termsFromLink("#job?kind=constructor&hours=900&days=2.5&pay=-4&from=2027-02-31&to=<b>"), null);
  assert.deepEqual(termsFromLink("#job?hours=20&days=9"), { hoursPerWeek: 20 });
});

test("a link can carry the student's side, within limits", () => {
  assert.deepEqual(situationFromLink("#job?hours=20&year=2026&university=aachen&used-days=12.5&permit=study"), { year: 2026, university: "aachen", usedDays: 12.5, permit: "study" });
  assert.deepEqual(situationFromLink("#job?hours=20&year=1999&university=constructor&used-days=-1&permit=x"), {});
  assert.deepEqual(termsFromLink("#job?hours=20&pay=15,20&from=2027-05-01&to=2027-01-01"), { hoursPerWeek: 20, rate: 15.2 });
});

test("changing the situation never turns the example job into the visitor's own", () => {
  const plan = new Plan();
  assert.equal(plan.setSituation({ university: "aachen", usedDays: 5 }).ok, true);
  assert.equal(plan.logDay("2027-03-01", 4).ok, true);
  assert.deepEqual(ownJobs(plan.data), []);
  assert.equal(plan.getState().example, true);
  const { id: _, sample: __, ...job } = plan.data.jobs[0];
  plan.setJob({ ...job, name: "Mine" });
  assert.deepEqual(plan.data.jobs.map((entry) => entry.name), ["Mine"]);
  const edited = new Plan();
  edited.setJob({ id: "job1", rate: 16 });
  assert.equal(ownJobs(edited.data).length, 1);
});

test("each link brings its own student, saves nothing, and leaves a saved plan alone", () => {
  const kept = new Map();
  const storage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), removeItem: (key) => kept.delete(key) };
  const plan = new Plan(storage);
  plan.showStudent({ university: "frankfurt", usedDays: 3 });
  plan.showStudent({ university: "aachen" });
  assert.equal(plan.data.situation.university, "aachen");
  assert.equal(plan.data.situation.usedDays, 0);
  assert.equal(kept.size, 0);
  plan.setSituation({ usedDays: 9 });
  plan.showStudent({ university: "dresden" });
  assert.equal(plan.data.situation.university, "aachen");
  assert.equal(kept.size, 1);
});

test("two different weeks in an ad end in Maybe when the lower one was read", () => {
  const { terms } = readAd("Aushilfe, 15 Stunden pro Woche. Vor Feiertagen 35 Stunden pro Woche.", 2027);
  assert.ok(terms.hoursPerWeek === 35 || terms.hoursLeast);
});

test("a short voluntary internship over New Year keeps its wage exemption", () => {
  const { checks } = checkJob({ kind: "voluntary_internship", hoursPerWeek: 20, hourlyPay: 14, year: 2026, from: "2026-12-01", to: "2027-01-31" });
  assert.ok(!checks.some((check) => check.level === "stop"));
});

test("a job over New Year is checked in both years", () => {
  const long = { kind: "regular", hoursPerWeek: 28, daysPerWeek: 4, hourlyPay: 15 };
  const back = checkJob({ ...long, from: "2026-01-01", to: "2027-03-31" });
  assert.equal(back.verdict, "stop");
  assert.match(back.checks[0].title, /^Over the account in 2026/);
  const on = checkJob({ ...long, hoursPerWeek: 24, daysPerWeek: 3, from: "2027-07-01", to: "2028-12-31" });
  assert.equal(on.verdict, "ask");
  assert.match(on.checks[0].title, /2028 on is not checked/);
  const light = checkJob({ ...long, hoursPerWeek: 20, from: "2027-03-01", to: "2028-02-28" });
  assert.equal(light.verdict, "watch");
  const wage = checkJob({ ...long, hoursPerWeek: 10, daysPerWeek: 2, hourlyPay: 14, year: 2026, from: "2026-10-01", to: "2027-03-31" });
  assert.equal(wage.verdict, "stop");
  assert.match(wage.checks[0].title, /2027 minimum wage/);
});

test("the assistant gets no weekly hours when the ad names only the least", () => {
  assert.equal(argsOf(readAd("Werkstudent, mindestens 16 Stunden pro Woche", 2027).terms).hoursPerWeek, undefined);
});

test("half a day a week never loses hours", () => {
  for (const hours of [22, 24]) {
    assert.equal(spread(hours, 3.5).reduce((a, b) => a + b, 0), hours);
  }
});

test("the example conversations show what the functions return", () => {
  for (const example of EXAMPLES) {
    validateData(CHECK_SCHEMA, example.job);
    const { calls, answer, rule } = runExample(example);
    assert.equal(calls[0].result.ok, true);
    assert.equal(rule.quote, RULES[example.rule].quote);
    assert.doesNotMatch(answer, /undefined|NaN/);
  }
  const [allYear, courier, holidays] = EXAMPLES.map((example) => runExample(example).answer);
  assert.match(allYear, /^Not like this\. The plan costs 146 days of 140\./);
  assert.match(courier, /employment only/);
  assert.match(holidays, /^Ja, die Tage reichen\. Der Job kostet 22,5 Arbeitstage\./);
});
