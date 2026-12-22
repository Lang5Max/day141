// Drives a real, headless Chrome for the checks in this folder.
// Set CHROME to the browser's path if it is not in a usual place.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/** Start Chrome. `shots` is a folder for screenshots, or nothing. */
export async function startBrowser(shots) {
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
  for (const domain of ["Page", "Runtime", "Log"]) {
    await send(`${domain}.enable`);
  }
  const stop = async () => {
    browser.kill();
    await pause(300);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  };
  return { send, run, pause, text, click, change, shot, problems, stop };
}
