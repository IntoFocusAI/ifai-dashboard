// node --experimental-strip-types --import ./scripts/register-alias.mjs --import ./scripts/register-ts-extensions.mjs --test scripts/stock-loss.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  awaitingInputsReason,
  expectedOosDays,
  lostSales,
  salesRate,
  withEstimateRates,
  lostSalesPopulationPie,
  sumLostSales,
  type StockLossRow,
} from "../lib/fender-canvas/stock-loss.ts";

function row(patch: Partial<StockLossRow> & Pick<StockLossRow, "asin">): StockLossRow {
  return {
    title: patch.asin,
    featured_offer_state: null,
    offline_now: false,
    current_oos_days: 0,
    smartscout_snapshot_date: "2026-10-01",
    smartscout_monthly_revenue: 1000,
    smartscout_ttm_revenue: 12000,
    history_through: "2026-10-28",
    in_stock_days_30: 20,
    oos_days_30: 2,
    oos_days_90: 10,
    observed_days_365: 365,
    in_stock_days_365: 300,
    oos_days_365: 50,
    no_buy_box_days_365: 5,
    revenue_source: "smartscout",
    baseline_method: "smartscout_ttm",
    in_stock_days_used: 300,
    baseline_daily_revenue: 40,
    est_lost_revenue_oos_30: 80,
    est_lost_revenue_oos_90: 400,
    est_lost_revenue_oos_365: 2000,
    awaiting_inputs_reason: null,
    ...patch,
  };
}

const awaiting = (asin: string, reason: StockLossRow["awaiting_inputs_reason"] = "no_sales_source") =>
  row({
    asin,
    revenue_source: null,
    baseline_method: null,
    baseline_daily_revenue: null,
    est_lost_revenue_oos_30: null,
    est_lost_revenue_oos_90: null,
    est_lost_revenue_oos_365: null,
    awaiting_inputs_reason: reason,
  });

test("lostSales: 12 months as measured, next 30 and 90 days expected (Option A), null while awaiting inputs", () => {
  const r = row({ asin: "A" });
  // In stock today: the period x 50 out-of-stock days of 365 observed x $40 a day.
  assert.ok(Math.abs(lostSales(r, 30)! - (30 * 50 * 40) / 365) < 1e-9);
  assert.ok(Math.abs(lostSales(r, 90)! - (90 * 50 * 40) / 365) < 1e-9);
  assert.equal(lostSales(r, 365), 2000);
  assert.equal(lostSales(r), 2000);
  assert.equal(lostSales(awaiting("B"), 365), null);
  assert.equal(lostSales(awaiting("B"), 30), null);
});

test("Option A: no $0 for a listing in stock in the last 90 days that ran out earlier in the year", () => {
  // B0F8J9ZH6F-like: 54 of 365 days out, none in the last 90, $493.88 a day.
  const r = row({ asin: "A", oos_days_30: 0, oos_days_90: 0, oos_days_365: 54, baseline_daily_revenue: 493.88, est_lost_revenue_oos_30: 0, est_lost_revenue_oos_90: 0 });
  assert.equal(Math.round(lostSales(r, 30)!), 2192);
  assert.equal(Math.round(lostSales(r, 90)!), 6576);
  assert.equal(expectedOosDays(r, 30), (30 * 54) / 365);
});

test("Option A: a listing out of stock today is priced for the whole period", () => {
  const r = row({ asin: "A", offline_now: true, oos_days_365: 239, baseline_daily_revenue: 207.36 });
  assert.equal(expectedOosDays(r, 30), 30);
  assert.equal(Math.round(lostSales(r, 30)!), 6221);
  assert.equal(Math.round(lostSales(r, 90)!), 18662);
});

