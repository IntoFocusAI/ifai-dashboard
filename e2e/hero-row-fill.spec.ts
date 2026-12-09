import { expect, test, type Page } from "@playwright/test";

/* X-36 (decision 110): at 1280x720, on every tab for both clients, no hero row leaves more than
   a third of its width empty. The hero row is the top-most row of cards in the tab (a full-width
   card that holds smaller cards is a section, so its first row of cards is measured instead).
   Cards, and any text or chart beside them in the same band, count as filled. Tabs are read from
   the panel, so a new tab is covered without editing this file. */

const CLIENTS = ["fender", "ledlenser"] as const;
const SPOKES = ["hub", "ecommerce", "aeo", "specs", "competitors", "suggestions", "roadmap"] as const;
const MAX_EMPTY_PCT = 100 / 3;

test.use({ viewport: { width: 1280, height: 720 } });

async function settle(page: Page) {
  await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
  await page
    .waitForFunction(() => !document.querySelector(".drilldown-body [data-loading-mark]"), null, { timeout: 15_000 })
    .catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
}

type HeroRow = { hero: false } | { hero: true; emptyPct: number; cards: number };

/** Share of the tab's content width the hero row leaves empty, in percent. */
function measureHeroRow(): HeroRow {
  const body = document.querySelector(".drilldown-body");
  if (!body) return { hero: false };
  const kids = [...body.children].filter((c) => c.getBoundingClientRect().width > 0);
  let root: Element = kids.length === 1 ? kids[0] : body;
  let left = 0;
  let width = 0;
  const frame = () => {
    const s = getComputedStyle(root);
    const r = root.getBoundingClientRect();
    left = r.left + parseFloat(s.paddingLeft) + parseFloat(s.borderLeftWidth);
    width = r.width - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) - parseFloat(s.borderLeftWidth) - parseFloat(s.borderRightWidth);
  };
  frame();
  const vh = window.innerHeight;
  const visible = (el: Element) => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    const s = getComputedStyle(el);
    return s.visibility !== "hidden" && s.display !== "none" && parseFloat(s.opacity) > 0;
  };
  const painted = (c: string) => Boolean(c) && c !== "transparent" && !/rgba\([^)]*,\s*0\)$/.test(c);
  const isCard = (el: Element) => {
    if (el.closest("table, button, select, input, svg, [role=tooltip], .drilldown-tabs")) return false;
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    // Round 3b: a closed explainer bubble (.explainer-callout) is a bordered box one line tall.
    if ((r.height < 48 && !el.matches(".explainer-callout")) || r.width < 80) return false;
    const sides = (["Top", "Right", "Bottom", "Left"] as const).filter(
      (k) => parseFloat(s[`border${k}Width`]) > 0 && painted(s[`border${k}Color`]),
    ).length;
    return sides >= 3 || painted(s.backgroundColor);
  };
  let onScreen: Element[];
  for (;;) {
    const all = [...root.querySelectorAll("*")].filter((el) => visible(el) && isCard(el));
    const cards = all.filter((el) => !all.some((o) => o !== el && o.contains(el)));
    onScreen = cards.filter((c) => c.getBoundingClientRect().top < vh);
    if (!onScreen.length) return { hero: false };
    onScreen.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
    const top0 = onScreen[0];
    const inner = [...top0.querySelectorAll("*")].some((el) => visible(el) && isCard(el) && el.getBoundingClientRect().top < vh);
    if (top0.getBoundingClientRect().width >= 0.9 * width && inner) {
      root = top0;
      frame();
      continue;
    }
    break;
  }
  const first = onScreen[0].getBoundingClientRect();
  const overlap = (r: DOMRect, t: number, b: number) => Math.max(0, Math.min(r.bottom, b) - Math.max(r.top, t));
  const rowCards = onScreen.filter((c) => {
    const r = c.getBoundingClientRect();
    return overlap(r, first.top, first.bottom) >= 0.5 * Math.min(r.height, first.height);
  });
  const top = Math.min(...rowCards.map((c) => c.getBoundingClientRect().top));
  const bottom = Math.max(...rowCards.map((c) => c.getBoundingClientRect().bottom));
  const spans: Array<[number, number]> = rowCards.map((c) => {
    const r = c.getBoundingClientRect();
    return [r.left, r.right];
  });
  const inBand = (r: DOMRect) => r.width > 0 && r.height > 0 && (r.top + r.bottom) / 2 >= top && (r.top + r.bottom) / 2 <= bottom;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const node = n;
    if (!node.textContent?.trim() || rowCards.some((c) => c.contains(node))) continue;
    if (!node.parentElement || !visible(node.parentElement)) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const r of range.getClientRects()) if (inBand(r)) spans.push([r.left, r.right]);
  }
  root.querySelectorAll("svg, img, canvas").forEach((el) => {
    if (rowCards.some((c) => c.contains(el)) || !visible(el)) return;
    const r = el.getBoundingClientRect();
    if (inBand(r)) spans.push([r.left, r.right]);
  });
  const clipped = spans
    .map(([a, b]): [number, number] => [Math.max(a, left), Math.min(b, left + width)])
    .filter(([a, b]) => b > a)
    .sort((x, y) => x[0] - y[0]);
  let filled = 0;
  let cur: [number, number] | null = null;
  for (const [a, b] of clipped) {
    if (!cur || a > cur[1]) {
      if (cur) filled += cur[1] - cur[0];
      cur = [a, b];
    } else cur[1] = Math.max(cur[1], b);
  }
  if (cur) filled += cur[1] - cur[0];
  return { hero: true, cards: rowCards.length, emptyPct: Math.round((1 - filled / width) * 1000) / 10 };
}

