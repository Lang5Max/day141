// Compares every quote in js/rules.js with the page it links to. Needs the network, and
// pdftotext for the two PDF sources. Run: node tests/check_quotes.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { RULES } from "../js/rules.js";

const ENTITIES = { nbsp: " ", amp: "&", auml: "ä", ouml: "ö", uuml: "ü", Auml: "Ä", Ouml: "Ö", Uuml: "Ü", szlig: "ß", sect: "§" };
// Line breaks, hyphenation and spacing differ between a page and a quote. Letters do not.
const plain = (text) => text.replace(/&(\w+);/g, (all, name) => ENTITIES[name] ?? all).replace(/&#(\d+);/g, (_, code) => String.fromCharCode(code)).replace(/[\s\u00ad-]+/g, "");
const folder = mkdtempSync(path.join(tmpdir(), "quotes-"));

async function load(url) {
  const response = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(30000) });
  if (!response.ok) {
    throw new Error(`${response.status} ${url}`);
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.subarray(0, 4).toString() === "%PDF") {
    const file = path.join(folder, `${Math.random()}.pdf`);
    writeFileSync(file, bytes);
    return plain(execFileSync("pdftotext", ["-layout", file, "-"], { maxBuffer: 1e8 }).toString());
  }
  const latin = /charset=iso-8859-1/i.test(bytes.subarray(0, 1500).toString("latin1") + response.headers.get("content-type"));
  return plain(bytes.toString(latin ? "latin1" : "utf8").replace(/<[^>]+>/g, " "));
}

const urls = [...new Set(Object.values(RULES).map((rule) => rule.url))];
const pages = new Map(await Promise.all(urls.map(async (url) => [url, await load(url).catch((error) => error)])));
let failed = 0;
for (const [id, rule] of Object.entries(RULES)) {
  const page = pages.get(rule.url);
  const ok = typeof page === "string" && page.includes(plain(rule.quote));
  failed += ok ? 0 : 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${id}${page instanceof Error ? `: ${page.message}` : ""}`);
}
rmSync(folder, { recursive: true });
process.exit(failed ? 1 : 0);
