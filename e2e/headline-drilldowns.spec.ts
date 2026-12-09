import { expect, test } from "./fixtures";
import type { Locator, Page } from "@playwright/test";

/* FDD X-11: every headline opportunity opens to its checked source (a finding) or to its inputs
   and formula (an estimate). For each client, seven headline opportunities are opened: two
   Priorities dollars, the Briefing's monthly figure, Phase 1 on Revenue Estimates, an Action Items
   row's dollar, the Buy Box and MAP Leakage figures on Catalog Health, and a MAP Leakage row's
   checked retailer page. Each runs at 1280x720 and 1920x1080 with no sideways scroll. */

const CLIENTS = ["fender", "ledlenser"] as const;
const READ_MS = 120_000;
const SIZES = [
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
] as const;

function query(client: (typeof CLIENTS)[number], rest: string) {
  return `/dashboard?${client === "fender" ? "" : `client=${client}&`}${rest}`;
}

async function noSidewaysScroll(page: Page) {
  const scroll = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(scroll, "no sideways scroll").toBeLessThanOrEqual(0);
}

/** Opens the trail behind a dollar: inputs and formula on screen, labeled analyst estimate. Returns its figure. */
async function opensTrail(page: Page, trigger: Locator): Promise<string> {
  await trigger.scrollIntoViewIfNeeded();
  const lineId = await trigger.getAttribute("data-estimate-trigger");
  expect(lineId, "the figure names its estimate line").toBeTruthy();
  await trigger.click();
  const dialog = page.locator(`[role="dialog"][data-estimate-trail="${lineId}"]`);
  await expect(dialog).toBeVisible();
  await expect(dialog.locator("[data-analyst-estimate]")).toHaveText("Analyst estimate");
  await expect(dialog.locator("[data-estimate-formula]")).not.toBeEmpty();
  expect(await dialog.locator("[data-estimate-input]").count(), "the trail lists its inputs").toBeGreaterThan(0);
  const figure = (await dialog.locator("[data-estimate-figure]").textContent()) ?? "";
  await noSidewaysScroll(page);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  return figure;
}

async function openTab(page: Page, client: (typeof CLIENTS)[number], spoke: string, slug: string) {
  await page.goto(query(client, `spoke=${spoke}&tab=${slug}`));
  await expect(page.locator(".drilldown-panel")).toBeVisible({ timeout: 60_000 });
}

