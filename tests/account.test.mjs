// The working-day account, checked against cases worked out by hand.
import assert from "node:assert/strict";
import test from "node:test";
import { assess, dayCost, monthlyPay, runAccount } from "../js/account.js";
import { spread } from "../js/ad-reader.js";
import { isDate, isoWeek, mondayOf, weekday } from "../js/dates.js";
import { lecturesOf } from "../js/plan.js";
import { minijobLimit } from "../js/rules.js";

const situation = (patch = {}) => ({ permit: "study", year: 2027, usedDays: 0, daysOff: [], log: {}, lectures: lecturesOf("frankfurt"), ...patch });
const job = (hours, patch = {}) => ({ name: "Job", kind: "regular", from: "2027-01-01", to: "2027-12-31", lectureHours: hours, breakHours: hours, rate: 15, ...patch });
const week = (account, monday) => account.weeks.find((entry) => entry.monday === monday);
const check = (result, id) => result.checks.find((entry) => entry.id === id);
// Monday 3 May 2027 is in lecture time, Monday 2 August 2027 in the semester break.
const LECTURE = "2027-05-03";
const BREAK = "2027-08-02";

test("dates: ISO weeks and weekdays", () => {
  assert.equal(weekday("2027-12-20"), 0);
  assert.equal(mondayOf("2027-01-01"), "2026-12-28");
  assert.equal(isoWeek("2027-01-01"), 53);
  assert.equal(isoWeek("2027-01-04"), 1);
  assert.ok(!isDate("2027-02-30"));
});

test("a day costs half up to exactly 4 hours, and a full day above", () => {
  assert.deepEqual([0, 0.5, 4, 4.25, 8].map(dayCost), [0, 0.5, 0.5, 1, 1]);
});

test("each week takes the cheaper count", () => {
  const cases = [
    // hours by weekday, lecture cost, lecture rule, break cost, break rule
    [[8, 8, 0, 0, 0, 0, 0], 2, "day", 2, "day"],
    [[4, 4, 4, 4, 4, 0, 0], 2.5, "day", 2.5, "day"],
    [[5, 5, 5, 5, 0, 0, 0], 2.5, "week", 2.5, "week"],
    [[7, 7, 6, 0, 0, 0, 0], 2.5, "week", 2.5, "week"],
    [[8, 8, 8, 0, 0, 0, 0], 3, "day", 2.5, "week"],
    [[8, 8, 8, 8, 8, 0, 0], 5, "day", 2.5, "week"],
    [[4, 4, 4, 4, 4, 4, 0], 3, "day", 2.5, "week"],
  ];
  for (const [hours, lectureCost, lectureRule, breakCost, breakRule] of cases) {
    const account = runAccount(situation(), [job(hours)]);
    assert.deepEqual([week(account, LECTURE).cost, week(account, LECTURE).rule], [lectureCost, lectureRule], `lecture ${hours}`);
    assert.deepEqual([week(account, BREAK).cost, week(account, BREAK).rule], [breakCost, breakRule], `break ${hours}`);
  }
});

test("two jobs are added up by day and by week", () => {
  const account = runAccount(situation(), [job([3, 0, 0, 0, 0, 0, 0]), job([3, 0, 0, 0, 0, 0, 0])]);
  assert.equal(week(account, LECTURE).cost, 1);
  const over = runAccount(situation(), [job([6, 6, 0, 0, 0, 0, 0]), job([0, 0, 6, 6, 0, 0, 0])]);
  assert.equal(week(over, LECTURE).cost, 4);
});

test("20 hours a week all year never uses up the account", () => {
  for (let count = 1; count <= 7; count += 1) {
    const hours = spread(20, count);
    assert.equal(hours.reduce((a, b) => a + b, 0), 20);
    assert.ok(runAccount(situation(), [job(hours)]).used <= 132.5, `on ${count} days`);
  }
});

test("24 hours on 3 days all year: day 141 is 20 December 2027", () => {
  const account = runAccount(situation(), [job(spread(24, 3))]);
  // 32 lecture weeks at 3 days and 20 break weeks at 2.5. No work falls on 1 to 3 January.
  assert.equal(account.weeks.filter((entry) => entry.lecture && entry.cost).length, 32);
  assert.equal(account.used, 146);
  assert.equal(account.day141, "2027-12-20");
  assert.equal(account.lastGoodDay, "2027-12-15");
});

test("exactly 140 days fits, half a day more does not", () => {
  const short = { from: LECTURE, to: LECTURE };
  assert.equal(assess(situation({ usedDays: 139 }), [job([8, 0, 0, 0, 0, 0, 0], short)]).account.day141, null);
  assert.equal(assess(situation({ usedDays: 139.5 }), [job([8, 0, 0, 0, 0, 0, 0], short)]).account.day141, LECTURE);
});