for (const client of CLIENTS) {
  test.describe(`Hero rows fill the width at 1280x720 (${client})`, () => {
    test.beforeEach(async ({ page }) => {
      await page.context().addCookies([
        { name: "ifai_guest_fender", value: "1", domain: "localhost", path: "/" },
        { name: `ifai_guest_${client}`, value: "1", domain: "localhost", path: "/" },
      ]);
    });

    for (const spoke of SPOKES) {
      test(`${spoke}: no hero row leaves more than a third empty`, async ({ page }) => {
        test.setTimeout(300_000);
        const query = client === "fender" ? "" : `client=${client}&`;
        await page.goto(`/dashboard?${query}spoke=${spoke}`);
        const skipLogin = page.getByRole("button", { name: "Skip Login" });
        if (await skipLogin.isVisible().catch(() => false)) await skipLogin.click();
        await expect(page.locator(".drilldown-panel")).toBeVisible({ timeout: 60_000 });
        await settle(page);

        const tabs = page.locator(".drilldown-tab-btn");
        const count = Math.max(await tabs.count(), 1);
        for (let i = 0; i < count; i++) {
          let label: string = spoke;
          if (await tabs.count()) {
            label = (await tabs.nth(i).innerText()).trim().replace(/\s+/g, " ");
            await tabs.nth(i).click();
            await expect(tabs.nth(i)).toHaveClass(/\bactive\b/);
            await settle(page);
          }
          await page.locator(".drilldown-body").evaluate((el) => el.scrollTo(0, 0));
          const row = await page.evaluate(measureHeroRow);
          if (row.hero) {
            expect
              .soft(row.emptyPct, `${client} ${spoke} › ${label}: hero row leaves ${row.emptyPct}% empty`)
              .toBeLessThanOrEqual(MAX_EMPTY_PCT);
          }
        }
      });
    }
  });
}

/* X-36 at 1280 by 720, for both clients: the panel header is one row on Category Battlecards, the
   active sub-tab shows once, the shared engine switch sits in the tab's filter box, the hero cards
   carry their detail lines beside the figure, no hero row is more than a third empty, and the table
   starts above the fold. At 1100 wide the header wraps to two rows with no sideways scroll. */

type Client = (typeof CLIENTS)[number];

const url = (client: Client, query: string) => `/dashboard?${client === "fender" ? "" : `client=${client}&`}${query}`;

async function guest(page: Page) {
  await page.context().addCookies([
    { name: "ifai_guest_fender", value: "1", domain: "localhost", path: "/" },
    { name: "ifai_guest_ledlenser", value: "1", domain: "localhost", path: "/" },
  ]);
}