test("withEstimateRates prices the rows the yearly line prices, on its sales per in-stock day", () => {
  const rows = [
    row({ asin: "A" }),
    // No SmartScout figure: the yearly line's rank-curve estimate prices it.
    awaiting("B"),
    // SmartScout tracks it and reports no sales: $0, counted (decision 113).
    awaiting("C", "smartscout_reports_no_sales"),
    // Nothing to estimate from: still awaiting inputs.
    awaiting("D"),
  ];
  const curve = { category: "Cat", calibratedOn: "2026-11-30", basis: "test", listings: 10, maxCalibratedRank: 10000, bands: [{ maxRank: Number.POSITIVE_INFINITY, low: 3, mid: 6, high: 9, listings: 10 }] };
  const priced = withEstimateRates(rows, {
    inputs: [
      { asin: "A", smartscoutHasRecord: true, smartscoutTtmRevenue: 12000, baselineDailyRevenue: 40, inStockDays365: 300, observedDays365: 365, oosDays365: 50 },
      { asin: "B", price: 100, salesRank: 500, rankCategory: "Cat", inStockDays365: 300, observedDays365: 365, oosDays365: 50 },
      { asin: "C", smartscoutHasRecord: true, inStockDays365: 300, observedDays365: 365, oosDays365: 50 },
      { asin: "D" },
    ],
    ctx: { rankCurves: { Cat: curve as never } },
  });
  assert.deepEqual(priced[0]!.rate, { source: "smartscout", perInStockDay: 40, reportedNoSales: false });
  assert.equal(lostSales(priced[0]!, 365), 2000);
  assert.equal(priced[1]!.rate?.source, "sales_rank_curve");
  assert.equal(priced[1]!.rate?.perInStockDay, 20);
  assert.equal(lostSales(priced[1]!, 365), 1000);
  assert.equal(salesRate(priced[2]!)?.reportedNoSales, true);
  assert.equal(lostSales(priced[2]!, 30), 0);
  assert.equal(lostSales(priced[3]!, 365), null);
  const sum = sumLostSales(priced, 365);
  assert.deepEqual(sum.bySource, [
    { source: "smartscout", total: 2000, count: 2 },
    { source: "sales_rank_curve", total: 1000, count: 1 },
  ]);
  assert.equal(sum.awaitingCount, 1);
});

test("sumLostSales keeps sources apart and leaves awaiting inputs out of every total", () => {
  const rows = [
    row({ asin: "A", est_lost_revenue_oos_365: 100 }),
    row({ asin: "B", est_lost_revenue_oos_365: 250 }),
    row({ asin: "C", revenue_source: "brand_reported", est_lost_revenue_oos_365: 900 }),
    awaiting("D"),
  ];
  const sum = sumLostSales(rows, 365);
  assert.deepEqual(sum.bySource, [
    { source: "brand_reported", total: 900, count: 1 },
    { source: "smartscout", total: 350, count: 2 },
  ]);
  assert.equal(sum.estimatedCount, 3);
  assert.equal(sum.awaitingCount, 1);
  assert.equal(sum.affectedCount, 4);
});

test("sumLostSales never treats awaiting inputs as zero; empty set has no source total", () => {
  assert.deepEqual(sumLostSales([], 90), {
    window: 90,
    bySource: [],
    estimatedCount: 0,
    awaitingCount: 0,
    affectedCount: 0,
  });
  const sum = sumLostSales([awaiting("X", "smartscout_reports_no_sales")], 30);
  assert.deepEqual(sum.bySource, []);
  assert.equal(sum.awaitingCount, 1);
});

test("awaitingInputsReason names why, never a zero", () => {
  assert.match(awaitingInputsReason(awaiting("A", "no_sales_source")), /No sales source/);
  assert.match(awaitingInputsReason(awaiting("B", "smartscout_reports_no_sales")), /reports no sales/);
  assert.match(awaitingInputsReason(awaiting("C", "too_few_in_stock_days")), /Too few in-stock days/);
});

test("lostSalesPopulationPie mirrors estimated vs awaiting inputs", () => {
  const pie = lostSalesPopulationPie(sumLostSales([row({ asin: "A" }), awaiting("B")]));
  assert.ok(pie);
  assert.equal(pie!.total, 2);
  assert.deepEqual(
    pie!.slices.map((s) => [s.key, s.label, s.count]),
    [
      ["matched", "Estimated", 1],
      ["contradicted", "Awaiting inputs", 1],
    ],
  );
  assert.equal(lostSalesPopulationPie(sumLostSales([])), null);
});
