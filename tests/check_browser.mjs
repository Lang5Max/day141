// Uses the page in a real, headless Chrome like a visitor, with no AI key.
// Run: node tests/check_browser.mjs <page url> [screenshot folder]
// Set CHROME to the browser's path if it is not in a usual place.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const [url, shots] = process.argv.slice(2);
const chrome = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(existsSync);
const profile = mkdtempSync(path.join(tmpdir(), "day141-"));
const browser = spawn(chrome, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
const endpoint = await new Promise((resolve) => {
  let output = "";
  browser.stderr.on("data", (data) => {
    output += data;
    const match = output.match(/ws:\/\/\S+/);
    if (match) {
      resolve(match[0]);
    }
  });
});
const targets = await (await fetch(`http://${new URL(endpoint).host}/json`)).json();
const socket = new WebSocket(targets.find((target) => target.type === "page").webSocketDebuggerUrl);
await new Promise((resolve) => { socket.onopen = resolve; });
let id = 0;
const waiting = new Map();
const problems = [];
socket.onmessage = ({ data }) => {
  const message = JSON.parse(data);
  if (message.id) {
    waiting.get(message.id)(message);
  } else if (message.method === "Runtime.exceptionThrown") {
    problems.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
  } else if (message.method === "Log.entryAdded" && message.params.entry.level === "error") {
    problems.push(`${message.params.entry.text} ${message.params.entry.url || ""}`);
  }
};
const send = (method, params = {}) => new Promise((resolve) => {
  id += 1;
  waiting.set(id, resolve);
  socket.send(JSON.stringify({ id, method, params }));
});
const run = async (expression) => {
  const { result } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description);
  }
  return result.result.value;
};
const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const text = (selector) => run(`document.querySelector(${JSON.stringify(selector)}).innerText`);
const click = (selector) => run(`document.querySelector(${JSON.stringify(selector)}).click()`);
const change = (selector, value) => run(`{const n=document.querySelector(${JSON.stringify(selector)});n.value=${JSON.stringify(value)};n.dispatchEvent(new Event("change",{bubbles:true}));}`);
const shot = async (name, width, height, selector) => {
  if (!shots) {
    return;
  }
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 600 });
  await pause(250);
  await run(selector ? `document.querySelector(${JSON.stringify(selector)}).scrollIntoView({behavior:"instant"})` : "window.scrollTo({top:0,behavior:'instant'})");
  await pause(150);
  const { result } = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(path.join(shots, `${name}.png`), Buffer.from(result.data, "base64"));
};
async function open() {
  await send("Page.navigate", { url });
  for (let i = 0; i < 60; i += 1) {
    await pause(200);
    if (await run(`document.readyState==="complete" && /needs your AI|connected|is ready/i.test(document.querySelector("#assistant-status")?.innerText||"")`)) {
      return;
    }
  }
  throw new Error("The page did not finish loading.");
}

try {
  for (const domain of ["Page", "Runtime", "Log"]) {
    await send(`${domain}.enable`);
  }
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await open();
  assert.match(await text("#assistant-status"), /needs your AI provider key/);
  assert.match(await text("#verdict"), /Example[\s\S]*146[\s\S]*20 Dec 2027/);
  await shot("1-first-view", 1280, 900);

  await click("#sample-ad");
  assert.match(await text("#ad-result"), /What the ad says[\s\S]*14,20 €[\s\S]*Sunday work[\s\S]*Not like this[\s\S]*Ask the employer/);
  assert.equal(await run(`document.querySelector("#ad-rate").value`), "14.2");
  await change("#ad-rate", "15");
  assert.doesNotMatch(await text("#ad-result .preview"), /minimum wage/, "a corrected field changes the answer");
  await change("#ad-rate", "14.2");
  await shot("2-ad-read", 1280, 1000, "#check");
  await run(`[...document.querySelectorAll("#ad-result button")].find(b=>/Check this job|Add it/.test(b.innerText)).click()`);
  assert.match(await text("#checks"), /pays less than the minimum wage[\s\S]*134 days of 140/);
  assert.equal(await run(`document.querySelector("#example-note").hidden`), true);

  await change("#university", "hannover");
  await change("#used", "10");
  const total = Number((await text("#balance .big b")));
  assert.ok(total > 10);
  await change("#used", "-3");
  assert.match(await text("#form-error"), /between 0 and 366/);
  assert.equal(await run(`document.querySelector("#used").value`), "10");

  await run(`document.querySelectorAll("#table button")[20].click()`);
  await run(`{const n=document.querySelector("#week input");n.value="0";n.dispatchEvent(new Event("change",{bubbles:true}));}`);
  assert.match(await text("#week"), /written down/);
  await shot("3-week", 1280, 900, "#year");

  await open();
  assert.equal(await run(`document.querySelector("#used").value`), "10", "the plan survives a reload");
  await click("#clear");
  await pause(300);
  assert.match(await text("dialog.assistant-review"), /Delete your plan/);
  await run(`document.querySelector("dialog .assistant-decline").click()`);
  await pause(100);
  assert.equal(await run(`document.querySelector("#used").value`), "10");
  await click("#clear");
  await pause(300);
  await run(`document.querySelector("dialog button:not(.assistant-decline)").click()`);
  await pause(200);
  assert.equal(await run(`document.querySelector("#example-note").hidden`), false);
  await shot("4-assistant", 1280, 1000, "#assistant");

  for (const width of [320, 390, 768]) {
    await send("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: 1, mobile: true });
    await pause(300);
    assert.ok(await run("document.documentElement.scrollWidth <= window.innerWidth"), `sideways scrolling at ${width}px`);
  }
  await shot("5-phone", 390, 1800);
  await shot("6-phone-year", 390, 900, "#year");
  await shot("7-phone-assistant", 390, 1000, "#assistant");
  assert.deepEqual(problems, [], "errors in the console");
  console.log("OK: the page works as a visitor would use it.");
} finally {
  browser.kill();
  await pause(300);
  rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}
