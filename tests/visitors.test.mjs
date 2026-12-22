// What visitors without an AI key and visitors from other sites get.
import assert from "node:assert/strict";
import test from "node:test";
import { validateData } from "../runtime/actions.js";
import { EXAMPLES, runExample } from "../js/example-chat.js";
import { CHECK_SCHEMA, termsFromLink } from "../js/job-check.js";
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
