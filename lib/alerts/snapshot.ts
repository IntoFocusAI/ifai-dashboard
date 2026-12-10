/**
 * The daily save (docs/change-alerts-spec.md 1 and 4.1): every watched figure and every per-listing
 * dollar line, exactly as the dashboard computes them (decision 242, one source of truth).
 *
 *   Dollar lines   lib/estimates: loadClientEstimates' result (lines 1 to 7, bullets, Phase 1) and
 *                  estimateMonthlyPotential, each listing's row from the line's own trail
 *   if_withheld    line 2's own function (estimateBuyBox) run on every listing as if withheld for
 *                  24 hours, so the hourly check can price a new flip without app code
 *   Out of stock   lib/story/cards.ts stockCard and stockTrend: the Catalog Health focal card and its line
 *   Withheld share the Featured Offer counts the Suppressed Listings hero reads
 *
 * Pure: the job (scripts/save-daily-figures.ts) does the reads. No client names (X-35).
 */

import { estimateBuyBox } from "@/lib/estimates/buy-box";
import type { ClientEstimates } from "@/lib/estimates/live-inputs";
import { estimateMonthlyPotential } from "@/lib/estimates/monthly";
import type { EstimateLineId, EstimateResult } from "@/lib/estimates/types";
import { formatMoneyShort } from "@/lib/fender-canvas/format";
import { stockCard, stockTrend, type StockCardRow, type StockStretch } from "@/lib/story/cards";
import { nOfM } from "@/lib/story/evidence";
import { addDays, STOCK_FIGURE, WITHHELD_SHARE_FIGURE, type ListingReading, type StockPoint } from "./rules";
import type { DailyFigure, DailyListingLine, FigureKey, ListingState } from "./types";

/** Days of the stock line saved each day (the card's own trend length). */
export const STOCK_SERIES_DAYS = 90;

type Ctx = { clientKey: string; day: string; commitSha: string | null; dataAsOf: string | null };

const RATE_SOURCE: Record<string, string> = { last_30_days: "smartscout_30", last_12_months: "smartscout_365", amazon_estimate: "estimated" };

export function readingState(state: string | null | undefined): ListingState {
  return state === "withheld" || state === "present" || state === "no_active_offer" ? state : "not_checked";
}

function lineFigure(ctx: Ctx, line: EstimateResult): DailyFigure {
  const r = line.status === "estimated" ? line.range : null;
  const c = line.trail.coverage;
  return {
    clientKey: ctx.clientKey,
    day: ctx.day,
    figureKey: `line:${line.lineId}` as FigureKey,
    value: r?.mid ?? null,
    display: r ? `${formatMoneyShort(r.mid)}${line.asterisk ? "*" : ""}` : "Not available*",
    n: c.measured + c.estimated,
    m: c.total,
    low: r?.low ?? null,
    mid: r?.mid ?? null,
    high: r?.high ?? null,
    partial: line.asterisk,
    dataAsOf: ctx.dataAsOf,
    commitSha: ctx.commitSha,
    inputs: { period: "year", status: line.status, countsInTotal: line.countsInTotal, coverage: { total: c.total, measured: c.measured, estimated: c.estimated, notAvailable: c.notAvailable } },
  };
}

/** Each listing's line 2 value if Amazon had withheld its Buy Box for 24 hours today: the same function, every listing forced in. */
export function ifWithheldByAsin(est: Pick<ClientEstimates, "inputs" | "ctx">): Map<string, { mid: number | null; rateSource: string }> {
  const forced = estimateBuyBox(
    est.inputs.map((l) => ({ ...l, buyBoxWithheld: true, buyBoxWithheld24h: true })),
    est.ctx,
  );
  return new Map(
    forced.trail.listings.map((row) => [row.asin, { mid: row.range?.mid ?? null, rateSource: RATE_SOURCE[String(row.detail.rateWindow ?? "")] ?? "none" }]),
  );
}