/** Share of the hero row's width that no text, pie or icon covers, in percent. */
function heroEmptyShare(page: Page, selector: string): Promise<number> {
  return page.locator(selector).first().evaluate((row) => {
    const box = row.getBoundingClientRect();
    const spans: Array<[number, number]> = [];
    const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      let rects: DOMRect[] = [];
      if (node.nodeType === Node.TEXT_NODE) {
        if (!node.textContent?.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        rects = [...range.getClientRects()];
      } else if (node instanceof SVGSVGElement || (node as Element).matches?.("[data-citation-pie-disc]")) {
        rects = [(node as Element).getBoundingClientRect()];
      }
      for (const rect of rects) if (rect.width > 0) spans.push([Math.max(rect.left, box.left), Math.min(rect.right, box.right)]);
    }
    spans.sort((a, b) => a[0] - b[0]);
    let covered = 0;
    let current: [number, number] | null = null;
    for (const [left, right] of spans) {
      if (!current || left > current[1]) {
        if (current) covered += current[1] - current[0];
        current = [left, right];
      } else current[1] = Math.max(current[1], right);
    }
    if (current) covered += current[1] - current[0];
    return Math.round((1 - covered / box.width) * 100);
  });
}

for (const client of CLIENTS) {
  test.describe(`X-36 compact panel header and hero band (${client})`, () => {
    test.beforeEach(async ({ page }) => guest(page));

    test("Category Battlecards: one header row, switch in the filter box, heroes with details beside", async ({ page }) => {
      test.setTimeout(240_000);
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.goto(url(client, "spoke=competitors&tab=category-battlecards"));
      const heroes = page.locator("[data-ai-battle-heroes]");
      await expect(heroes.locator("[data-ai-ontrack-figure]")).toContainText(/\d+ of \d+/, { timeout: 120_000 });

      const bar = page.locator("[data-drilldown-bar]");
      const barBox = (await bar.boundingBox())!;
      expect(barBox.height, "back pill, crumb, sub-tabs, date pill and Close panel share one row").toBeLessThanOrEqual(56);
      const tabTop = (await page.locator(".drilldown-tab-btn.active").boundingBox())!.y;
      const dateTop = (await bar.locator("[data-ai-history-trigger]").boundingBox())!.y;
      const closeTop = (await bar.locator(".drilldown-hide-btn").boundingBox())!.y;
      expect(Math.abs(dateTop - tabTop)).toBeLessThanOrEqual(6);
      expect(Math.abs(closeTop - tabTop)).toBeLessThanOrEqual(6);
      expect((await bar.innerText()).match(/Category Battlecards/g)?.length, "the tab name shows once").toBe(1);
      await expect(bar.locator(".drilldown-crumb")).toContainText("Competitive Radar");

      const chips = page.locator("[data-ai-battle-chips]");
      await expect(page.locator(".ai-engine-switch")).toHaveCount(1);
      await expect(chips.locator(".ai-engine-switch [data-ai-engine-choice='all']")).toBeVisible();
      const switchBox = (await chips.locator(".ai-engine-switch").boundingBox())!;
      const engineBox = (await chips.locator(".ai-battle-chip-group[aria-label='Engine']").boundingBox())!;
      expect(engineBox.x, "the Engine chips sit beside the switch").toBeGreaterThan(switchBox.x + switchBox.width);
      expect(engineBox.y).toBeLessThan(switchBox.y + switchBox.height);
      expect(engineBox.height, "the Engine chips keep one line").toBeLessThanOrEqual(switchBox.height + 2);
      const leadsBox = (await chips.locator(".ai-battle-chip-group[aria-label='Who leads']").boundingBox())!;
      const shownBox = (await chips.locator("[data-ai-battle-shown]").boundingBox())!;
      expect(shownBox.y + shownBox.height / 2, "the count ends the Who leads row").toBeGreaterThan(leadsBox.y);
      expect(shownBox.y + shownBox.height / 2).toBeLessThan(leadsBox.y + leadsBox.height);
      expect(shownBox.x).toBeGreaterThan(leadsBox.x + leadsBox.width);

      for (const card of await heroes.locator("[data-hero-compact]").all()) {
        const figure = (await card.locator(".hero-compact-figure").boundingBox())!;
        const details = (await card.locator(".hero-compact-details").boundingBox())!;
        expect(details.x, "detail lines sit beside the figure and pie").toBeGreaterThanOrEqual(figure.x + figure.width);
      }
      expect(await heroEmptyShare(page, "[data-ai-battle-heroes]"), "no hero row more than a third empty").toBeLessThanOrEqual(33);
      const theadTop = (await page.locator(".ai-battlecards thead").boundingBox())!.y;
      expect(theadTop, "the table header starts above the fold").toBeLessThan(720);

      // A filter chip still filters, and the switch still switches; the two stay separate controls.
      await chips.locator("[data-ai-battle-chip='lead:other']").click();
      await expect(chips.locator("[data-ai-battle-active-chip]")).toHaveText("Another brand leads");
      await chips.locator("[data-ai-battle-clear]").click();
      await expect(chips.locator("[data-ai-battle-active-chip]")).toHaveCount(0);
    });

    test("the header wraps to two clean rows at 1100 wide", async ({ page }) => {
      test.setTimeout(240_000);
      await page.setViewportSize({ width: 1100, height: 720 });
      await page.goto(url(client, "spoke=competitors&tab=category-battlecards"));
      const bar = page.locator("[data-drilldown-bar]");
      await expect(bar.locator("[data-ai-history-trigger]")).toBeVisible({ timeout: 120_000 });
      const barBox = (await bar.boundingBox())!;
      expect(barBox.height).toBeLessThanOrEqual(90);
      const close = (await bar.locator(".drilldown-hide-btn").boundingBox())!;
      expect(close.x + close.width).toBeLessThanOrEqual(barBox.x + barBox.width);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1100);
    });

    // Round 3b (Brian Magazu, 8 Dec 2026): Engine Comparison's four hero cards dropped their N of M
    // lines to save space, so their text no longer covers two thirds of the row; the card-box check
    // ("no hero row leaves more than a third empty") still covers that tab.
    test("Run Details and Run Summary heroes leave no more than a third empty", async ({ page }) => {
      test.setTimeout(300_000);
      await page.setViewportSize({ width: 1280, height: 720 });
      for (const [query, row] of [
        ["spoke=aeo&tab=run-details", "[data-hero-band]"],
        ["spoke=aeo&tab=run-summary", "[data-ai-run-summary-lead]"],
      ] as const) {
        await page.goto(url(client, query));
        await expect(page.locator(`${row} [data-ai-win-rate='unbranded_discovery']`)).toContainText(/\d+\.\d%/, { timeout: 120_000 });
        expect(await heroEmptyShare(page, row), query).toBeLessThanOrEqual(33);
      }
    });
  });
}

