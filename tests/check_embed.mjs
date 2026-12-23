// Puts the badge on a page of another origin and checks what a reader sees there.
// Starts two servers: this site on one port, the demo job board alone on another.
// Run: node tests/check_embed.mjs [screenshot folder]
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { startBrowser } from "./browser.mjs";

const ROOT = path.join(import.meta.dirname, "..");
const TYPES = { ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".html": "text/html", ".svg": "image/svg+xml", ".woff2": "font/woff2" };

/** Serve a folder. `edit` changes a file's text on the way. GitHub Pages sends the same CORS header. */
async function serve(folder, edit, broken = () => false) {
  const server = createServer(async (request, response) => {
    const file = path.join(folder, path.normalize(decodeURIComponent(new URL(request.url, "http://x").pathname)));
    if (broken(file)) {
      response.writeHead(503);
      response.end();
      return;
    }
    try {
      const body = await readFile(file.endsWith(path.sep) ? `${file}index.html` : file);
      response.writeHead(200, { "content-type": TYPES[path.extname(file)] || "text/html", "access-control-allow-origin": "*" });
      const changed = edit?.(body, file);
      response.end(changed ?? body);
    } catch {
      response.writeHead(404);
      response.end();
    }
  });
  await new Promise((resolve) => { server.listen(0, "127.0.0.1", resolve); });
  return { origin: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}

/** A bridge that connects and then never answers. */
const SILENT = `<script>parent.postMessage({ protocol: "nsdeploy-actions-v1", type: "ready" }, "*")</script>`;
let bridgeDown = false;
let bridgeSilent = false;
const site = await serve(ROOT, (body, file) => (bridgeSilent && file.endsWith("action-bridge.html") ? SILENT : body), (file) => bridgeDown && file.includes("/bridge/"));
const board = await serve(path.join(ROOT, "demo"), (body) => body.toString().replace('src="../embed.js"', `src="${site.origin}/embed.js"`));
const { send, run, pause, text, change, shot, problems, stop } = await startBrowser(process.argv[2]);
const badge = (index) => run(`document.querySelectorAll("day-141")[${index}].shadowRoot.querySelector(".badge").innerText`);
const settled = async (tries = 50) => {
  for (let i = 0; i < tries; i += 1) {
    await pause(200);
    if (await run(`[...document.querySelectorAll("day-141")].length > 0 && [...document.querySelectorAll("day-141")].every((node) => node.result)`)) {
      await pause(300);
      return;
    }
  }
  throw new Error("The badges did not answer.");
};

try {
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: `${board.origin}/job-board.html` });
  await settled();
  assert.notEqual(site.origin, board.origin);
  assert.equal(await run(`document.querySelector("iframe").src`), `${site.origin}/bridge/action-bridge.html`);
  assert.match(await badge(0), /Not like this[\s\S]*146 of 140/);
  assert.match(await badge(1), /Fits[\s\S]*130 of 140/);
  assert.match(await badge(2), /Not like this[\s\S]*Freelance work needs permission/);
  assert.match(await badge(3), /Fits, but read this[\s\S]*0 of 140/);
  assert.match(await badge(4), /Not like this[\s\S]*minimum wage/);
  assert.match(await badge(6), /Maybe[\s\S]*pay is missing/);
  assert.equal(await run(`document.querySelectorAll("day-141")[0].shadowRoot.querySelector("a").href`), `${site.origin}/#job?kind=regular&hours=24&days=3&pay=15.2&from=2027-01-01&to=2027-12-31&year=2027&permit=study&university=frankfurt&used-days=0`);
  await shot("board", 1280, 1500);

  await run(`{const n=document.querySelector("[name=fits]");n.checked=true;n.dispatchEvent(new Event("change",{bubbles:true}));}`);
  assert.equal(await text("#count"), "4 of 7 jobs");
  await change("[name=used]", "100");
  await pause(700);
  assert.match(await badge(5), /Not like this|Fits/);
  assert.equal(await text("#count"), "2 of 7 jobs", "used days change which jobs fit");
  await change("[name=used]", "-5");
  await pause(700);
  assert.match(await badge(1), /could not check this job/);
  await change("[name=used]", "0");
  await pause(700);

  for (const width of [320, 390]) {
    await send("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: 1, mobile: true });
    await pause(300);
    assert.ok(await run("document.documentElement.scrollWidth <= window.innerWidth"), `sideways scrolling at ${width}px`);
  }
  await shot("board-phone", 390, 1600);

  // A page that swaps its body takes the hidden frame away. The badges open a new one.
  await run(`{const fresh = document.createElement("body"); fresh.innerHTML = '<day-141 kind="regular" hours="20" pay="15,20"></day-141><day-141 kind="regular" pay="15"></day-141>'; document.body.replaceWith(fresh);}`);
  await settled();
  assert.match(await badge(0), /Fits/);
  assert.match(await badge(1), /gives no hours a week/);

  // A bridge that goes silent is asked twice, and only by the first badge.
  bridgeSilent = true;
  const quiet = Date.now();
  await run(`{const fresh = document.createElement("body"); fresh.innerHTML = '<day-141 kind="regular" hours="20"></day-141>'.repeat(5); document.body.replaceWith(fresh);}`);
  await settled(120);
  assert.match(await badge(4), /did not answer/);
  assert.ok(Date.now() - quiet < 20000, `${Date.now() - quiet} ms`);
  bridgeSilent = false;
  await send("Page.navigate", { url: `${board.origin}/job-board.html` });
  await settled();

  // With the bridge gone, all badges say so after one wait, not one after another.
  bridgeDown = true;
  const start = Date.now();
  await run(`{document.querySelector("iframe").remove(); const fresh = document.createElement("body"); fresh.innerHTML = '<day-141 kind="regular" hours="20"></day-141>'.repeat(20); document.body.replaceWith(fresh);}`);
  await settled(100);
  assert.match(await badge(19), /did not answer/);
  assert.ok(Date.now() - start < 15000, `${Date.now() - start} ms`);
  assert.deepEqual(problems.filter((problem) => !problem.includes("favicon") && !problem.includes("503")), [], "errors in the console");
  console.log(`OK: the badge answers on ${board.origin} from ${site.origin}.`);
} finally {
  await stop();
  site.close();
  board.close();
}
