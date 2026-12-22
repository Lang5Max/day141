// The two reads other agent sites may call, such as a university's, an employer's or a
// job board's assistant. They run in a hidden frame on this origin. Both are plain
// computation over published rules: they see no visitor's plan and take no personal data.
import { CHECK_SCHEMA, RULE_SCHEMA, checkJob, getRules } from "../js/job-check.js";

const EVERY_SITE = ["*"];

export function registerActions(actions) {
  actions.register({
    name: "check_job",
    description: "Compute whether a student job in Germany fits the 140 working days, minimum wage and working-time rules for a student from outside the EU, and how many days it costs in the year. Pass the job's terms only, never a name. \"assumed\" lists what was filled in.",
    effect: "read",
    availability: "bridge",
    callerOrigins: EVERY_SITE,
    inputSchema: CHECK_SCHEMA,
    execute: (args) => checkJob(args),
  });
  actions.register({
    name: "get_rule",
    description: "Read rules on student jobs in Germany with a plain summary, the original German sentence, the source and a link.",
    effect: "read",
    availability: "bridge",
    callerOrigins: EVERY_SITE,
    inputSchema: RULE_SCHEMA,
    execute: getRules,
  });
}
