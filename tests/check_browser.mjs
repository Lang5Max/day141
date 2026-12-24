// Uses the page in a real, headless Chrome like a visitor, with no AI key.
// Run: node tests/check_browser.mjs <page url> [screenshot folder]
import assert from "node:assert/strict";
import { startBrowser } from "./browser.mjs";

const [url, shots] = process.argv.slice(2);
const { send, run, pause, text, click, change, shot, problems, stop } = await startBrowser(shots);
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

  await run(`document.querySelector(".examples").open = true`);
  await click("#examples button");
  assert.match(await text("#example-chat"), /job_desk calls check_job[\s\S]*law_clerk calls get_rule[\s\S]*146 days of 140/);
  await run(`document.querySelectorAll("#examples button")[2].click()`);
  assert.match(await text("#example-chat"), /22,5 Arbeitstage[\s\S]*82,5 von 140/);
  await click("#examples button");
  await shot("8-example-chat", 1280, 900, ".examples");

  await run(`location.hash = "#job?kind=regular&hours=24&days=3&pay=15.2&from=2027-04-01&to=2027-09-30"`);
  await pause(300);
  assert.match(await text("#ad-result"), /The job you came from[\s\S]*From the link/);
  assert.equal(await run(`document.querySelector("#ad-hoursPerWeek").value`), "24");
  assert.equal(await run(`document.querySelector("#example-note").hidden`), false, "a link adds nothing to the plan");
  assert.match(await text("#verdict"), /The job you came from[\s\S]*Yes/, "the big result shows the linked job, not the example");
  await shot("9-from-a-link", 1280, 1000, "#check");
  await shot("9-from-a-link-phone", 390, 844, "#ad-result");
  await change("#university", "aachen");
  assert.match(await text("#verdict"), /The job you came from[\s\S]*Yes/, "setting the university keeps the linked job");
  await change("#ad-hoursPerWeek", "16");
  await run(`location.hash = "#rule-account"`);
  await pause(200);
  await run("history.back()");
  await pause(300);
  assert.equal(await run(`document.querySelector("#ad-hoursPerWeek").value`), "16", "going back keeps corrections");
  await run(`location.hash = "#job?hours=999"`);
  await pause(300);
  assert.match(await text("#ad-result"), /no job terms this page can read/);
  await run(`location.hash = "#job?kind=regular&hours=16&days=2&pay=15,2&from=2027-04-01&to=2027-09-30&university=berlin_tu&used-days=7"`);
  await pause(300);
  await run(`[...document.querySelectorAll("#ad-result button")].find(b=>/Check this job|Add it/.test(b.innerText)).click()`);
  assert.equal(await run("location.hash"), "", "a reload does not offer the job again");
  assert.equal(await run(`document.querySelectorAll("#jobs fieldset").length`), 1);

  for (const width of [320, 390, 768]) {
    await send("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: 1, mobile: true });
    await pause(300);
    assert.ok(await run("document.documentElement.scrollWidth <= window.innerWidth"), `sideways scrolling at ${width}px`);
  }
  await run(`document.querySelectorAll("details").forEach(d=>{d.open=true})`);
  await pause(300);
  assert.equal(await run(`[...document.querySelectorAll("main pre")].filter(e=>e.tabIndex<0).length`), 0, "code boxes scroll with the keyboard");
  await run(`document.querySelector('#table button[aria-label^="Open week"]').click()`);
  assert.equal(await run("document.activeElement.id"), "week", "opening a week moves the focus to it");
  await run(`document.querySelectorAll("details").forEach(d=>{d.open=false})`);
  await shot("5-phone", 390, 1800);
  await shot("6-phone-year", 390, 900, "#year");
  await shot("7-phone-assistant", 390, 1000, "#assistant");
  assert.deepEqual(problems, [], "errors in the console");
  console.log("OK: the page works as a visitor would use it.");
} finally {
  await stop();
}
