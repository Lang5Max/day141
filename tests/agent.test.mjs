// The published network, the page's actions and the bridge, run by the real browser
// runtime with a scripted model in place of an AI provider.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { ActionRegistry } from "../runtime/actions.js";
import { AgentNetwork } from "../runtime/kernel.js";
import { buildToolTable, runAgent } from "../runtime/runner.js";
import { TraceBus } from "../runtime/trace.js";
import { registerActions as registerBridge } from "../bridge/bridge-actions.js";
import { Plan, plan } from "../js/plan.js";
import { RULES } from "../js/rules.js";
import { AssistantMount } from "../site.js";
import { registerActions } from "../site-actions.js";
import { ScriptedModel } from "./scripted_model.mjs";

const BASE = "http://localhost:8080";
const read = async (name) => JSON.parse(await readFile(new URL(`../${name}`, import.meta.url), "utf8"));
const manifest = await read("agent-manifest.json");
const config = await read("day141.network.json");

function setup(steps, confirm) {
  const network = new AgentNetwork(config, "day141");
  const registry = new ActionRegistry();
  registerActions({ register: registry.register.bind(registry, { base: BASE, network: "day141" }) });
  const model = new ScriptedModel(steps);
  const ctx = {
    network, manifest, actions: registry, baseOrigin: BASE, displayOrigin: "localhost:8080", trace: new TraceBus(),
    isTop: true, frontMan: network.findFrontMan(), history: [], llm: model, confirmWebsiteActions: confirm,
  };
  return { ctx, model, network };
}

async function run(steps, confirm) {
  const { ctx, model } = setup(steps, confirm);
  await runAgent(ctx, ctx.frontMan, { request: "test" });
  return model;
}

test("the assistant checks a job with the page's calculator and changes nothing", async () => {
  const before = plan.version;
  const model = await run([{ tool: "website_check_job", arguments: { hoursPerWeek: 24, daysPerWeek: 3, hourlyPay: 15, from: "2027-01-01", to: "2027-12-31" } }, { text: "done" }]);
  const [receipt] = model.toolResults(1);
  assert.equal(receipt.status, "succeeded");
  assert.equal(receipt.result.verdict, "stop");
  assert.equal(receipt.result.account.day141, "2027-12-20");
  assert.deepEqual(receipt.result.assumed, ["normal employment"]);
  assert.equal(plan.version, before);
});

test("the ad reader works from chat text", async () => {
  const model = await run([{ tool: "website_read_job_ad", arguments: { text: "Kurier auf selbstständiger Basis, 20 Std./Woche, 18 € pro Stunde" } }, { text: "done" }]);
  assert.equal(model.toolResults(1)[0].result.terms.kind, "freelance");
});

test("a job added by the assistant shows in the plan, and undo takes it back", async () => {
  await run([{ tool: "website_set_job", arguments: { name: "Bakery", hoursPerWeek: 16, daysPerWeek: 2, hourlyPay: 15 } }, { text: "done" }]);
  assert.deepEqual(plan.getState().jobs.map((job) => job.name), ["Bakery"]);
  assert.equal(plan.getState().example, false);
  await run([{ tool: "website_undo_change" }, { text: "done" }]);
  assert.equal(plan.getState().example, true);
});

test("deleting the plan waits for the visitor, and No keeps it", async () => {
  plan.setSituation({ usedDays: 12 });
  const asked = [];
  const step = () => [{ tool: "website_clear_plan", arguments: { expectedVersion: plan.version } }, { text: "done" }];
  const declined = await run(step(), async (items) => { asked.push(items[0].action); return false; });
  assert.deepEqual(asked, ["clear_plan"]);
  assert.equal(declined.toolResults(1)[0].status, "cancelled");
  assert.equal(plan.data.situation.usedDays, 12);
  const refusal = AssistantMount.dialogContent({ action: "clear_plan", origin: BASE, effect: "irreversible", arguments: { expectedVersion: 0 } }).refusal;
  assert.match(refusal, /changed/);
  await run(step(), async () => true);
  assert.equal(plan.data.example, true);
});

test("the law clerk gets only the rule look-up, and the front agent does not", async () => {
  const { ctx, network } = setup([]);
  const names = (agent) => JSON.stringify(network.getAgent ? network.getAgent(agent) : config.tools.find((tool) => tool.name === agent));
  assert.ok(names("law_clerk").includes("website_get_rule"));
  assert.ok(!names("job_desk").includes('"website_get_rule"'));
  assert.ok(ctx.frontMan && buildToolTable);
});

test("one model call stays within the size budget", async () => {
  const model = await run([{ text: "done" }]);
  const system = model.calls[0].messages.filter((message) => message.role === "system").map((message) => message.content).join("");
  const size = system.length + JSON.stringify(model.calls[0].tools).length;
  assert.ok(size < 16000, `${size} characters`);
});

test("the bridge shares two reads with every site, and they see no plan", async () => {
  const shared = new Map();
  registerBridge({ register: (entry) => shared.set(entry.name, entry) });
  assert.deepEqual([...shared.keys()], ["check_job", "get_rule"]);
  for (const entry of shared.values()) {
    assert.equal(entry.effect, "read");
    assert.ok(manifest.actions.agentTools.includes(entry.name));
  }
  plan.setSituation({ usedDays: 100 });
  const result = shared.get("check_job").execute({ hoursPerWeek: 20 });
  assert.equal(result.account.used, 130);
  assert.ok(result.assumed.some((text) => text.includes("Frankfurt")));
  plan.undo();
});

test("every rule named by a check exists, with a German quote and an official link", async () => {
  const source = await readFile(new URL("../js/account.js", import.meta.url), "utf8");
  for (const list of source.matchAll(/, \[("[a-z0-9_", ]+")\]\);/g)) {
    for (const id of JSON.parse(`[${list[1]}]`)) {
      assert.ok(Object.hasOwn(RULES, id), id);
    }
  }
  const hosts = ["www.gesetze-im-internet.de", "innen.hessen.de", "static.leipzig.de", "www.deutsche-rentenversicherung.de"];
  for (const rule of Object.values(RULES)) {
    assert.ok(hosts.includes(new URL(rule.url).host));
    assert.ok(rule.quote.length > 30 && rule.plain && rule.source);
  }
});

test("a plan survives a reload, and broken storage falls back to the example", () => {
  const store = new Map();
  const storage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value), removeItem: (key) => store.delete(key) };
  const first = new Plan(storage);
  first.setSituation({ usedDays: 7.5 });
  assert.equal(new Plan(storage).data.situation.usedDays, 7.5);
  store.set("day141.plan.v1", '{"situation":{},"jobs":3}');
  assert.equal(new Plan(storage).data.example, true);
});