/* X-36 round 3, for both clients at 1280 by 720: the hero cards on Suppressed Listings, Catalog
   Governance, Out of Stock, Amazon Specs and Amazon A+ Matrix are one height, and on Run Summary, Run
   Details and Product Fact Checks the hero card sits beside the Engines switch, not under it. */

const EQUAL_TABS = [
  ["spoke=ecommerce&tab=suppressed-listings", "[data-suppressed-listings-top]"],
  ["spoke=ecommerce&tab=catalog-governance", "[data-catalog-governance-lead-row]"],
  ["spoke=ecommerce&tab=out-of-stock", "[data-stock-loss-lead]"],
  ["spoke=specs&tab=amazon-specs", "[data-amazon-specs-band]"],
  ["spoke=specs&tab=amazon-a-matrix", "[data-aplus-matrix-lead]"],
] as const;

const SWITCH_TABS = ["run-summary", "run-details", "product-fact-checks"] as const;

for (const client of CLIENTS) {
  test.describe(`X-36 round 3 (${client})`, () => {
    test.beforeEach(async ({ page }) => guest(page));

    test("hero cards on a row share one height", async ({ page }) => {
      test.setTimeout(300_000);
      await page.setViewportSize({ width: 1280, height: 720 });
      for (const [query, band] of EQUAL_TABS) {
        await page.goto(url(client, query));
        const heroes = page.locator(`${band} [data-hero-band-heroes] .findability-lead-card`);
        await expect(heroes.first()).toBeVisible({ timeout: 120_000 });
        await settle(page);
        const boxes = (await heroes.evaluateAll((cards) =>
          cards.map((card) => {
            const r = card.getBoundingClientRect();
            return { top: Math.round(r.top), height: Math.round(r.height) };
          }),
        ));
        const firstRow = boxes.filter((box) => Math.abs(box.top - boxes[0].top) <= 2);
        const heights = firstRow.map((box) => box.height);
        expect(Math.max(...heights) - Math.min(...heights), `${query}: ${heights.join(", ")}`).toBeLessThanOrEqual(1);
      }
    });

    test("Run Summary, Run Details and Product Fact Checks put the hero beside the Engines switch", async ({ page }) => {
      test.setTimeout(300_000);
      await page.setViewportSize({ width: 1280, height: 720 });
      for (const tab of SWITCH_TABS) {
        await page.goto(url(client, `spoke=aeo&tab=${tab}`));
        const band = page.locator("[data-ai-engine-band]");
        await expect(band.locator("[data-ai-engine-switch='ready']")).toBeVisible({ timeout: 120_000 });
        await expect(page.locator(".ai-engine-switch")).toHaveCount(1);
        const switchBox = (await band.locator(".ai-engine-switch").boundingBox())!;
        const heroBox = (await band.locator(".ai-engine-band-main").boundingBox())!;
        expect(heroBox.x, `${tab}: the hero starts right of the switch`).toBeGreaterThan(switchBox.x + switchBox.width);
        expect(heroBox.y, `${tab}: the hero shares the switch's band`).toBeLessThan(switchBox.y + switchBox.height);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1280);
      }
    });

    test("Engine Comparison: Without API and API only explain live web and model memory (decision 228)", async ({ page }) => {
      test.setTimeout(240_000);
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.goto(url(client, "spoke=competitors&tab=engine-comparison"));
      const tip = page.locator(".node-tooltip.node-tooltip-definition.visible");
      for (const [choice, title] of [["search", "Live web"], ["api", "Model memory"]] as const) {
        const button = page.locator(`.ai-engine-switch [data-ai-engine-choice='${choice}']`);
        await expect(button).toBeEnabled({ timeout: 120_000 });
        await expect(button).not.toHaveAttribute("title");
        await button.locator(".ifai-term").hover();
        await expect(tip).toContainText(title);
        await page.mouse.move(0, 0);
      }

      // Two hero figures in the band, each with a pie; they follow the Engines switch. Round 3b
      // (Brian Magazu, 8 Dec 2026): on this tab the N of M sits in each percentage's tooltip only.
      const groups = page.locator("[data-ai-engine-comparison-band] [data-ai-engine-group-hero]");
      await expect(groups).toHaveCount(2);
      for (const group of ["search", "api"] as const) {
        const rate = page.locator(`[data-ai-engine-group-rate='${group}']`);
        await expect(rate).toContainText(/\d+\.\d%/);
        await expect(rate.locator(".ifai-term").first()).toHaveAttribute(
          "data-ifai-tooltip-desc",
          /\d[\d,]* of \d[\d,]* resolved answers/,
        );
        await expect(page.locator(`[data-citation-pie-disc='engine-group-${group}']`)).toBeVisible();
      }
      const band = page.locator("[data-ai-engine-comparison-band]");
      await expect(band.locator("[data-citation-pie-disc]")).toHaveCount(4);
      await expect(band).not.toContainText(/\d of \d[\d,]* resolved answers/);
      await page.locator(".ai-engine-switch [data-ai-engine-choice='api']").click();
      await expect(groups).toHaveCount(1);
      await expect(groups.first()).toHaveAttribute("data-ai-engine-group-hero", "api");
      await page.locator(".ai-engine-switch [data-ai-engine-choice='all']").click();
      await expect(groups).toHaveCount(2);

      // Round 3b: each hero percentage keeps its tooltip and opens its rows on Run Details. A group
      // figure also sets the Engines switch to its group, so Run Details lists only those engines.
      for (const role of ["unbranded_discovery", "branded_consideration"]) {
        await expect(page.locator(`[data-ai-win-rate='${role}'] .ifai-evidence-link [data-ifai-tooltip-desc]`)).toHaveCount(1);
      }
      const live = page.locator("[data-ai-engine-group-rate='search'] .ifai-evidence-link");
      await expect(live.locator("[data-ifai-tooltip-desc]")).toHaveAttribute("data-ifai-tooltip-desc", /resolved answers/);
      const color = await page.locator("[data-ai-engine-group-rate='search']").evaluate((el) => getComputedStyle(el).color);
      expect(await live.evaluate((el) => getComputedStyle(el).color)).toBe(color);
      await live.click();
      await expect(page.locator(".drilldown-tab-btn.active")).toHaveText("Run Details", { timeout: 60_000 });
      await expect(page.locator("[data-ai-role-filter='unbranded_discovery']")).toBeVisible({ timeout: 60_000 });
      await expect(page.locator(".ai-engine-switch [data-ai-engine-choice='search']")).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator("#ai-simulation-list td[data-engine-group='api']")).toHaveCount(0);
    });

    test("round 3b: Catalog Health explainers start closed, so the notes are no taller than the heroes", async ({ page }) => {
      test.setTimeout(300_000);
      await page.setViewportSize({ width: 1280, height: 720 });
      for (const [query, band] of EQUAL_TABS.slice(0, 3)) {
        await page.goto(url(client, query));
        const explainer = page.locator(`${band} .explainer-callout`);
        await expect(explainer).toBeVisible({ timeout: 120_000 });
        await settle(page);
        const toggle = explainer.locator("[data-explainer-toggle]");
        await expect(toggle).toHaveAttribute("aria-expanded", "false");
        await expect(explainer.locator("[data-explainer-body]")).toBeHidden();
        const heroes = (await page.locator(`${band} [data-hero-band-heroes]`).boundingBox())!;
        const notes = (await page.locator(`${band} [data-hero-band-notes]`).boundingBox())!;
        if (Math.abs(notes.y - heroes.y) <= 2) {
          expect(notes.height, `${query}: notes beside the heroes`).toBeLessThanOrEqual(heroes.height + 1);
        }
        await toggle.click();
        await expect(toggle).toHaveAttribute("aria-expanded", "true");
        await expect(explainer.locator("[data-explainer-body]")).toBeVisible();
      }
    });

    test("round 3b: Amazon Specs puts Top missing fields level with the heroes and the table above the fold", async ({ page }) => {
      test.setTimeout(240_000);
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.goto(url(client, "spoke=specs&tab=amazon-specs"));
      const band = page.locator("[data-amazon-specs-band]");
      const box = band.locator("[data-hero-band-notes] [data-spec-missing-fields-box]");
      await expect(box).toBeVisible({ timeout: 120_000 });
      await settle(page);
      const heroes = (await band.locator("[data-hero-band-heroes]").boundingBox())!;
      expect(Math.abs((await box.boundingBox())!.y - heroes.y)).toBeLessThanOrEqual(2);
      const toggle = band.locator("[data-amazon-specs-required-toggle]");
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      await expect(band.locator("[data-amazon-specs-required-detail]")).toBeHidden();
      const table = page.locator("#spec-readiness-by-asin");
      const finding = page.locator("[data-amazon-specs-mismatch]");
      const tableBox = (await table.boundingBox())!;
      expect(tableBox.y).toBeLessThan(720);
      if (await finding.count()) expect((await finding.boundingBox())!.y).toBeGreaterThan(tableBox.y);
      await toggle.click();
      await expect(band.locator("[data-amazon-specs-required-detail]")).toBeVisible();
      await expect(band.locator("[data-amazon-specs-required-detail]")).toContainText("Required fields");
    });

    test("round 3b: the Buy Box explainer reads Draft B and Findability's to-do row starts closed", async ({ page }) => {
      test.setTimeout(240_000);
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.goto(url(client, "spoke=ecommerce&tab=suppressed-listings"));
      const explainer = page.locator("[data-suppressed-listings-notes]");
      await expect(explainer).toBeVisible({ timeout: 120_000 });
      await explainer.locator("[data-explainer-toggle]").click();
      const body = explainer.locator("[data-explainer-body]");
      await expect(body).toContainText("Amazon withholds the Buy Box when the offer costs more than the lowest price it found elsewhere.");
      await expect(body).not.toContainText("recently found outside Amazon");
      await expect(body.locator(".ifai-term", { hasText: "Buy Box" }).first()).toHaveAttribute(
        "data-ifai-tooltip-desc",
        /does not name the store[\s\S]*confirmed only where Amazon published that price\./,
      );

      await page.goto(url(client, "spoke=specs&tab=findability"));
      const toggle = page.locator("[data-findability-todos-toggle]");
      await expect(toggle).toBeVisible({ timeout: 120_000 });
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      await expect(page.locator("[data-findability-todos-body]")).toBeHidden();
      await toggle.click();
      await expect(page.locator("[data-findability-todos-body] [data-findability-todo]").first()).toBeVisible();
    });

    test("round 3b: the panel starts right under the header, even after the header wrapped", async ({ page }) => {
      test.setTimeout(240_000);
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.goto(url(client, "spoke=aeo&tab=product-fact-checks"));
      const panel = page.locator(".drilldown-panel.open");
      await expect(panel).toBeVisible({ timeout: 120_000 });
      await page.setViewportSize({ width: 600, height: 720 });
      await page.waitForTimeout(800);
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.waitForTimeout(1200);
      const header = (await page.locator(".top-header").boundingBox())!;
      const panelBox = (await panel.boundingBox())!;
      expect(header.height).toBeLessThanOrEqual(64);
      expect(Math.abs(panelBox.y - (header.y + header.height))).toBeLessThanOrEqual(1);
    });
  });
}
