import { writeFileSync } from "node:fs";
import { expect, test } from "./fixtures";
import { LIVE_READ_TIMEOUT } from "./figure-first-page";

/* D-12 (Brian Magazu, 30 Nov 2026): Potentially Miscategorized listings are one item in the central
   plan. For each client and both sizes: the item's rank and text on the Roadmap, Action Items and
   Priorities; its evidence lands on the finding on Amazon Specs; it can be set aside or marked done
   through queueItemKey. The set-aside endpoints are the in-memory mock, so no live row is written. */

const ID = "signal:category_mismatch";
const KEY = "signal-category-mismatch";
const TITLE = "Refile potentially miscategorized listings";
const CLIENTS = [
  { name: "Fender", query: "" },
  { name: "Ledlenser", query: "client=ledlenser&" },
];
const SIZES = [
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
];

function underHalf(counts: number[]) {
  const total = counts.reduce((a, b) => a + b, 0);
  if (total < 6) return;
  for (const count of counts) expect(count, `a column holds ${count} of ${total}`).toBeLessThanOrEqual(total / 2);
}

async function noSidewaysScroll(page: import("@playwright/test").Page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over, "sideways scroll").toBeLessThanOrEqual(0);
}

for (const client of CLIENTS) {
  for (const size of SIZES) {
    const tag = `${client.name.toLowerCase()}-${size.width}`;
    test(`${client.name} ${size.width}x${size.height}: the Potentially Miscategorized item on the Roadmap, Action Items and Priorities`, async ({
      page,
      setAsides,
    }, info) => {
      test.setTimeout(360_000);
      await page.setViewportSize(size);
      const evidence: string[] = [];

      // Roadmap: the item sits in a column, and no column holds more than half.
      await page.goto(`/dashboard?${client.query}spoke=roadmap&tab=30-60-90-days`);
      const plan = page.locator(".drilldown-panel [data-roadmap-plan]");
      await expect(plan).toHaveAttribute("data-roadmap-sources", "ready", { timeout: 180_000 });
      await expect(plan).toHaveAttribute("data-roadmap-columns", /\[/, { timeout: LIVE_READ_TIMEOUT });
      underHalf(JSON.parse((await plan.getAttribute("data-roadmap-columns")) ?? "[]") as number[]);
      const roadmapItem = plan.locator(`[data-roadmap-item="${ID}"]`);
      await expect(roadmapItem).toHaveCount(1, { timeout: LIVE_READ_TIMEOUT });
      const label = (await roadmapItem.locator("[data-roadmap-item-label]").textContent())!.trim();
      expect(label).toMatch(/^\d+\. Potentially Miscategorized listings$/);
      const phase = await roadmapItem.locator("xpath=ancestor::*[@data-roadmap-phase][1]").getAttribute("data-roadmap-phase");
      await expect(roadmapItem).toContainText(/[\d,]+ of [\d,]+ Amazon listings are likely miscategorized, and the dollar estimate covers these [\d,]+ \([\d,]+ more are possible\)\./);
      await roadmapItem.scrollIntoViewIfNeeded();
      await noSidewaysScroll(page);
      await page.screenshot({ path: info.outputPath(`${tag}-roadmap.png`) });
      evidence.push(`Roadmap ${label} (${phase}): ${(await roadmapItem.innerText()).replace(/\s+/g, " ")}`);

      // Set aside on the Roadmap through the shared key, then restore it.
      await roadmapItem.locator(`[data-set-aside-open="${KEY}"]`).click();
      const form = plan.locator(`[data-roadmap-set-aside-form="${KEY}"]`);
      await form.locator("[data-set-aside-reason]").selectOption({ index: 1 });
      await form.locator("[data-set-aside-name]").fill("Test Person");
      await form.locator("[data-set-aside-save]").click();
      await expect(roadmapItem).toHaveCount(0);
      expect(setAsides.calls.at(-1)!.body).toMatchObject({ p_check_key: "command_center_queue", p_entity_key: KEY });
      underHalf(JSON.parse((await plan.getAttribute("data-roadmap-columns")) ?? "[]") as number[]);
      const history = plan.locator('[data-set-aside-history="command_center_queue"]');
      await history.locator("summary").click();
      await history.locator(`[data-set-aside-reopen="${KEY}"]`).click();
      await history.locator("[data-reopen-form] [data-set-aside-name]").fill("Test Person");
      await history.locator("[data-reopen-save]").click();
      await expect(roadmapItem).toHaveCount(1);
      evidence.push(`Roadmap set aside and restored, key ${KEY}`);

      // Action Items: the row's rank and text; its evidence opens Amazon Specs at the finding.
      await page.goto(`/dashboard?${client.query}spoke=suggestions&tab=urgent-interventions`);
      const row = page.locator(`.drilldown-panel [data-fix-row="${ID}"]`);
      await expect(row).toHaveCount(1, { timeout: 180_000 });
      const rank = (await row.locator("[data-fix-rank]").textContent())!.trim();
      const reason = await row.locator("[data-fix-rank]").getAttribute("data-fix-reason");
      expect(reason).toMatch(/^Touches [\d,]+ of [\d,]+ monitored listings \([\d.]+%\)\. Small effort, a listing or offer fix\.$/);
      await expect(row.locator("[data-fix-rank]")).toHaveAttribute("data-fix-title", TITLE);
      await expect(row).toContainText("Refile each listing under its likely right product type and category");
      await row.scrollIntoViewIfNeeded();
      await noSidewaysScroll(page);
      await page.screenshot({ path: info.outputPath(`${tag}-action-items.png`) });
      evidence.push(`Action Items #${rank} (${reason}): ${(await row.innerText()).replace(/\s+/g, " ")}`);
      await row.locator("[data-fix-open]").click();
      await expect(page.locator(".drilldown-tab-btn.active")).toHaveText("Amazon Specs");
      const finding = page.locator("#amazon-specs-category-mismatch");
      await expect(finding.locator(".content-box-title")).toContainText("Potentially Miscategorized", { timeout: 120_000 });
      await expect(finding.locator(".content-box-title")).toBeInViewport({ timeout: 10_000 });
      await noSidewaysScroll(page);
      await page.screenshot({ path: info.outputPath(`${tag}-finding.png`) });
      evidence.push(`Amazon Specs heading: ${(await finding.locator(".content-box-title").innerText()).replace(/\s+/g, " ")}`);

      // Priorities: the first 10 of the same order. The item shows only when it ranks in them.
      await page.goto(`/dashboard?${client.query}`.replace(/&$/, ""));
      await page.locator(".hdr-btn", { hasText: "Priorities" }).click();
      const panel = page.locator(".command-center");
      await expect(panel.locator(".cc-item").first()).toBeVisible({ timeout: LIVE_READ_TIMEOUT });
      await expect(page.locator(".cc-skeleton, [data-cc-loading]")).toHaveCount(0, { timeout: LIVE_READ_TIMEOUT });
      const ids = await panel.locator("[data-cc-set-aside]").evaluateAll((els) => els.map((el) => el.getAttribute("data-cc-set-aside") ?? ""));
      const position = ids.indexOf(ID) + 1;
      if (Number(rank) <= 10) {
        expect(position, `Priorities shows central #${rank}`).toBe(Number(rank));
        const card = panel.locator(".cc-item", { has: page.locator(`[data-cc-set-aside="${ID}"]`) });
        await expect(card.locator(".cc-item-title")).toHaveText(TITLE);
        await card.scrollIntoViewIfNeeded();
        await page.screenshot({ path: info.outputPath(`${tag}-priorities.png`) });
        evidence.push(`Priorities #${position}: ${(await card.innerText()).replace(/\s+/g, " ")}`);
        await card.locator("[data-cc-done]").click();
        const done = card.locator("[data-done-form]");
        await done.locator("[data-set-aside-name]").fill("Test Person");
        await done.locator("[data-done-save]").click();
        await expect(card).toHaveCount(0);
        expect(setAsides.calls.at(-1)!.body).toMatchObject({ p_check_key: "command_center_queue", p_entity_key: KEY });
        evidence.push(`Priorities marked done, key ${KEY}`);
      } else {
        expect(position, `central #${rank} is below the first 10`).toBe(0);
        evidence.push(`Priorities: not shown (central #${rank}, the card list holds the first 10)`);
      }
      await noSidewaysScroll(page);

      writeFileSync(info.outputPath(`${tag}-evidence.txt`), evidence.join("\n"));
      console.log(`[evidence] ${client.name} ${size.width}x${size.height}\n  ${evidence.join("\n  ")}`);
    });
  }
}