/** The dollar lines and their listing rows. Every monitored listing gets a buy_box row, so a new listing is recognised the next day. */
export function estimateSave(ctx: Ctx, est: ClientEstimates, readings: readonly ListingReading[]): { figures: DailyFigure[]; lines: DailyListingLine[] } {
  const figures: DailyFigure[] = [];
  for (const line of [...est.lines, est.phase1, estimateMonthlyPotential(est.phase1)]) figures.push(lineFigure(ctx, line));

  const lines: DailyListingLine[] = [];
  const base = { clientKey: ctx.clientKey, day: ctx.day };
  const reading = new Map(readings.map((r) => [r.asin, r]));
  const ifWithheld = ifWithheldByAsin(est);
  const buyBoxRows = new Map(est.buyBox.trail.listings.map((row) => [row.asin, row]));
  for (const l of est.inputs) {
    const row = buyBoxRows.get(l.asin);
    const w = ifWithheld.get(l.asin);
    lines.push({
      ...base,
      asin: l.asin,
      lineId: "buy_box",
      title: l.title ?? null,
      state: readingState(reading.get(l.asin)?.state ?? (l.buyBoxWithheld ? "withheld" : null)),
      stateSince: l.buyBoxWithheldSince ?? null,
      counted: Boolean(row?.range),
      low: row?.range?.low ?? null,
      mid: row?.range?.mid ?? null,
      high: row?.range?.high ?? null,
      ifWithheldMid: w?.mid ?? null,
      rateSource: w?.rateSource ?? "none",
    });
  }
  for (const line of est.lines) {
    if (line.lineId === "buy_box") continue;
    for (const row of line.trail.listings) {
      lines.push({
        ...base,
        asin: row.asin,
        lineId: line.lineId as EstimateLineId,
        title: row.title,
        state: line.lineId === "out_of_stock" ? "out_of_stock" : "flagged",
        stateSince: null,
        counted: row.range != null,
        low: row.range?.low ?? null,
        mid: row.range?.mid ?? null,
        high: row.range?.high ?? null,
        ifWithheldMid: null,
        rateSource: row.salesBasis === "measured" ? "smartscout" : row.salesBasis === "estimated" ? "estimated" : "none",
      });
    }
  }
  return { figures, lines };
}

/** The stock card's daily line as points, oldest first (stockTrend's own counts). */
export function stockSeries(stretches: readonly StockStretch[], population: number, end: string, days = STOCK_SERIES_DAYS): StockPoint[] {
  const t = stockTrend(stretches, population, end, days);
  const start = addDays(end, -(days - 1));
  return t.counts.map((count, i) => ({ day: addDays(start, i), count, population, share: population > 0 ? (count * 100) / population : 0 }));
}

/** Catalog Health's focal figure, as the card shows it, with its line in the inputs. */
export function stockFigure(ctx: Ctx, rows: readonly StockCardRow[], population: number | null, series: readonly StockPoint[] | null): DailyFigure | null {
  const card = stockCard({ rows: [...rows], population });
  if (card.share == null || !population) return null;
  const n = rows.filter((row) => row.offline_now === true).length;
  return {
    clientKey: ctx.clientKey,
    day: ctx.day,
    figureKey: STOCK_FIGURE,
    value: card.share,
    display: card.big,
    n,
    m: population,
    low: null,
    mid: null,
    high: null,
    partial: false,
    dataAsOf: ctx.dataAsOf,
    commitSha: ctx.commitSha,
    inputs: { count: card.count, series: series ? series.map((p) => [p.day, p.count]) : null },
  };
}

/** The Buy Box Withheld hero: withheld of the monitored population (Featured Offer counts). Saved for the "New" tag; it never alerts (no count rule). */
export function withheldShareFigure(ctx: Ctx, counts: { withheld: number; population: number } | null): DailyFigure | null {
  if (!counts || counts.population <= 0) return null;
  return {
    clientKey: ctx.clientKey,
    day: ctx.day,
    figureKey: WITHHELD_SHARE_FIGURE,
    value: (counts.withheld * 100) / counts.population,
    display: nOfM(counts.withheld, counts.population),
    n: counts.withheld,
    m: counts.population,
    low: null,
    mid: null,
    high: null,
    partial: false,
    dataAsOf: ctx.dataAsOf,
    commitSha: ctx.commitSha,
    inputs: {},
  };
}
