#!/usr/bin/env node
// ST-01 story column evidence (Worker 37.6): signed-in screenshots of the Balanced map, Summary at
// rest and each data spoke's hover, with script checks: no scroll at 1280x720, no main bubble or
// visible satellite under the open column, no column figure repeated or equal to a visible hero.
//   node scripts/st01-story-shots.mjs <baseUrl> <outDir> [--only fender|ledlenser] [--actions 3] [--widths 1280,1920] [--fold] [--rest]
// Needs IFAI_REVIEW_EMAIL and IFAI_REVIEW_PASSWORD (never printed).
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { signInThroughForm } from "./review-login-core.mjs";

const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const [baseUrl, outDir] = args;
const flag = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : null;
};
const clients = flag("only") ? [flag("only")] : ["fender", "ledlenser"];
const actions = flag("actions") === "3" ? 3 : 1;
const sizes = (flag("widths") ?? "1280,1920").split(",").map((w) => (w === "1280" ? [1280, 720] : w === "1366" ? [1366, 768] : [1920, 1080]));
const fold = args.includes("--fold");
/** Summary at rest only (no spoke hovers); checks go to checks-rest*.json. */
const restOnly = args.includes("--rest");
const SPOKES = [
  ["retail", "spoke-retail"],
  ["specs", "spoke-specs"],
  ["aeo", "spoke-aeo"],
  ["competitors", "spoke-competitors"],
];

/** Settled: the column is up and holds no loading ring. */
async function settle(page, timeout = 120_000) {
  await page.waitForSelector("[data-story-column], [data-story-pill]", { timeout });
  await page
    .waitForFunction(() => {
      const col = document.querySelector("[data-story-column]");
      const map = document.querySelector(".viewport-container");
      return col && !col.querySelector("[data-pending-figure]") && map && !map.querySelector("[data-loading-mark]");
    }, null, { timeout })
    .catch(() => {});
  await page.waitForTimeout(1800);
}

/** The checks, run in the page. */
function check(expectSpoke) {
  const out = { problems: [], figures: [], heroes: [] };
  const col = document.querySelector("[data-story-column]");
  if (!col) return { ...out, problems: ["no open column"] };
  const story = col.getAttribute("data-story-column");
  if (expectSpoke && story !== expectSpoke) out.problems.push(`column shows ${story}, expected ${expectSpoke}`);
  const box = col.getBoundingClientRect();
  if (box.bottom > window.innerHeight) out.problems.push(`column bottom ${Math.round(box.bottom)} > ${window.innerHeight}`);
  if (col.scrollHeight > col.clientHeight + 1) out.problems.push("column scrolls");
  const se = document.scrollingElement;
  if (se.scrollHeight > se.clientHeight + 1 || se.scrollWidth > se.clientWidth + 1) out.problems.push("page scrolls");
  out.height = Math.round(box.height);
  // Main bubbles always; satellites only when their group is visible.
  const nodes = [...document.querySelectorAll(".graph-node")].filter((n) => {
    const group = n.closest(".satellite-group");
    return !group || group.classList.contains("visible");
  });
  for (const n of nodes) {
    const circle = n.querySelector(".node-circle") ?? n;
    const r = circle.getBoundingClientRect();
    if (r.width === 0) continue;
    const overlapX = Math.min(r.right, box.right) - Math.max(r.left, box.left);
    const overlapY = Math.min(r.bottom, box.bottom) - Math.max(r.top, box.top);
    if (overlapX > 2 && overlapY > 2) out.problems.push(`bubble ${n.getAttribute("data-graph-node-id")} under the column`);
  }
  // The map's chrome (tour pill, zoom controls, legend) never covers the column; no figure runs past its card.
  for (const el of document.querySelectorAll(".tour-launcher, .hud-btn-group, .canvas-hud-legend")) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || getComputedStyle(el).visibility === "hidden") continue;
    const ox = Math.min(r.right, box.right) - Math.max(r.left, box.left);
    const oy = Math.min(r.bottom, box.bottom) - Math.max(r.top, box.top);
    if (ox > 0 && oy > 0) out.problems.push(`${el.className} overlaps the column`);
  }
  // The guided-tour pill sits directly above the zoom group: right edges within 1px, equal heights,
  // a small even gap, and neither covers the legend or a visible bubble (Brian Magazu, 9 Dec 2026).
  const pill = document.querySelector(".tour-launcher.map-chrome-onscreen");
  const zoom = document.querySelector(".canvas-hud-controls.map-chrome-onscreen .hud-btn-group");
  if (pill && zoom) {
    const p = pill.getBoundingClientRect();
    const z = zoom.getBoundingClientRect();
    out.hud = { pillRight: p.right, zoomRight: z.right, pillH: p.height, zoomH: z.height, gap: z.top - p.bottom };
    if (Math.abs(p.right - z.right) > 1) out.problems.push(`tour pill right ${p.right} vs zoom right ${z.right}`);
    if (Math.abs(p.height - z.height) > 1) out.problems.push(`tour pill height ${p.height} vs zoom height ${z.height}`);
    if (z.top - p.bottom < 4 || z.top - p.bottom > 12) out.problems.push(`tour pill to zoom gap ${z.top - p.bottom}`);
    const hits = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0;
    const legend = document.querySelector(".canvas-hud-legend");
    for (const [name, r] of [["tour pill", p], ["zoom", z]]) {
      if (legend && legend.getBoundingClientRect().width > 0 && hits(r, legend.getBoundingClientRect())) out.problems.push(`${name} overlaps the legend`);
      for (const n of nodes) {
        const c = (n.querySelector(".node-circle") ?? n).getBoundingClientRect();
        if (c.width > 0 && hits(r, c)) out.problems.push(`${name} overlaps bubble ${n.getAttribute("data-graph-node-id")}`);
      }
    }
  } else {
    out.problems.push(`tour pill ${pill ? "on" : "off"} screen, zoom ${zoom ? "on" : "off"} screen`);
  }
  for (const el of col.querySelectorAll("[data-story-figure-text]")) {
    if (el.getBoundingClientRect().right > box.right - 2) out.problems.push(`figure ${el.textContent} runs past the column`);
  }
  out.figures = [...col.querySelectorAll("[data-story-figure]")].map((el) => ({
    key: el.getAttribute("data-story-figure"),
    text: (el.querySelector("[data-story-figure-text]")?.textContent ?? "").trim(),
  }));
  out.heroes = nodes.map((n) => (n.querySelector(".node-hero-value")?.textContent ?? "").trim()).filter(Boolean);
  // Same text, or an N of M that is a visible hero's share.
  const share = (t) => {
    const m = /([\d,]+)\*? of ([\d,]+)/.exec(t);
    if (!m) return null;
    const d = Number(m[2].replace(/,/g, ""));
    return d > 0 ? ((Number(m[1].replace(/,/g, "")) / d) * 100).toFixed(1) + "%" : null;
  };
  const heroShares = out.heroes.map((h) => (/(\d+(?:\.\d+)?)%/.exec(h)?.[1] ? Number(/(\d+(?:\.\d+)?)%/.exec(h)[1]).toFixed(1) + "%" : null));
  const lines = [
    ...out.figures,
    ...[...col.querySelectorAll(".story-action-context")].map((el) => ({ key: "action context", text: el.textContent.trim() })),
  ];
  for (const f of lines) {
    if (f.text && out.heroes.includes(f.text)) out.problems.push(`${f.key} repeats hero ${f.text}`);
    const s = f.text ? share(f.text) : null;
    if (s && heroShares.includes(s)) out.problems.push(`${f.key} (${f.text}) is the hero share ${s}`);
  }
  out.text = col.innerText;
  return out;
}