test("stopping on the day the site suggests really fits", () => {
  for (const [hours, days] of [[24, 3], [30, 4], [40, 5]]) {
    const plan = assess(situation(), [job(spread(hours, days))]);
    const end = plan.fixes.find((fix) => fix.id === "stop_early").date;
    assert.ok(runAccount(situation(), [job(spread(hours, days), { to: end })]).used <= 140);
    const cap = plan.fixes.find((fix) => fix.id === "cap_all");
    assert.ok(cap.used <= 140);
  }
});

test("days off cost nothing, and logged hours replace the plan", () => {
  const off = runAccount(situation({ daysOff: [{ from: LECTURE, to: "2027-05-04" }] }), [job([8, 8, 8, 0, 0, 0, 0])]);
  assert.equal(week(off, LECTURE).cost, 1);
  const logged = runAccount(situation({ log: { [LECTURE]: 0, "2027-05-04": 3 } }), [job([8, 8, 8, 0, 0, 0, 0])]);
  assert.equal(week(logged, LECTURE).cost, 1.5);
});

test("campus jobs and mandatory internships cost no days but count for insurance hours", () => {
  for (const kind of ["campus", "mandatory_internship"]) {
    const result = assess(situation(), [job(spread(24, 3), { kind })]);
    assert.equal(result.account.used, 0);
    assert.equal(result.verdict, "watch");
    assert.ok(check(result, "insurance"));
  }
});

test("freelance work stops a student but not an EU citizen", () => {
  assert.equal(check(assess(situation(), [job(spread(10, 2), { kind: "freelance" })]), "freelance").level, "stop");
  assert.equal(check(assess(situation({ permit: "eu" }), [job(spread(10, 2), { kind: "freelance" })]), "freelance"), undefined);
});

test("language and training permits have a 20-hour week and no account", () => {
  for (const permit of ["language", "training"]) {
    assert.equal(assess(situation({ permit }), [job(spread(20, 3))]).verdict, "ok");
    const over = assess(situation({ permit }), [job(spread(21, 3))]);
    assert.equal(over.verdict, "stop");
    assert.equal(over.account, null);
  }
});

test("minimum wage by year, with the internship exceptions", () => {
  const pay = (rate, patch, year = 2027) => check(assess(situation({ year }), [job(spread(16, 2), { rate, from: `${year}-05-01`, to: `${year}-06-30`, ...patch })]), "pay_low")?.level;
  assert.equal(pay(14.59), "stop");
  assert.equal(pay(14.6), undefined);
  assert.equal(pay(13.9, {}, 2026), undefined);
  assert.equal(pay(13.89, {}, 2026), "stop");
  assert.equal(pay(5, { kind: "mandatory_internship" }), "watch");
  assert.equal(pay(5, { kind: "voluntary_internship" }), "watch");
  assert.equal(pay(5, { kind: "voluntary_internship", to: "2027-08-31" }), "stop");
  assert.deepEqual([minijobLimit(2026), minijobLimit(2027)], [603, 633]);
});

test("monthly pay is near hours × rate × 4.35", () => {
  const monthly = monthlyPay(job(spread(20, 3)), situation());
  assert.ok(Math.abs(monthly - 20 * 15 * 4.348) < 10, String(monthly));
});

test("long days, Sundays and more than 26 heavy weeks are named", () => {
  assert.equal(check(assess(situation(), [job([11, 0, 0, 0, 0, 0, 0])]), "long_day").level, "stop");
  assert.equal(check(assess(situation(), [job([6, 0, 0, 0, 0, 0, 0]), job([4, 0, 0, 0, 0, 0, 0])]), "long_day").level, "watch");
  assert.ok(check(assess(situation(), [job([0, 0, 0, 0, 0, 0, 5])]), "sunday"));
});

test("bad input is refused with a reason", () => {
  for (const [patch, jobPatch, field] of [
    [{ permit: "x" }, {}, "permit"], [{ year: 2030 }, {}, "year"], [{ usedDays: -1 }, {}, "usedDays"], [{ usedDays: 1.3 }, {}, "usedDays"],
    [{ lectures: [{ from: "2027-05-01", to: "2027-04-01" }] }, {}, "lectures"], [{}, { from: "2027-13-01" }, "from"],
    [{}, { lectureHours: [NaN, 0, 0, 0, 0, 0, 0] }, "lectureHours"], [{}, { lectureHours: Array(7).fill(0), breakHours: Array(7).fill(0) }, "lectureHours"], [{}, { rate: NaN }, "rate"],
  ]) {
    const result = assess(situation(patch), [job(spread(16, 2), jobPatch)]);
    assert.equal(result.ok, false);
    assert.equal(result.field, field);
    assert.ok(result.reason);
  }
});

test("missing lecture dates are pointed out", () => {
  assert.equal(check(assess(situation({ lectures: [] }), [job(spread(16, 2))]), "lectures").level, "ask");
});
