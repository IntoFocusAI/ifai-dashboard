// Line 2's two rules (Brian Magazu, 10 Dec 2026): each withheld listing's figure is capped at 80% of
// its own SmartScout sales in the last 12 months (low, mid and high each), and a listing counts only
// once the Buy Box history shows it withheld for 24 hours. Synthetic listings and readings, hand-checked.
import assert from "node:assert/strict";
import { test } from "node:test";
import { BUY_BOX_LOST_SHARE, BUY_BOX_SALES_CAP, BUY_BOX_WITHHELD_HOURS } from "../lib/estimates/benchmarks.ts";
import { BUY_BOX_24H_RULE, buyBoxListingMath, buyBoxRateSplitText, buyBoxSalesCap, buyBoxUnknownText, estimateBuyBox, YEAR_DAYS } from "../lib/estimates/buy-box.ts";
import {
  applyWithheldPersistence,
  historyTableOf,
  loadBuyBoxHistory,
  withheldPersistence,
  type BuyBoxHistoryClient,
  type BuyBoxHistoryReading,
} from "../lib/estimates/buy-box-withheld.ts";
import { loadWithheldPersistence } from "../lib/estimates/live-inputs.ts";
import type { EstimateListingInput } from "../lib/estimates/types.ts";

const withheld = (asin: string, over: Partial<EstimateListingInput> = {}): EstimateListingInput => ({
  asin,
  buyBoxWithheld: true,
  smartscoutHasRecord: true,
  inStockDays30: 30,
  noBuyBoxDays30: 7,
  ...over,
});
const row = (r: ReturnType<typeof estimateBuyBox>, asin: string) => r.trail.listings.find((l) => l.asin === asin);

test("the cap is the formula's own 80%, on the listing's 12-month sales, scaled to the period", () => {
  assert.equal(BUY_BOX_SALES_CAP.mid, BUY_BOX_LOST_SHARE.mid);
  assert.deepEqual([BUY_BOX_SALES_CAP.low, BUY_BOX_SALES_CAP.mid, BUY_BOX_SALES_CAP.high], [0.8, 0.8, 0.8]);
  assert.equal(buyBoxSalesCap({ smartscoutTtmRevenue: 100_000 }, YEAR_DAYS), 80_000);
  assert.ok(Math.abs(buyBoxSalesCap({ smartscoutTtmRevenue: 36_500 }, 30)! - 2_400) < 1e-9);
  assert.equal(buyBoxSalesCap({ smartscoutTtmRevenue: null }, YEAR_DAYS), null);
  assert.equal(buyBoxSalesCap({ smartscoutTtmRevenue: 0 }, YEAR_DAYS), null);
});

test("a December 30 days cannot carry a year above 80% of what the listing sold in 12 months", () => {
  // The B0F1D641NZ shape: $29,100 in the last 30 days over 23 Buy Box days, $197,700 in 12 months.
  const big = withheld("BIG", { smartscoutMonthlyRevenue: 29_100, smartscoutTtmRevenue: 197_700 });
  // Under the cap: $600 over 23 days, $100,000 in 12 months. Not touched.
  const small = withheld("SMALL", { smartscoutMonthlyRevenue: 600, smartscoutTtmRevenue: 100_000 });
  // No 12-month figure: not capped.
  const blank = withheld("BLANK", { smartscoutMonthlyRevenue: 600, smartscoutTtmRevenue: null });
  const r = estimateBuyBox([big, small, blank]);
  const perDay = 29_100 / 23;
  const uncapped = perDay * 365;
  assert.ok(uncapped * 0.8 > 360_000, "before the cap, about $369.6K");
  assert.deepEqual(row(r, "BIG")!.range, { low: 158_160, mid: 158_160, high: 158_160 }, "low, mid and high each capped at 80% x $197,700");
  assert.equal(row(r, "BIG")!.detail.capped, true);
  const s = (600 / 23) * 365;
  assert.deepEqual(row(r, "SMALL")!.range, { low: s * 0.7, mid: s * 0.8, high: s * 0.9 });
  assert.equal(row(r, "SMALL")!.detail.capped, undefined);
  assert.deepEqual(row(r, "BLANK")!.range, { low: s * 0.7, mid: s * 0.8, high: s * 0.9 });
  // The trail says how many were capped and how much the cap took off.
  assert.equal(r.trail.inputs.find((i) => i.key === "listings_capped")?.value, 1);
  assert.equal(r.trail.inputs.find((i) => i.key === "capped_off")?.value, Math.round(uncapped * 0.8 - 158_160));
  assert.ok(r.trail.benchmarks.some((b) => b.id === "buy_box_sales_cap"));
  assert.ok(r.trail.notes.some((n) => /No listing adds more than 80% of its own sales in the last 12 months/.test(n)));
  assert.match(r.trail.formula, /No listing adds more than 80% of its own sales in the last 12 months\. Then add the listings\./);
  // The listing's tooltip shows the figure before the cap, then the cap.
  assert.equal(
    buyBoxListingMath(row(r, "BIG")!),
    "Rate from the last 30 days. $29,100.00 in the last 30 days over the 23 of the last 30 days it held the Buy Box is $1,265.22 a day. Times 365 days times 80% is $369K; with 70% to 90%, $323K to $416K. Capped at 80% of its sales in the last 12 months ($197,700.00): $158K.",
  );
  // Over 30 days the cap scales to 30 / 365 of the year.
  const month = estimateBuyBox([big], {}, 30);
  assert.ok(Math.abs(month.trail.listings[0]!.range!.mid - (197_700 * 0.8 * 30) / 365) < 1);
});

