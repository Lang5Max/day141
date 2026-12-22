// Example conversations for visitors without an AI key. The questions and the sentences
// around the numbers are written by hand. The functions really run, with the arguments an
// assistant would send, so every number and quote is the one the live chat would get.
import { checkJob, getRules } from "./job-check.js";

const german = (value) => value.toLocaleString("de-DE");

export const EXAMPLES = [
  {
    ask: "I found a job with 24 hours a week on 3 days, 15 euros an hour, for all of 2027. I study in Frankfurt. Can I take it?",
    job: { kind: "regular", hoursPerWeek: 24, daysPerWeek: 3, hourlyPay: 15, from: "2027-01-01", to: "2027-12-31", permit: "study", year: 2027, university: "frankfurt", usedDays: 0 },
    rule: "cheaper",
    answer: ({ headline, checks, fixes }) => `${headline} ${checks[0].text} What would fit: ${fixes.find((fix) => fix.id === "cap_all").text}`,
  },
  {
    ask: "Can I ride for a delivery app instead? I would write my own invoices.",
    job: { kind: "freelance", hoursPerWeek: 15, hourlyPay: 19, from: "2027-02-01", to: "2027-12-31", permit: "study", year: 2027, university: "frankfurt", usedDays: 0 },
    rule: "self_employed",
    answer: ({ headline, checks }) => `${headline} ${checks.find((check) => check.id === "freelance").text.split(". ").slice(0, 2).join(". ")}. Ask the company whether it also hires riders with an employment contract.`,
  },
  {
    ask: "Ich habe dieses Jahr schon 60 Tage gearbeitet. Passt ein Ferienjob vom 1. August bis 30. September 2027, 40 Stunden an 5 Tagen, 15 Euro?",
    lang: "de",
    job: { kind: "regular", hoursPerWeek: 40, daysPerWeek: 5, hourlyPay: 15, from: "2027-08-01", to: "2027-09-30", permit: "study", year: 2027, university: "frankfurt", usedDays: 60 },
    rule: "account",
    answer: ({ account }) => `${account.left >= 0 ? "Ja, die Tage reichen." : "Nein, die Tage reichen nicht."} Der Job kostet ${german(account.used - 60)} Arbeitstage. Mit deinen 60 sind es dann ${german(account.used)} von ${account.limit}, ${german(Math.abs(account.left))} ${account.left >= 0 ? "bleiben frei" : "zu viel"}.`,
  },
];

/** Run one example: the two calls, their results, and the answer built from them. */
export function runExample(example) {
  const result = checkJob(example.job);
  const [rule] = getRules({ topics: [example.rule] }).rules;
  return {
    ask: example.ask,
    lang: example.lang || "en",
    calls: [
      { agent: "job_desk", name: "check_job", args: example.job, result },
      { agent: "law_clerk", name: "get_rule", args: { topics: [example.rule] }, result: rule },
    ],
    answer: example.answer(result),
    rule,
  };
}