async function main() {
  mkdirSync(outDir, { recursive: true });
  const { chromium } = require("playwright");
  const browser = await chromium.launch();
  const report = [];
  try {
    for (const [w, h] of sizes) {
      const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
      const page = await context.newPage();
      await signInThroughForm(page, baseUrl);
      for (const client of clients) {
        const path = `/dashboard?${client === "ledlenser" ? "client=ledlenser&" : ""}story_actions=${actions}`;
        await page.goto(`${baseUrl}${path}`, { waitUntil: "domcontentloaded" });
        await page.evaluate((f) => {
          try {
            window.localStorage.setItem("ifai-story-column", f ? "closed" : "open");
          } catch {}
        }, fold);
        await page.reload({ waitUntil: "domcontentloaded" });
        await settle(page);
        const tag = `${client}-${w}x${h}${actions === 3 ? "-3actions" : ""}`;
        if (fold) {
          await page.screenshot({ path: join(outDir, `${client}-${w}x${h}-pill.png`) });
          report.push({ shot: `${client}-${w}x${h}-pill`, pill: Boolean(await page.$("[data-story-pill]")) });
          continue;
        }
        await page.mouse.move(w - 40, h - 40);
        await page.waitForTimeout(800);
        const rest = await page.evaluate(check, "summary");
        await page.screenshot({ path: join(outDir, `${tag}-summary.png`) });
        report.push({ shot: `${tag}-summary`, ...rest });
        if (actions === 3 || restOnly) continue;
        for (const [story, id] of SPOKES) {
          const node = page.locator(`[data-graph-node-id="${id}"]`).first();
          await node.hover({ force: true });
          await page.waitForTimeout(2600);
          // The map may slide the bubble from under a still pointer: hover it again where it now sits.
          await node.hover({ force: true });
          await page.waitForTimeout(900);
          await page.waitForFunction(() => !document.querySelector("[data-story-column] [data-pending-figure]"), null, { timeout: 30_000 }).catch(() => {});
          const res = await page.evaluate(check, story);
          await page.screenshot({ path: join(outDir, `${tag}-${story}.png`) });
          report.push({ shot: `${tag}-${story}`, ...res });
          await page.mouse.move(w - 40, h - 40, { steps: 4 });
          await page.waitForTimeout(1800);
        }
        // Leaving the spoke returns the column to Summary.
        const back = await page.evaluate(() => document.querySelector("[data-story-column]")?.getAttribute("data-story-column"));
        report.push({ shot: `${tag}-after-leave`, story: back, problems: back === "summary" ? [] : [`after leaving: ${back}`] });
      }
      await context.close();
    }
  } finally {
    await browser.close();
  }
  // No figure repeated across stories within one client and size.
  const byGroup = new Map();
  for (const r of report) {
    if (!r.figures) continue;
    const group = r.shot.replace(/-(summary|retail|specs|aeo|competitors)$/, "");
    const seen = byGroup.get(group) ?? new Map();
    for (const f of r.figures) {
      if (!f.text || /^Not available/.test(f.text)) continue;
      const other = seen.get(f.text);
      if (other && other !== r.shot) r.problems.push(`${f.text} also in ${other}`);
      seen.set(f.text, r.shot);
    }
    byGroup.set(group, seen);
  }
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, `checks${restOnly ? "-rest" : ""}${actions === 3 ? "-3actions" : ""}${fold ? "-pill" : ""}.json`), JSON.stringify(report, null, 2));
  for (const r of report) console.log(`${r.shot}: ${r.height ?? ""}px ${r.problems?.length ? r.problems.join("; ") : "ok"}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
