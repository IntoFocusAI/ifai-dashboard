// Light-mode contrast scan (Worker 34.6). Signs in as the read-only review account, opens every map
// bubble and tab (and the sub-tabs inside a tab), the Priorities panel, the minimal view, the Prompts
// editor, the Build prompts page, a hover card, a tooltip and an opened drawer or menu per tab, for
// each client. On each screen it reads every visible text element in light mode and in dark mode and
// works out its contrast against the background it sits on (scripts/light-mode-scan-page.mjs).
//
// Usage: node scripts/light-mode-scan.mjs <baseUrl> <out.json> [--client fender,ledlenser] [--modes light,dark]
// Needs IFAI_REVIEW_EMAIL / IFAI_REVIEW_PASSWORD, a server started without E2E_AUTH_BYPASS. Prints a
// count per view; the JSON lists each failing element (its path, text, ratio and colors).
// Thresholds: 4.5:1, or 3:1 for large text (24px, or 18.66px bold). A dark panel is a block at least
// 200x80 whose own background, composited, has luminance under 0.2.

import { writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { normalizeBaseUrl, signInThroughForm } from "./review-login-core.mjs";
import { contrastScan } from "./light-mode-scan-page.mjs";

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args.splice(i, 2)[1] : fallback;
};
const clients = opt("--client", "fender,ledlenser").split(",");
const modes = opt("--modes", "light,dark").split(",");
const onlyArg = opt("--only", "");
/** --only "Summary|Action Items": scan just the views whose name matches. */
const only = onlyArg ? new RegExp(onlyArg) : null;
const [rawBase, out] = args;
if (!rawBase || !out) {
  console.error("Usage: node scripts/light-mode-scan.mjs <baseUrl> <out.json> [--client fender,ledlenser] [--modes light,dark]");
  process.exit(2);
}
const base = normalizeBaseUrl(rawBase);
const PANEL = [".drilldown-panel"];
const log = (m) => console.log(`[scan ${new Date().toISOString().slice(11, 19)}] ${m}`);

async function settle(page, sel, maxMs = 60_000) {
  const start = Date.now();
  let last = "";
  let since = Date.now();
  while (Date.now() - start < maxMs) {
    const now = await page.evaluate((s) => document.querySelector(s)?.innerText ?? "", sel).catch(() => "");
    if (now !== last) {
      last = now;
      since = Date.now();
    } else if (Date.now() - since >= 1_500 && !/\bLoading\b/.test(now)) return;
    await page.waitForTimeout(300);
  }
}

async function setTheme(page, mode) {
  const light = (await page.locator(".ifai-canvas.light-theme").count()) > 0;
  if (light === (mode === "light")) return;
  if ((await page.locator(".user-menu-panel").count()) === 0) await page.locator(".user-menu-trigger").first().click();
  await page.getByRole("menuitem", { name: /Switch to (light|dark) mode/ }).click();
  await page.locator(mode === "light" ? ".ifai-canvas.light-theme" : ".ifai-canvas:not(.light-theme)").first().waitFor();
  await page.waitForTimeout(350);
}