test("the low is capped too when it also passes 80% of 12-month sales", () => {
  // $3,000 over 23 days = $130.43 a day; a year: $33.3K / $38.1K / $42.8K. Cap: 80% x $40,000 = $32,000.
  const r = estimateBuyBox([withheld("X", { smartscoutMonthlyRevenue: 3_000, smartscoutTtmRevenue: 40_000 })]);
  assert.deepEqual(r.range, { low: 32_000, mid: 32_000, high: 32_000 });
  // Cap $36,000 (12-month $45,000): only mid and high are capped; low keeps its own figure.
  const r2 = estimateBuyBox([withheld("Y", { smartscoutMonthlyRevenue: 3_000, smartscoutTtmRevenue: 45_000 })]);
  assert.equal(r2.range!.low, Math.round((3_000 / 23) * 365 * 0.7));
  assert.equal(r2.range!.mid, 36_000);
  assert.equal(r2.range!.high, 36_000);
});

const NOW = new Date("2026-12-10T16:30:00Z");
const START = new Date(NOW.getTime() - 7 * 86_400_000);
const at = (hoursAgo: number) => new Date(NOW.getTime() - hoursAgo * 3_600_000).toISOString();
const r = (asin: string, hoursAgo: number, state: string | null): BuyBoxHistoryReading => ({ asin, at: at(hoursAgo), state });

test("withheld in every reading of the last 24 hours and in the last reading at least 24 hours old", () => {
  assert.equal(BUY_BOX_WITHHELD_HOURS, 24);
  const readings: BuyBoxHistoryReading[] = [
    // OLD: withheld since 30 hours ago, read every few hours since. Counts.
    r("OLD", 50, "present"), r("OLD", 30, "withheld"), r("OLD", 20, "withheld"), r("OLD", 3, "withheld"),
    // NEW: withheld from 1 hour ago (the B0F1D641NZ flip). Not yet.
    r("NEW", 40, "present"), r("NEW", 10, "present"), r("NEW", 1, "withheld"),
    // FLIP: withheld 30 hours ago, present 12 hours ago, withheld again 6 hours ago. Not yet.
    r("FLIP", 30, "withheld"), r("FLIP", 12, "present"), r("FLIP", 6, "withheld"),
    // GAP: readings missing for most of the window: withheld 26 hours ago and 2 hours ago. Counts.
    r("GAP", 60, "no_active_offer"), r("GAP", 26, "withheld"), r("GAP", 2, "withheld"),
    // RECENT_ONLY: every reading withheld, but none at least 24 hours old. Not yet.
    r("RECENT_ONLY", 20, "withheld"), r("RECENT_ONLY", 5, "withheld"),
    // LONG: every reading in the week withheld, the first 100 hours ago. Counts.
    r("LONG", 100, "withheld"), r("LONG", 50, "withheld"),
    // LAG: the history still shows present after a withheld reading: not caught up yet. Not yet.
    r("LAG", 48, "withheld"), r("LAG", 1, "present"),
    // NULLS: a row with no state is not a reading.
    r("NULLS", 40, "withheld"), r("NULLS", 4, null),
    // EDGE: withheld exactly 24 hours ago. Counts.
    r("EDGE", 30, "present"), r("EDGE", 24, "withheld"),
  ];
  const asins = ["OLD", "NEW", "FLIP", "GAP", "RECENT_ONLY", "LONG", "LAG", "NULLS", "EDGE", "QUIET"];
  const out = withheldPersistence(asins, readings, NOW, START);
  const persisted = Object.fromEntries(asins.map((a) => [a, out.get(a)!.persisted]));
  assert.deepEqual(persisted, {
    OLD: true,
    NEW: false,
    FLIP: false,
    GAP: true,
    RECENT_ONLY: false,
    LONG: true,
    LAG: false,
    NULLS: true,
    EDGE: true,
    // QUIET: no change in the whole week while withheld now: it has stood withheld all week.
    QUIET: true,
  });
  assert.equal(out.get("NEW")!.since, at(1));
  assert.equal(out.get("OLD")!.since, at(30));
  assert.equal(out.get("FLIP")!.since, at(6));
  assert.equal(out.get("QUIET")!.since, null);
});

