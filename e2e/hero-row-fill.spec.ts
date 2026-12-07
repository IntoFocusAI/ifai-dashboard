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
    if (r.height < 48 || r.width < 80) return false;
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
