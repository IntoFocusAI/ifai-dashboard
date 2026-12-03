// node --experimental-strip-types --import ./scripts/register-alias.mjs --import ./scripts/register-ts-extensions.mjs --test scripts/dollar-items.test.ts
// Worker 33.1: the dollar lift (decision B, 30 Nov 2026), the Amazon bullets line (item 4), and the
// AI slices (items 2 and 5), approved by Brian Magazu from PR 285.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { estimateExactPages, missingPagesShare } from "../lib/estimates/ai-slices.ts";
import { BULLET_LIFT_PER_MISSING, CONTENT_LIFT_CAP } from "../lib/estimates/benchmarks.ts";
import { combinedLiftShares, contentLifts, estimateContent, missingBullets } from "../lib/estimates/content.ts";
import { PHASE_1_LINES } from "../lib/estimates/rollup.ts";
import type { BrandRevenueInput } from "../lib/estimates/enterprise.ts";
import { FIX_LIST_PRIORITY_RULE } from "../lib/fender-canvas/action-items-fix-list.ts";
import { PRIORITIES_DESC } from "../lib/fender-canvas/command-center-from-live.ts";
import {
  DOLLAR_LIFT_COUNT,
  DOLLAR_LIFT_SENTENCE,
  DOLLAR_LIFT_WINDOW,
  liftLargestDollars,
  monthlyFigure,
  rankPriorities,
  rankReason,
  type RankInputs,
} from "../lib/fender-canvas/priority-rank.ts";
import type { FindabilityRow } from "../lib/findability/outcomes.ts";
import { resultFigureText, resultHeroText, sliceRangeTip, trailFigureText } from "../components/v3/live/estimates/trail-copy.ts";

const read = (rel: string) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

function item(id: string, extra: Partial<RankInputs>): { id: string; inputs: RankInputs } {
  return { id, inputs: { affected: null, base: null, unit: null, monthly: null, effort: "M", dependsOn: [], tier: "action", ...extra } };
}

/** 14 action items in reach order (item 1 widest), each 1 point apart in share, none with dollars. */
function ladder(): Array<{ id: string; inputs: RankInputs }> {
  return Array.from({ length: 14 }, (_, n) => item(`i${n + 1}`, { affected: 100 - 5 * n, base: 1000, unit: "listings" }));
}

test("dollar lift: the 3 largest monthly action items always sit in the top 10, displacing the lowest-ranked others", () => {
  const items = ladder();
  items[13]!.inputs.monthly = 30_000; // ranked 14th on reach: the Buy Box case
  items[11]!.inputs.monthly = 20_000; // 12th
  items[2]!.inputs.monthly = 10_000; // 3rd, already in
  items[12]!.inputs.monthly = 5_000; // 4th largest: not lifted
  const ranked = rankPriorities(items, { listings: 1000 });
  const top = ranked.slice(0, DOLLAR_LIFT_WINDOW).map((r) => r.id);
  assert.ok(top.includes("i14") && top.includes("i12") && top.includes("i3"));
  assert.equal(top.includes("i13"), false, "the fourth largest is not lifted");
  // i9 and i10 make room; the top 10 keeps the normal order among itself.
  assert.deepEqual(top, ["i1", "i2", "i3", "i4", "i5", "i6", "i7", "i8", "i12", "i14"]);
  // The displaced items lead the rest, in the normal order.
  assert.deepEqual(ranked.slice(DOLLAR_LIFT_WINDOW).map((r) => r.id), ["i9", "i10", "i11", "i13"]);
  assert.deepEqual(ranked.map((r) => r.rank), Array.from({ length: 14 }, (_, n) => n + 1));
});

test("dollar lift: unchanged when the largest are already in the top 10, or the list is 10 or shorter", () => {
  const items = ladder();
  items[0]!.inputs.monthly = 1;
  items[4]!.inputs.monthly = 2;
  const ranked = rankPriorities(items, { listings: 1000 });
  assert.deepEqual(ranked.map((r) => r.id), items.map((i) => i.id));
  const short = ladder().slice(0, 10);
  short[9]!.inputs.monthly = 99;
  assert.deepEqual(liftLargestDollars(short, (i) => i.inputs).map((i) => i.id), short.map((i) => i.id));
});