test("line 2 lists a listing withheld under 24 hours but leaves it out of the dollars; the count is not changed", () => {
  const counted = withheld("A", { smartscoutMonthlyRevenue: 600, smartscoutTtmRevenue: 100_000, buyBoxWithheld24h: true });
  const fresh = withheld("B", { smartscoutMonthlyRevenue: 29_100, smartscoutTtmRevenue: 197_700, buyBoxWithheld24h: false, buyBoxWithheldSince: at(1) });
  const unread = withheld("C", { smartscoutMonthlyRevenue: 900, smartscoutTtmRevenue: 50_000, buyBoxWithheld24h: null });
  const unchecked = withheld("D", { smartscoutMonthlyRevenue: 600, smartscoutTtmRevenue: 100_000 });
  const line = estimateBuyBox([counted, fresh, unread, unchecked]);
  // Every withheld listing stays in the trail, so the N of M keeps the Suppressed Listings count as M.
  assert.equal(line.trail.coverage.total, 4);
  assert.equal(line.trail.listings.length, 4);
  assert.equal(row(line, "B")!.range, null);
  assert.equal(row(line, "B")!.detail.notAvailableReason, "withheld_under_24h");
  assert.equal(
    row(line, "B")!.detail.notAvailable,
    "Counted once withheld for 24 hours. Amazon has withheld its Buy Box for less than 24 hours, so it is not in the figure yet.",
  );
  assert.equal(row(line, "C")!.detail.notAvailableReason, "history_unread");
  const s = (600 / 23) * 365;
  assert.equal(line.range!.mid, Math.round(2 * s * 0.8), "A and D only");
  assert.equal(line.trail.inputs.find((i) => i.key === "listings_withheld_under_24h")?.value, 1);
  assert.equal(line.trail.inputs.find((i) => i.key === "listings_history_unread")?.value, 1);
  assert.match(line.trail.formula, /Counted once withheld for 24 hours\.$/);
  assert.ok(line.trail.notes.some((n) => n.startsWith(BUY_BOX_24H_RULE)));
  assert.match(line.trail.means, /every listing Amazon has withheld it from for 24 hours/);
  assert.equal(
    buyBoxRateSplitText(line),
    "2 priced on their last 30 days, 0 on their last 12 months, 0 estimated from Amazon sales rank, 1 withheld for less than 24 hours and not counted yet, 1 left out because the Buy Box history could not be read, 0 Not available*. Counted once withheld for 24 hours.",
  );
  // Only fresh listings: Not available*, with the reason in the tooltip, never $0.
  const none = estimateBuyBox([fresh]);
  assert.equal(none.status, "not_available");
  assert.match(buyBoxUnknownText(none), /1 has been withheld for less than 24 hours \(counted once withheld for 24 hours\)/);
});

test("the loader marks each withheld listing from the history, and marks them unknown when the read fails", async () => {
  assert.deepEqual(historyTableOf("command.fmic_retail_buybox_map_history"), { schema: "command", table: "fmic_retail_buybox_map_history" });
  assert.equal(historyTableOf("no_schema"), null);
  const calls: string[] = [];
  const rows = [
    { entity_key: "A", updated_at: at(30), state: "withheld" },
    { entity_key: "B", updated_at: at(30), state: "present" },
    { entity_key: "B", updated_at: at(2), state: "withheld" },
  ];
  const client = (fail: boolean): BuyBoxHistoryClient => ({
    schema: (name) => ({
      from: (table) => ({
        select: (columns) => ({
          in: (column, values) => ({
            gte: (gcol, value) => ({
              order: () => ({
                range: async () => {
                  calls.push(`${name}.${table} ${columns} ${column}=${values.join(",")} ${gcol}>=${value.slice(0, 10)}`);
                  return fail ? { data: null, error: { message: "permission denied" } } : { data: rows, error: null };
                },
              }),
            }),
          }),
        }),
      }),
    }),
  });
  const readings = await loadBuyBoxHistory(client(false), "command.fmic_retail_buybox_map_history", ["A", "B"], START);
  assert.equal(readings.length, 3);
  assert.equal(calls[0], `command.fmic_retail_buybox_map_history entity_key,updated_at,state:row_data->>featured_offer_state entity_key=A,B updated_at>=${START.toISOString().slice(0, 10)}`);
  const listings = [withheld("A"), withheld("B"), { asin: "Z", buyBoxWithheld: false } as EstimateListingInput];
  const map = await loadWithheldPersistence(client(false) as never, "command.fmic_retail_buybox_map_history", listings, NOW);
  applyWithheldPersistence(listings, map);
  assert.deepEqual(listings.map((l) => l.buyBoxWithheld24h), [true, false, undefined]);
  assert.equal(listings[1]!.buyBoxWithheldSince, at(2));
  // A failed read: every withheld listing is unknown (null), and line 2 says so.
  const failed = await loadWithheldPersistence(client(true) as never, "command.fmic_retail_buybox_map_history", listings, NOW);
  assert.equal(failed, null);
  applyWithheldPersistence(listings, failed);
  assert.deepEqual(listings.map((l) => l.buyBoxWithheld24h), [null, null, undefined]);
  // No history table in settings: unknown too.
  assert.equal(await loadWithheldPersistence(client(false) as never, null, listings, NOW), null);
});
