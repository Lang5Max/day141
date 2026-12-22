// A badge for job boards, employers and universities: what does this job cost a student
// of the 140 working days a year?
//
//   <script type="module" src="https://lang5max.github.io/day141/embed.js"></script>
//   <day-141 kind="regular" hours="24" days="3" pay="15.20" from="2027-04-01" to="2027-09-30"></day-141>
//
// The answer comes from Day 141's own code in a hidden frame on its own origin, through the
// action bridge of the Open Agentic Web. No server and no AI model take part.
import { ActionBridgeClient } from "./runtime/action-transport.js";

const HOME = new URL("./", import.meta.url).href;
/** Attribute, the name check_job takes, and whether it is a number. */
const TERMS = [
  ["kind", "kind"],
  ["hours", "hoursPerWeek", true],
  ["days", "daysPerWeek", true],
  ["break-hours", "breakHoursPerWeek", true],
  ["pay", "hourlyPay", true],
  ["from", "from"],
  ["to", "to"],
];
const STUDENT = [["year", "year", true], ["permit", "permit"], ["university", "university"], ["used-days", "usedDays", true]];
const WORDS = { ok: "Fits", watch: "Fits, but read this", ask: "Maybe", stop: "Not like this" };

const STYLE = `
:host { display: block; font: 15px/1.4 system-ui, sans-serif; color: #17251f; }
:host([hidden]) { display: none; }
.badge { background: #fff; border: 1px solid #c3d0c4; border-left: 6px solid #52625a; border-radius: 6px; padding: 9px 12px; }
.ok, .watch { border-left-color: #1e6b3f; } .ask { border-left-color: #8a4b00; } .stop { border-left-color: #b3261e; }
b { font-size: 1.05em; } .ok b, .watch b { color: #1e6b3f; } .ask b { color: #8a4b00; } .stop b { color: #b3261e; }
p { margin: 0; } small, summary { font-size: 13px; color: #52625a; } summary { cursor: pointer; } ul { margin: 4px 0 0; padding-left: 18px; }
a { color: #1d4f91; } :focus-visible { outline: 3px solid #e0a100; outline-offset: 2px; }`;

let bridge = null;
let queue = Promise.resolve();
let count = 0;

/** Ask Day 141 one question. The bridge answers one at a time, so questions wait in line. */
export function checkJob(args) {
  const answer = queue.then(async () => {
    if (!bridge) {
      const client = new ActionBridgeClient(`${HOME}bridge/action-bridge.html`, "Day 141");
      await client.connect();
      bridge = client;
    }
    count += 1;
    return bridge.request("execute", { name: "check_job", args, requestId: `embed-${count}`, slyData: {} });
  });
  queue = answer.catch(() => {});
  return answer;
}

function make(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attributes)) {
    node.setAttribute(key, value);
  }
  node.append(...children);
  return node;
}

class Day141 extends HTMLElement {
  static observedAttributes = [...TERMS, ...STUDENT].map(([name]) => name);

  #run = 0;

  connectedCallback() {
    if (!this.shadowRoot) {
      this.attachShadow({ mode: "open" });
      this.show("", make("p", {}, "Asking Day 141…"));
    }
    this.ask();
  }

  attributeChangedCallback() {
    if (this.isConnected && this.shadowRoot) {
      this.ask();
    }
  }

  /** The attributes under the names check_job takes. */
  terms(list) {
    return Object.fromEntries(list.filter(([name]) => this.getAttribute(name)).map(([name, key, isNumber]) => [key, isNumber ? Number(this.getAttribute(name)) : this.getAttribute(name)]));
  }

  /** Several attributes set at once make one question. An older answer never replaces a newer one. */
  async ask() {
    this.#run += 1;
    const run = this.#run;
    await null;
    if (run !== this.#run) {
      return;
    }
    let result;
    try {
      result = await checkJob(this.terms([...TERMS, ...STUDENT]));
    } catch (error) {
      result = { ok: false, reason: error.message };
    }
    if (run !== this.#run) {
      return;
    }
    this.result = result;
    this.paint(result);
    this.dispatchEvent(new CustomEvent("day141", { detail: result, bubbles: true, composed: true }));
  }

  paint(result) {
    const query = new URLSearchParams(TERMS.filter(([name]) => this.getAttribute(name)).map(([name]) => [name, this.getAttribute(name)]));
    const link = (words) => make("a", { href: `${HOME}#job?${query}`, target: "_blank", rel: "noopener" }, words);
    if (!result.ok) {
      this.show("", make("p", {}, "Day 141 could not check this job. ", link("Try it there")), make("small", {}, result.reason));
      return;
    }
    const { account, checks, verdict, assumed } = result;
    const reasons = checks.filter((check) => check.level === verdict && check.id !== "account").map((check) => check.title.replace(/^This job: /, ""));
    const outside = checks.some((check) => check.id === "freelance");
    const cost = account && !outside ? `The year then stands at ${account.used} of ${account.limit} working days.` : "";
    this.show(verdict,
      make("p", {}, make("b", {}, WORDS[verdict]), " ", cost),
      ...(verdict === "ok" ? [] : reasons.map((reason) => make("p", {}, `${reason[0].toUpperCase()}${reason.slice(1)}.`))),
      make("p", {}, link(verdict === "stop" ? "See why, and what would fit" : "See it week by week")),
      ...(assumed.length ? [make("details", {}, make("summary", {}, "What this assumes"), make("ul", {}, ...assumed.map((item) => make("li", {}, item))))] : []),
      make("small", {}, "Checked by Day 141. Not legal advice."));
  }

  show(verdict, ...content) {
    this.shadowRoot.replaceChildren(make("style", {}, STYLE), make("div", { class: `badge ${verdict}` }, ...content));
  }
}

if (!customElements.get("day-141")) {
  customElements.define("day-141", Day141);
}