async function scanClient(browser, client) {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  let page = await context.newPage();
  page.setDefaultTimeout(20_000);
  await signInThroughForm(page, base);
  /** A new tab in the same signed-in context, after a tab crashed (the runner can run short of memory). */
  const fresh = async () => {
    await page.close().catch(() => {});
    page = await context.newPage();
    page.setDefaultTimeout(20_000);
  };
  const url = (q = "") => `${base}/dashboard?${[client === "fender" ? "" : `client=${client}`, q].filter(Boolean).join("&")}`;
  const surfaces = [];
  current = { client, surfaces };

  /** Scans `roots` in each mode; `prepare` runs after the theme is set (a hover, a click). */
  const both = async (id, roots, prepare, themed = true, modal = false) => {
    const entry = { id };
    for (const mode of modes) {
      try {
        // A modal covers the header: close it so the theme switch can be reached.
        if (modal && (await page.locator(".pe-dialog").count())) {
          await page.keyboard.press("Escape");
          if (await page.locator(".pe-dialog").count()) await page.locator(".pe-backdrop").click({ position: { x: 5, y: 5 } });
        }
        if (themed) await setTheme(page, mode);
        if (prepare) await prepare(mode);
        entry[mode] = await page.evaluate(contrastScan, { rootSelectors: roots });
      } catch (e) {
        entry[mode] = { error: String(e.message ?? e).slice(0, 200) };
      }
    }
    surfaces.push(entry);
    partial();
    const fmt = (m) => (entry[m]?.error ? `ERR (${entry[m].error.split("\n")[0].slice(0, 80)})` : `${entry[m]?.failing.length}/${entry[m]?.texts} dark:${entry[m]?.darkPanels.length}`);
    log(`${client} ${id}: ${modes.map((m) => `${m} ${fmt(m)}`).join(" | ")}`);
  };

  const openMap = async (q = "") => {
    await page.goto(url(q));
    await page.locator(".graph-node").first().waitFor({ timeout: 90_000 });
    await page.waitForTimeout(1500);
  };

  // A tooltip and an opened control inside the current panel, when the panel has one.
  const extras = async (id) => {
    const tip = page.locator(".drilldown-panel [data-ifai-tooltip-desc]").first();
    if (await tip.count()) {
      await both(`${id} :tooltip`, [".node-tooltip"], async () => {
        await page.mouse.move(0, 0);
        await tip.scrollIntoViewIfNeeded().catch(() => {});
        await tip.hover({ force: true });
        await page.waitForTimeout(400);
      });
    }
    const row = page.locator(".drilldown-body table tbody tr").first();
    if (await row.count()) {
      await both(`${id} :row hover`, [".drilldown-body table tbody tr:hover", ".drilldown-body table"], async () => {
        await row.scrollIntoViewIfNeeded().catch(() => {});
        await row.hover({ force: true });
        await page.waitForTimeout(250);
      });
    }
    const opener = page.locator(".drilldown-body [aria-expanded='false']").first();
    if (await opener.count()) {
      await both(`${id} :expanded`, PANEL, async (mode) => {
        if (mode === modes[0]) {
          await opener.scrollIntoViewIfNeeded().catch(() => {});
          await opener.click({ force: true }).catch(() => {});
          await page.waitForTimeout(600);
        }
      });
      await page.keyboard.press("Escape").catch(() => {});
    }
  };

  // Map, with a bubble's hover card showing.
  await openMap();
  if (!only || only.test("map")) await both("map", [".ifai-canvas"]);
  const bubbles = await page.locator(".graph-node.spoke-primary, .graph-node[data-graph-node-id='hub']").evaluateAll((n) =>
    n.map((e) => ({ id: e.getAttribute("data-graph-node-id"), title: (e.querySelector(".node-title")?.textContent ?? "").trim() })),
  );
  if (!only || only.test("map")) await both("map :hover card", [".ifai-canvas"], async () => {
    await page.locator(`[data-graph-node-id='${bubbles[1]?.id ?? "hub"}']`).hover({ force: true });
    await page.waitForTimeout(700);
  });
  await page.mouse.move(5, 1000);
  if (!only || only.test("map")) await both("map :user menu", [".user-menu-panel"], async () => {
    if ((await page.locator(".user-menu-panel").count()) === 0) await page.locator(".user-menu-trigger").first().click();
    await page.waitForTimeout(300);
  });
  await page.keyboard.press("Escape");
  if ((await page.locator(".user-menu-panel").count()) > 0) await page.locator(".user-menu-trigger").first().click();

  for (const b of bubbles) {
    if (only && !only.test(b.title || b.id)) continue;
    await fresh();
    try {
      await scanBubble(b);
    } catch (e) {
      log(`${client} ${b.title || b.id}: stopped (${String(e.message ?? e).split("\n")[0]}); retrying once in a new tab`);
      await fresh();
      await scanBubble(b).catch((e2) => {
        surfaces.push({ id: `${b.title || b.id}`, error: String(e2.message ?? e2).slice(0, 200) });
        log(`${client} ${b.title || b.id}: failed again`);
      });
    }
  }
  await fresh();

  async function scanBubble(b) {
    await openMap();
    const node = page.locator(`[data-graph-node-id='${b.id}']`);
    await node.hover({ force: true });
    await page.waitForTimeout(800);
    await node.click({ force: true });
    await page.locator(".drilldown-panel").waitFor({ timeout: 30_000 });
    const tabs = (await page.locator(".drilldown-tab-btn").allInnerTexts()).map((t) => t.replace(/\s+/g, " ").trim());
    for (let i = 0; i < Math.max(tabs.length, 1); i++) {
      if (tabs.length) await page.locator(".drilldown-tab-btn").nth(i).click();
      await settle(page, ".drilldown-panel");
      const id = `${b.title || b.id}/${tabs[i] ?? "(no tabs)"}`;
      await both(id, PANEL);
      // Sub-tabs inside the tab: role=tab or pressed-state buttons in the body.
      const subs = page.locator(".drilldown-body [role='tab'], .drilldown-body button[aria-pressed], .drilldown-body button[aria-selected]");
      const subNames = (await subs.allInnerTexts()).map((t) => t.replace(/\s+/g, " ").trim()).slice(0, 6);
      for (let s = 0; s < subNames.length; s++) {
        if (!subNames[s]) continue;
        await subs.nth(s).click({ force: true }).catch(() => {});
        await settle(page, ".drilldown-panel", 15_000);
        await both(`${id} > ${subNames[s]}`, PANEL);
      }
      await extras(id);
    }
  }

  /** One phase; a phase that fails is written down and the scan goes on in a new tab. */
  const phase = async (name, run) => {
    if (only && !only.test(name)) return;
    try {
      await run();
    } catch (e) {
      surfaces.push({ id: name, error: String(e.message ?? e).split("\n")[0].slice(0, 200) });
      log(`${client} ${name}: failed (${String(e.message ?? e).split("\n")[0]})`);
      await fresh();
    }
  };

  await phase("Priorities", async () => {
    await openMap();
    await page.locator(".hdr-btn", { hasText: "Priorities" }).click();
    await page.locator(".command-center").waitFor();
    await settle(page, ".command-center");
    await both("Priorities", [".command-center"]);
  });

  await phase("Minimal view", async () => {
    await openMap();
    await page.locator("[data-view-mode='minimal']").click();
    await page.locator("[data-minimal-view]").waitFor();
    await settle(page, "[data-minimal-view]", 30_000);
    await both("Minimal view", ["[data-minimal-view]"]);
    await both("Minimal view :metric picker", [".metric-widget-picker"], async () => {
      if (!(await page.locator(".metric-widget-picker").count())) {
        await page.getByRole("button", { name: "Add metric to large slot 1" }).click();
        await page.waitForTimeout(800);
      }
    });
    await page.keyboard.press("Escape");
    // The view choice is remembered: go back to the map view for the next phase.
    await page.locator("[data-view-mode='balanced']").click();
    await page.waitForTimeout(800);
  });

  // The Prompts editor is a modal over the header, so the theme is set before it opens.
  await phase("Prompts", async () => {
    await openMap();
    await both("Prompts", [".pe-dialog"], async () => {
      if (await page.locator(".pe-dialog").count()) await page.keyboard.press("Escape");
      if (await page.locator(".pe-dialog").count()) await page.locator(".pe-backdrop").click({ position: { x: 5, y: 5 } });
      await page.locator(".hdr-btn", { hasText: /^\s*Prompts\s*$/ }).click();
      await page.locator(".pe-dialog").waitFor();
      await settle(page, ".pe-dialog", 20_000);
    }, true, true);
  });

  // Build prompts (staff only; the review account reads the staff-only page).
  await phase("Build prompts", async () => {
    for (const mode of modes) {
      await page.goto(`${base}/dashboard/battery-builder?${client === "fender" ? "" : `client=${client}&`}${mode === "light" ? "theme=light" : ""}`);
      await page.waitForTimeout(2500);
      const r = await page.evaluate(contrastScan, { rootSelectors: ["main", "body"] });
      const prev = surfaces.find((s) => s.id === "Build prompts");
      if (prev) prev[mode] = r;
      else surfaces.push({ id: "Build prompts", [mode]: r });
    }
  });
  log(`${client} Build prompts done`);
  await context.close();
  return { client, surfaces };
}

const browser = await chromium.launch();
const results = [];
let current = null;
/** Writes what has been scanned so far, so a run that stops still leaves its results. */
function partial() {
  writeFileSync(out, JSON.stringify({ base, at: new Date().toISOString(), modes, partial: true, results: [...results, ...(current ? [current] : [])] }, null, 1));
}
try {
  for (const c of clients) {
    results.push(await scanClient(browser, c));
    current = null;
  }
} finally {
  await browser.close();
}
writeFileSync(out, JSON.stringify({ base, at: new Date().toISOString(), modes, results }, null, 1));
for (const r of results) {
  console.log(`\n${r.client}`);
  for (const s of r.surfaces) {
    console.log(`  ${s.id.padEnd(60)} ${modes.map((m) => `${m}: ${s[m]?.error ? "ERR" : `${s[m]?.failing.length} fail / ${s[m]?.texts} text, ${s[m]?.darkPanels.length} dark panels`}`).join("  ")}`);
  }
}