test("dollar lift: only items that need action are lifted; watch and on-track items are not", () => {
  const items = ladder();
  items[13]!.inputs.tier = "watch";
  items[13]!.inputs.monthly = 1_000_000;
  const ranked = rankPriorities(items, { listings: 1000 });
  assert.equal(ranked.at(-1)!.id, "i14");
  assert.equal(DOLLAR_LIFT_COUNT, 3);
});

test("dollar lift: explained where the ranking rule is explained", () => {
  assert.match(PRIORITIES_DESC, new RegExp(DOLLAR_LIFT_SENTENCE.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.ok(FIX_LIST_PRIORITY_RULE.includes(DOLLAR_LIFT_SENTENCE));
  assert.match(read("lib/fender-canvas/priority-rank.ts"), /Dollar lift \(Brian Magazu, decision B, 30 Nov 2026\)/);
  assert.equal(/'|—/.test(DOLLAR_LIFT_SENTENCE), false, "brand voice: no contractions or em dashes");
});

test("a range-only item's reason shows its monthly mid with the placeholder asterisk; the range goes in the tooltip (30 Nov 2026)", () => {
  const inputs = item("x", { monthly: 9_700, monthlyRange: { low: 939, high: 75_100, asterisk: true } }).inputs;
  const reason = rankReason(inputs);
  assert.match(reason, /\$9\.70K a month\*, analyst estimate\./);
  assert.equal(/\$939|75\.1K/.test(reason), false, "no range on screen");
  // The Action Items rank tooltip carries the range after the mid.
  assert.match(rankReason(inputs, { withRange: true }), /\$9\.70K a month\*, analyst estimate\. Range: \$939 to \$75\.1K a month\./);
  assert.deepEqual(monthlyFigure(inputs), { text: "$9.70K a month", asterisk: true, rangeTip: "Range: $939 to $75.1K a month" });
  // An ordinary item keeps its plain mid and has no range tooltip.
  assert.deepEqual(monthlyFigure({ monthly: 1_000 }), { text: "$1.00K a month", asterisk: false, rangeTip: null });
});

test("a range-only slice shows its mid on screen, its range in the tooltip, and both in the trail", () => {
  const slice = { status: "estimated" as const, range: { low: 11_300, mid: 116_000, high: 902_000 }, rangeOnly: true };
  assert.equal(resultFigureText(slice), "$116K");
  assert.deepEqual(resultHeroText(slice), { figure: "$116K", range: null });
  assert.equal(sliceRangeTip(slice), "Range: $11.3K to $902K a year");
  assert.equal(trailFigureText(slice), "$116K, range $11.3K to $902K");
  // Other lines are unchanged and carry no slice tooltip.
  const line = { ...slice, rangeOnly: false };
  assert.equal(sliceRangeTip(line), null);
  assert.equal(trailFigureText(line), resultFigureText(line));
});

test("item 4: 1% of sales per missing bullet (0.6% to 1.6%), combined under the 30% content cap", () => {
  assert.deepEqual([BULLET_LIFT_PER_MISSING.low, BULLET_LIFT_PER_MISSING.mid, BULLET_LIFT_PER_MISSING.high], [0.006, 0.01, 0.016]);
  assert.equal(missingBullets({ bulletCount: 3 }), 2);
  assert.equal(missingBullets({ bulletCount: 5 }), 0);
  assert.equal(missingBullets({ bulletCount: null }), null);
  const lifts = contentLifts({ asin: "A", bulletCount: 3 });
  assert.equal(lifts[0]!.lineId, "amazon_bullets");
  assert.ok(Math.abs(lifts[0]!.lift.mid - 0.02) < 1e-12);
  const est = estimateContent([{ asin: "A", bulletCount: 3, smartscoutHasRecord: true, smartscoutTtmRevenue: 100_000 }]);
  assert.equal(est.amazon_bullets.range?.mid, 2000);
  assert.equal(est.amazon_bullets.range?.low, 1200);
  assert.equal(est.amazon_bullets.range?.high, 3200);
  assert.ok(PHASE_1_LINES.includes("amazon_bullets"));
  // With specs below 70% (20% high) and A+ absent (8% high), the high stays under the 30% cap.
  const { shares } = combinedLiftShares(contentLifts({ asin: "B", bulletCount: 0, amazonCompletenessPct: 50, aplusState: "absent" }));
  const high = [...shares.values()].reduce((s, r) => s + r.high, 0);
  assert.ok(high <= CONTENT_LIFT_CAP.high + 1e-12);
});

const revenue: BrandRevenueInput = {
  annual_sales_usd: 1_000_000_000,
  basis: "public_placeholder",
  source_title: "Public figure",
  source_url: null,
  source_date: "2022",
  scope: "global, all channels",
};

function page(asin: string, state: string): FindabilityRow {
  return { asin, latest_state: state } as FindabilityRow;
}

test("item 2: exact pages, sales-weighted, a family page counts as half, unchecked left out", () => {
  const rows = [page("A", "exact_official_product"), page("B", "official_family_page"), page("C", "completed_not_found"), page("D", "not_checked")];
  const est = {
    inputs: [
      { asin: "A", smartscoutHasRecord: true, smartscoutTtmRevenue: 100 },
      { asin: "B", smartscoutHasRecord: true, smartscoutTtmRevenue: 300 },
      { asin: "C", smartscoutHasRecord: true, smartscoutTtmRevenue: 600 },
      { asin: "D", smartscoutHasRecord: true, smartscoutTtmRevenue: 5000 },
    ],
    ctx: {},
  };
  const share = missingPagesShare(rows, est);
  assert.equal(share.checked, 3);
  assert.equal(share.missing, 2);
  assert.equal(share.family, 1);
  // Brian Magazu, 30 Nov 2026: B's family page counts as half a page. (300 x 0.5 + 600) / 1,000.
  assert.equal(share.missingSales, 750);
  assert.equal(share.share, 0.75);
  // Proposal worked example: $1B x 0.163% x 15% x 95% x 50% = about $116K a year.
  const rate = { unbranded: { low: 0.00031, mid: 0.00163, high: 0.0061 }, branded: null };
  const result = estimateExactPages(revenue, rate, { ...share, share: 0.95 });
  assert.equal(result.rangeOnly, true);
  assert.equal(result.asterisk, true);
  assert.equal(result.countsInTotal, false);
  assert.equal(result.label, "analyst estimate");
  assert.ok(Math.abs(result.range!.mid - 116_137) <= 1, String(result.range!.mid));
  assert.ok(result.trail.notes.some((n) => /product-line page counts as half a page/.test(n)));
  assert.match(result.trail.formula, /A product-line page counts as half a page/);
  assert.ok(result.trail.inputs.some((i) => i.key === "family_page_credit" && i.value === "50%"));
  assert.ok(result.trail.benchmarks.some((b) => b.id === "family_page_credit"));
  assert.equal(estimateExactPages(revenue, rate, share).trail.inputs.find((i) => i.key === "listings_no_exact_page")?.value, "2 of 3, 1 of them with a product-line page");
  // No AI rate or no revenue: Not available*, never $0.
  assert.equal(estimateExactPages(null, rate, share).status, "not_available");
  assert.equal(estimateExactPages(revenue, null, share).status, "not_available");
});

test("items 2 and 5 are never added to Phase 1 and their copy keeps the brand voice", () => {
  const src = read("lib/estimates/ai-slices.ts");
  assert.equal(/—/.test(src), false);
  assert.match(src, /questionRole\(call\) === "unbranded_discovery" && callOutcome\(call\) === "competitor_win"/);
  assert.equal(PHASE_1_LINES.includes("brand_site_pages"), false);
  assert.equal(PHASE_1_LINES.includes("ai_actuation"), false);
});
