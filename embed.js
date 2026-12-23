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

/** A lost answer is asked for again once. After that the badges rest before they try again. */
const PATIENCE = 8000;
const REST = 30000;

let bridge = null;
let down = { until: 0, error: null };
let queue = Promise.resolve();
let count = 0;

/** The open bridge. A page that swaps its body takes the frame away, so look first. */
async function openBridge() {
  if (Date.now() < down.until) {
    throw down.error;
  }
  if (bridge?.port && bridge.frame?.isConnected) {
    return bridge;
  }
  bridge?.dispose();
  bridge = null;
  const client = new ActionBridgeClient(`${HOME}bridge/action-bridge.html`, "Day 141");
  try {
    await client.connect();
  } catch {
    down = { until: Date.now() + REST, error: Object.assign(new Error("Day 141 did not answer."), { down: true }) };
    throw down.error;
  }
  bridge = client;
  return client;
}

async function askOnce(args) {
  const client = await openBridge();
  count += 1;
  let timer;
  const late = new Promise((_, reject) => {
    timer = setTimeout(() => {
      bridge = null;
      // First say why. Closing the bridge rejects the question too, with other words.
      reject(Object.assign(new Error("Day 141 did not answer."), { lost: true, down: true }));
      setTimeout(() => client.dispose());
    }, PATIENCE);
  });
  const reply = client.request("execute", { name: "check_job", args, requestId: `embed-${count}`, slyData: {} });
  // After a timeout the closed bridge rejects this too. The visitor has the answer by then.
  reply.catch(() => {});
  try {
    return await Promise.race([reply, late]);
  } finally {
    clearTimeout(timer);
  }
}

/** Name the attribute, not the argument behind it. */
function problem(error) {
  const key = error.message.match(/arguments\.(\w+)/)?.[1];
  if (key === "hoursPerWeek" && /missing/i.test(error.message)) {
    return "The board gives no hours a week. Ask the employer.";
  }
  const name = [...TERMS, ...STUDENT].find((entry) => entry[1] === key)?.[0];
  return name ? `The board's “${name}” is not usable.` : error.message;
}

/** Ask Day 141 one question. The bridge answers one at a time, so questions wait in line. */
export function checkJob(args) {
  const answer = queue.then(() => askOnce(args).catch((error) => {
    if (!error.lost) {
      throw error;
    }
    return askOnce(args).catch((again) => {
      if (again.lost) {
        // Silent twice. The other badges must not wait their turn to find out.
        down = { until: Date.now() + REST, error: again };
      }
      throw again;
    });
  }));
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
  #tries = 0;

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
    return Object.fromEntries(list.filter(([name]) => this.getAttribute(name)).map(([name, key, isNumber]) => [key, isNumber ? Number(this.getAttribute(name).replace(",", ".")) : this.getAttribute(name)]));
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
      result = { ok: false, reason: problem(error) };
      if (error.down && this.#tries < 3) {
        this.#tries += 1;
        setTimeout(() => {
          if (run === this.#run && this.isConnected) {
            this.ask();
          }
        }, REST + 500);
      }
    }
    if (run !== this.#run) {
      return;
    }
    this.result = result;
    this.paint(result);
    this.dispatchEvent(new CustomEvent("day141", { detail: result, bubbles: true, composed: true }));
  }

  paint(result) {
    const query = new URLSearchParams([...TERMS, ...STUDENT].filter(([name]) => this.getAttribute(name)).map(([name]) => [name, this.getAttribute(name)]));
    const link = (words) => make("a", { href: `${HOME}#job?${query}`, target: "_blank", rel: "noopener" }, words);
    if (!result.ok) {
      this.show("", make("p", {}, "Day 141 could not check this job. ", link("Try it there")), make("small", {}, result.reason));
      return;
    }
    const { account, checks, verdict, assumed } = result;
    const reasons = checks.filter((check) => check.level === verdict && !(account && check.id === "account")).map((check) => check.title.replace(/^This job: /, ""));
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