for (const client of CLIENTS) {
  for (const size of SIZES) {
    test.describe(`X-11 headline drill-downs (${client}, ${size.width}x${size.height})`, () => {
      test.describe.configure({ timeout: 420_000 });
      test.use({ viewport: size });

      test("each headline opportunity opens its inputs and formula, or its checked source", async ({ page }) => {
        // 1-2. Priorities: the monthly analyst estimate in a card opens the same estimate, a month.
        await page.goto(query(client, "priorities=1"));
        const priorityFigures = page.locator(".cc-item [data-priority-trail]");
        await expect(priorityFigures.first()).toBeVisible({ timeout: READ_MS });
        expect(await priorityFigures.count(), "at least two Priorities dollars open a trail").toBeGreaterThanOrEqual(2);
        for (const index of [0, 1]) {
          const trigger = priorityFigures.nth(index);
          const card = ((await trigger.textContent()) ?? "").replace(/ a month$/, "");
          const figure = await opensTrail(page, trigger);
          // The middle-figure rule (decision 149): the trail's figure is the card's figure.
          expect(figure.startsWith(`${card},`) || figure.startsWith(card), `trail ${figure} leads with ${card}`).toBe(true);
        }
        // A card with no dollar still opens its evidence tab.
        await page.locator(".cc-item .cc-open-btn").first().click();
        await expect(page.locator(".drilldown-panel")).toBeVisible();

        // 3. The Briefing's monthly potential lost brand revenue.
        await page.goto(query(client, "spoke=hub"));
        await opensTrail(page, page.locator('[data-briefing-revenue-figure] [data-estimate-trigger="monthly_potential"]').first());

        // 4. Phase 1 on Revenue Estimates.
        await openTab(page, client, "suggestions", "revenue-estimates");
        await opensTrail(page, page.locator('[data-estimate-card] [data-estimate-trigger="phase_1"]').first());

        // 5. An Action Items row's dollar.
        await openTab(page, client, "suggestions", "urgent-interventions");
        const rowFigure = page.locator("[data-fix-list] [data-estimate-trigger]").first();
        await expect(rowFigure).toBeVisible({ timeout: READ_MS });
        await opensTrail(page, rowFigure);

        // 6. The Buy Box figure on Suppressed Listings.
        await openTab(page, client, "ecommerce", "suppressed-listings");
        const buyBox = page.locator('[data-estimate-trigger="buy_box"]').first();
        await expect(buyBox).toBeVisible({ timeout: READ_MS });
        await opensTrail(page, buyBox);

        // 7. MAP Leakage: the yearly line opens its trail, and a below-MAP row links to its checked page.
        await openTab(page, client, "ecommerce", "map");
        const mapLine = page.locator('[data-estimate-line-card="map_leakage"] [data-estimate-trigger]');
        await expect(mapLine).toBeVisible({ timeout: READ_MS });
        await opensTrail(page, mapLine);
        const checkedPage = page.locator('.drilldown-panel a[href^="https://"][target="_blank"]').first();
        await expect(checkedPage).toBeVisible({ timeout: READ_MS });
        expect(await checkedPage.getAttribute("href")).toMatch(/^https:\/\//);
        await noSidewaysScroll(page);
      });

      /* ST-01 (Worker 37.6, after workers 33.19 and 33.20): each data spoke's story has one dollar
         card that opens its trail, whose figure is the card's figure, and each card holds its figure
         until every input it depends on has loaded, so the first figure it shows is the settled one. */
      test("each spoke story's dollar card opens a trail with the card's figure", async ({ page }) => {
        // Records every figure each story card shows, in order, from the first paint of the page.
        await page.addInitScript(() => {
          const w = window as unknown as { __storyFigures: Record<string, string[]> };
          w.__storyFigures = {};
          const sample = () => {
            document.querySelectorAll("[data-story-figure]").forEach((card) => {
              const key = card.getAttribute("data-story-figure") ?? "";
              const text = (card.querySelector("[data-story-figure-text]")?.textContent ?? "").trim();
              const seen = (w.__storyFigures[key] ??= []);
              if (text && seen[seen.length - 1] !== text) seen.push(text);
            });
          };
          new MutationObserver(sample).observe(document, { childList: true, subtree: true, characterData: true });
        });
        let trails = 0;
        for (const bubble of ["spoke-retail", "spoke-aeo", "spoke-specs", "spoke-competitors"]) {
          await page.goto(query(client, ""));
          await page.locator(`[data-graph-node-id='${bubble}']`).focus();
          const card = page.locator("[data-story-column] .story-dollar");
          if (!(await card.count())) continue;
          const figureEl = card.locator("[data-story-figure-text]");
          await expect(figureEl).toBeVisible({ timeout: READ_MS });
          await expect(card.locator("[data-pending-figure]")).toHaveCount(0, { timeout: READ_MS });
          const read = async () => ((await figureEl.textContent()) ?? "").trim();
          const first = await read();
          await expect(page.locator("[data-graph-node-id='spoke-fixes']")).toContainText("$", { timeout: READ_MS });
          await page.waitForTimeout(4_000);
          const figure = await read();
          expect(figure, `${bubble}: the first figure shown is the settled one`).toBe(first);
          const key = (await card.getAttribute("data-story-figure")) ?? "";
          const seen = await page.evaluate(() => (window as unknown as { __storyFigures: Record<string, string[]> }).__storyFigures);
          test.info().annotations.push({ type: `${bubble} figures`, description: JSON.stringify(seen) });
          expect((seen[key] ?? []).length, `${bubble}: ${key} showed ${(seen[key] ?? []).join(" then ")}`).toBeLessThanOrEqual(1);
          const column = await page.locator("[data-story-column]").evaluate((el) => el.scrollHeight - el.clientHeight);
          expect(column, `${bubble}: the story column does not scroll`).toBeLessThanOrEqual(0);
          await noSidewaysScroll(page);
          const lineId = await card.getAttribute("data-story-trail");
          if (!lineId || !figure.startsWith("$")) continue;
          trails += 1;
          await card.click();
          const dialog = page.locator(`[role="dialog"][data-estimate-trail="${lineId}"]`);
          await expect(dialog, `${bubble}: the card opens its trail`).toBeVisible();
          const trailFigure = ((await dialog.locator("[data-estimate-figure]").textContent()) ?? "").trim();
          // A range-only slice (the Radar outreach slice) shows its range in the trail; the card shows its middle.
          if (!trailFigure.includes(" to ")) {
            expect(trailFigure.startsWith(figure.replace("*", "")), `${bubble}: trail ${trailFigure} leads with card ${figure}`).toBe(true);
          }
          await expect(dialog.locator("[data-analyst-estimate]")).toHaveText("Analyst estimate");
          await noSidewaysScroll(page);
          await page.keyboard.press("Escape");
          await expect(dialog).toHaveCount(0);
        }
        expect(trails, "at least one story's card opens a trail").toBeGreaterThanOrEqual(1);
      });
    });
  }
}
