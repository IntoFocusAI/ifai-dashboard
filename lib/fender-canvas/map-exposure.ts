/**
 * MAP exposure (FDD R-09): what a price below MAP is worth in discounted retail value.
 *
 * Discounted retail value = price gap below MAP x estimated monthly units, per listing.
 * It is an analyst estimate of the discount given at retail. It is never lost revenue, and it
 * is never added to a Buy Box or out-of-stock figure.
 *
 * Units come from two named sources, in this order, and their totals are never added:
 *   1. SmartScout's estimated monthly units for the listing on Amazon.com (`smartscout_monthly_units`
 *      on `canvas_listing_sales_loss_v2`, by ASIN). SmartScout always wins when it has units.
 *   2. Where SmartScout has none (no record, no estimate, or zero), a Keepa estimate: the listing's
 *      Amazon sales-rank drops in the last 30 days (`sales_rank_drops_30`, same view), turned into
 *      units by KEEPA_DROPS_CURVE (what SmartScout-tracked listings with as many drops sell). Keepa
 *      is a sales source here from Brian Magazu, 8 Dec 2026; the formula awaits his approval.
 * A listing with no SmartScout units and zero drops reads "No sales seen in 30 days". Both sources
 * are Amazon units, so the gap they multiply is the Amazon gap. A listing priced below MAP only at
 * another retailer, or with no Keepa read either, is awaiting inputs. None is ever $0.
 *
 * Approved exceptions (R-12) are left out by the caller before the rows arrive here.
 * Violation duration is not built: MAP price history is not stored.
 */

import type { PartialFigure } from "./canvas-reads";
import { formatInt, formatMoneyShort, formatMoneySpan, formatUsd } from "./format";
import { KEEPA_DROPS_CURVE } from "../estimates/benchmarks";
import { dropsBandLabel, dropsCurveBand, type DropsCurve, type DropsCurveBand } from "../estimates/drops-curve";
import type { EstimateRange } from "../estimates/types";
import type { MapSourceRow } from "./map-channels";
import { mapAsinKey } from "./portfolio-retail";
import { RECHECK_DAYS, rowsStale } from "./row-stale";
import { getCanvasSupabase } from "../supabase/canvas-client";

/**
 * The yearly line the MAP Leakage tab shows (E4, decision 112): line 3, retail value below MAP per
 * year. It sits beside Phase 1 and is never added to it.
 */
export const MAP_ESTIMATE_LINE = "map_leakage" as const;

/** The first units source. The Keepa estimate gets its own total; totals are never added. */
export const MAP_UNITS_SOURCE = "SmartScout";
/** The second units source: Keepa sales-rank drops, only where SmartScout has no units. */
export const MAP_KEEPA_SOURCE = "Keepa";
export const MAP_KEEPA_ESTIMATE_LABEL = "Keepa estimate";
export const NO_SALES_LABEL = "No sales seen in 30 days";

export const MAP_EXPOSURE_LABEL = "Discounted retail value";
export const MAP_UNITS_LABEL = "Est. monthly units";
export const ANALYST_ESTIMATE_LABEL = "analyst estimate";
export const AWAITING_INPUTS_LABEL = "Awaiting inputs";

const UNITS_VIEW = "canvas_listing_sales_loss_v2";
const UNITS_COLUMNS = "asin,smartscout_monthly_units,smartscout_snapshot_date,sales_rank_drops_30,keepa_checked_at";
const ASIN_CHUNK = 150;

export type MapUnitsRow = {
  asin: string;
  smartscout_monthly_units: number | string | null;
  smartscout_snapshot_date: string | null;
  /** Keepa: times the Amazon sales rank dropped (a sale) in the last 30 days. */
  sales_rank_drops_30?: number | string | null;
  /** Keepa: when the listing's Keepa stats were last read. */
  keepa_checked_at?: string | null;
};

export type MapUnitsLookup = ReadonlyMap<string, MapUnitsRow>;

export type MapAwaitingReason =
  /** SmartScout has no record of this listing. */
  | "no_units_source"
  /** SmartScout has the listing and gives no unit estimate for it. */
  | "no_units_estimate"
  /** SmartScout estimates zero units for the month. */
  | "no_units_sold"
  /** Below MAP at another retailer only. The unit estimate is for Amazon. */
  | "other_retailer_only";

export const MAP_AWAITING_REASONS: readonly MapAwaitingReason[] = [
  "no_units_source",
  "no_units_estimate",
  "no_units_sold",
  "other_retailer_only",
];

export type MapExposure =
  | {
      status: "estimated";
      source: "smartscout";
      /** Dollars below MAP on Amazon, as a positive number. */
      gap: number;
      units: number;
      value: number;
      snapshotDate: string | null;
    }
  | {
      status: "estimated";
      source: "keepa";
      gap: number;
      /** The band's mid: SmartScout units of tracked listings with as many drops. */
      units: number;
      /** gap x units (mid). */
      value: number;
      /** gap x the band's low and high. */
      valueLow: number;
      valueHigh: number;
      drops: number;
      band: DropsCurveBand;
      /** Why SmartScout gives no units: no record, no estimate, or zero. */
      smartscout: MapAwaitingReason;
      keepaReadAt: string | null;
      snapshotDate: string | null;
    }
  | {
      /** No SmartScout units and no Keepa sales-rank drop in 30 days. No dollar figure. */
      status: "no_sales";
      smartscout: MapAwaitingReason;
      units: null;
      keepaReadAt: string | null;
      snapshotDate: string | null;
    }
  | {
      status: "awaiting";
      reason: MapAwaitingReason;
      /** The SmartScout unit estimate when one is stored, so the column can still show it. */
      units: number | null;
      snapshotDate: string | null;
    };

function finite(value: unknown): number | null {
  if (value == null) return null;
  if (typeof value === "string" && value.trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Dollars below MAP on Amazon, positive. Stored Amazon leakage wins; otherwise MAP minus the
 * stored Amazon price. Null when Amazon is at or above MAP or has no stored comparison.
 */
export function amazonGapBelowMap(row: MapSourceRow): number | null {
  const stored = finite(row.amz_leakage);
  if (stored != null) return stored < 0 ? roundMoney(-stored) : null;
  const price = finite(row.offer_price);
  const map = finite(row.map_price);
  if (price == null || map == null || price <= 0 || map <= 0) return null;
  return price < map ? roundMoney(map - price) : null;
}

export function mapUnitsLookup(rows: readonly MapUnitsRow[]): MapUnitsLookup {
  const lookup = new Map<string, MapUnitsRow>();
  for (const row of rows) {
    const key = mapAsinKey(row.asin);
    if (key) lookup.set(key, row);
  }
  return lookup;
}

/** Why SmartScout gives no units for a stored row, or null when it gives a positive estimate. */
function smartscoutGap(stored: MapUnitsRow | undefined, units: number | null): MapAwaitingReason | null {
  if (!stored || (units == null && !stored.smartscout_snapshot_date)) return "no_units_source";
  if (units == null || units < 0) return "no_units_estimate";
  if (units === 0) return "no_units_sold";
  return null;
}

/**
 * One listing's exposure. Never returns a value of zero dollars. SmartScout units win; the Keepa
 * estimate applies only where SmartScout has none. `curve` is for tests.
 */
export function mapExposure(row: MapSourceRow, lookup: MapUnitsLookup, curve: DropsCurve = KEEPA_DROPS_CURVE): MapExposure {
  const key = mapAsinKey(row.asin);
  const stored = key ? lookup.get(key) : undefined;
  const units = finite(stored?.smartscout_monthly_units);
  const snapshotDate = stored?.smartscout_snapshot_date ?? null;
  const awaiting = (reason: MapAwaitingReason): MapExposure => ({
    status: "awaiting",
    reason,
    units: units != null && units >= 0 ? units : null,
    snapshotDate,
  });
  const missing = smartscoutGap(stored, units);
  const gap = amazonGapBelowMap(row);
  if (gap == null || gap <= 0) return awaiting("other_retailer_only");
  if (missing == null && units != null) {
    const value = roundMoney(gap * units);
    if (value > 0) return { status: "estimated", source: "smartscout", gap, units, value, snapshotDate };
    return awaiting("no_units_sold");
  }
  const reason = missing ?? "no_units_sold";
  const drops = finite(stored?.sales_rank_drops_30);
  const keepaReadAt = stored?.keepa_checked_at ?? null;
  if (drops == null || drops < 0) return awaiting(reason);
  if (drops === 0) return { status: "no_sales", smartscout: reason, units: null, keepaReadAt, snapshotDate };
  const band = dropsCurveBand(curve, Math.round(drops));
  if (!band || !(band.mid > 0)) return awaiting(reason);
  return {
    status: "estimated",
    source: "keepa",
    gap,
    units: band.mid,
    value: roundMoney(gap * band.mid),
    valueLow: roundMoney(gap * band.low),
    valueHigh: roundMoney(gap * band.high),
    drops: Math.round(drops),
    band,
    smartscout: reason,
    keepaReadAt,
    snapshotDate,
  };
}

/** Units as the table shows them: whole SmartScout units, one decimal for a Keepa estimate under 10. */
export function formatMapUnits(units: number): string {
  if (Number.isInteger(units) || units >= 10) return formatInt(Math.round(units));
  return units.toFixed(1);
}

const REASON_SENTENCE: Record<MapAwaitingReason, string> = {
  no_units_source: `${MAP_UNITS_SOURCE} has no record of this listing, so there is no unit estimate to multiply.`,
  no_units_estimate: `${MAP_UNITS_SOURCE} gives no monthly unit estimate for this listing.`,
  no_units_sold: `${MAP_UNITS_SOURCE} estimates no units sold on Amazon in the month.`,
  other_retailer_only: `The price below MAP is at another retailer. The ${MAP_UNITS_SOURCE} unit estimate is for Amazon, and no unit estimate is stored for that retailer.`,
};

const REASON_COUNT_PHRASE: Record<MapAwaitingReason, (n: number) => string> = {
  no_units_source: (n) => `${formatInt(n)} with no ${MAP_UNITS_SOURCE} record`,
  no_units_estimate: (n) => `${formatInt(n)} with no ${MAP_UNITS_SOURCE} unit estimate`,
  no_units_sold: (n) => `${formatInt(n)} where ${MAP_UNITS_SOURCE} estimates no units sold in the month`,
  other_retailer_only: (n) =>
    `${formatInt(n)} priced below MAP only at another retailer, where no unit estimate is stored`,
};

export function awaitingReasonSentence(reason: MapAwaitingReason): string {
  return REASON_SENTENCE[reason];
}

const dayFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

/** "Nov 9, 2026" for a stored `YYYY-MM-DD` day, or null. */
export function formatSnapshotDay(day: string | null | undefined): string | null {
  if (!day) return null;
  const at = new Date(`${day.slice(0, 10)}T00:00:00Z`);
  return Number.isFinite(at.getTime()) ? dayFormat.format(at) : null;
}

function unitsWord(units: number): string {
  return units === 1 ? "unit" : "units";
}

function dropsWord(drops: number): string {
  return drops === 1 ? "sales-rank drop" : "sales-rank drops";
}

const KEEPA_SMARTSCOUT_SENTENCE: Record<MapAwaitingReason, string> = {
  no_units_source: `${MAP_UNITS_SOURCE} has no record of this listing.`,
  no_units_estimate: `${MAP_UNITS_SOURCE} gives no monthly unit estimate for this listing.`,
  no_units_sold: `${MAP_UNITS_SOURCE} estimates 0 units for this listing.`,
  other_retailer_only: "",
};

/** How a Keepa drop count becomes units, in one sentence. */
export function keepaBandSentence(band: DropsCurveBand, drops: number, curve: DropsCurve = KEEPA_DROPS_CURVE): string {
  const label = dropsBandLabel(band);
  const calibrated = formatSnapshotDay(curve.calibratedOn);
  return (
    `Listings ${MAP_UNITS_SOURCE} tracks with ${label} ${dropsWord(band.maxDrops === 1 ? 1 : 2)} in 30 days sell ${formatMapUnits(band.mid)} units a month on average ` +
    `(range ${formatMapUnits(band.low)} to ${formatMapUnits(band.high)}, ${formatInt(band.listings)} listings, read ${calibrated ?? curve.calibratedOn}), ` +
    `so this listing's ${formatInt(drops)} ${dropsWord(drops)} count as ${formatMapUnits(band.mid)} units.`
  );
}

/** The row tooltip: the inputs and the multiplication, or why there is no figure. */
export function mapExposureTip(exposure: MapExposure): string {
  const read = formatSnapshotDay(exposure.snapshotDate);
  const readSentence = read ? ` ${MAP_UNITS_SOURCE} read ${read}.` : "";
  if (exposure.status === "awaiting") {
    return `${AWAITING_INPUTS_LABEL}. ${REASON_SENTENCE[exposure.reason]}${readSentence}`;
  }
  if (exposure.status === "no_sales") {
    const keepaRead = formatSnapshotDay(exposure.keepaReadAt);
    return (
      `${NO_SALES_LABEL}. ${KEEPA_SMARTSCOUT_SENTENCE[exposure.smartscout]} ${MAP_KEEPA_SOURCE} saw no Amazon sales-rank drop in the last 30 days, the sign of a sale, so no dollar figure is shown.` +
      (keepaRead ? ` ${MAP_KEEPA_SOURCE} read ${keepaRead}.` : "")
    );
  }
  if (exposure.source === "keepa") {
    const keepaRead = formatSnapshotDay(exposure.keepaReadAt);
    return (
      `${formatUsd(exposure.gap)} below MAP on Amazon × ${formatMapUnits(exposure.units)} estimated monthly units (${MAP_KEEPA_SOURCE}) = ${formatUsd(exposure.value)} a month, ` +
      `range ${formatUsd(exposure.valueLow)} to ${formatUsd(exposure.valueHigh)}. ` +
      `${KEEPA_SMARTSCOUT_SENTENCE[exposure.smartscout]} ${MAP_KEEPA_SOURCE} saw ${formatInt(exposure.drops)} Amazon ${dropsWord(exposure.drops)} in the last 30 days; a drop is the sign of a sale. ` +
      `${keepaBandSentence(exposure.band, exposure.drops)} ` +
      `Analyst estimate of the discount at retail if the gap and the sales rate hold for a month.` +
      (keepaRead ? ` ${MAP_KEEPA_SOURCE} read ${keepaRead}.` : "")
    );
  }
  return (
    `${formatUsd(exposure.gap)} below MAP on Amazon × ${formatInt(exposure.units)} estimated monthly ${unitsWord(exposure.units)} ` +
    `(${MAP_UNITS_SOURCE}) = ${formatUsd(exposure.value)} a month. Analyst estimate of the discount at retail if the gap and the sales rate hold for a month.${readSentence}`
  );
}

export type MapExposureSummary = {
  /** Listings below MAP, after approved exceptions are left out. */
  violations: number;
  /** Listings estimated on SmartScout units. */
  estimated: number;
  /** Listings estimated on Keepa drops, where SmartScout has no units. */
  keepaEstimated: number;
  /** Listings with no SmartScout units and no Keepa drop in 30 days. */
  noSales: number;
  /** The rest: no figure and a reason. */
  awaiting: number;
  awaitingByReason: Record<MapAwaitingReason, number>;
  /** Sum over estimated listings. Null when none is estimated: never $0. */
  totalValue: number | null;
  /** Estimated monthly units on the estimated listings. Null when none is estimated. */
  totalUnits: number | null;
  /** Newest SmartScout read among the listings with a unit estimate. */
  latestSnapshot: string | null;
  source: typeof MAP_UNITS_SOURCE;
  /** X-25: estimated listings whose SmartScout snapshot is older than twice its 7-day recheck. Null when current. */
  stale: PartialFigure | null;
  /** The Keepa total, kept apart from the SmartScout total. Null when no listing has a Keepa estimate. */
  keepaValue: EstimateRange | null;
  /** Keepa-estimated monthly units (band mids). Null when none. */
  keepaUnits: number | null;
  /** Newest Keepa read among the Keepa-estimated listings. */
  latestKeepaRead: string | null;
  /** X-25: Keepa-estimated listings whose Keepa read is older than twice its 1-day recheck. */
  keepaStale: PartialFigure | null;
};

/** Totals over the listings below MAP. Rows are the counted rows: approved exceptions already out. */
export function mapExposureSummary(
  rows: readonly MapSourceRow[],
  lookup: MapUnitsLookup,
  now: number = Date.now(),
): MapExposureSummary {
  const awaitingByReason: Record<MapAwaitingReason, number> = {
    no_units_source: 0,
    no_units_estimate: 0,
    no_units_sold: 0,
    other_retailer_only: 0,
  };
  let estimated = 0;
  let value = 0;
  let units = 0;
  let latestSnapshot: string | null = null;
  const snapshots: (string | null)[] = [];
  let keepaEstimated = 0;
  let noSales = 0;
  const keepa = { low: 0, mid: 0, high: 0, units: 0 };
  let latestKeepaRead: string | null = null;
  const keepaReads: (string | null)[] = [];
  for (const row of rows) {
    const exposure = mapExposure(row, lookup);
    if (exposure.snapshotDate && (!latestSnapshot || exposure.snapshotDate > latestSnapshot)) {
      latestSnapshot = exposure.snapshotDate;
    }
    if (exposure.status === "awaiting") {
      awaitingByReason[exposure.reason] += 1;
      continue;
    }
    if (exposure.status === "no_sales") {
      noSales += 1;
      continue;
    }
    if (exposure.source === "keepa") {
      keepaEstimated += 1;
      keepa.low += exposure.valueLow;
      keepa.mid += exposure.value;
      keepa.high += exposure.valueHigh;
      keepa.units += exposure.units;
      keepaReads.push(exposure.keepaReadAt);
      if (exposure.keepaReadAt && (!latestKeepaRead || exposure.keepaReadAt > latestKeepaRead)) latestKeepaRead = exposure.keepaReadAt;
      continue;
    }
    estimated += 1;
    snapshots.push(exposure.snapshotDate);
    value += exposure.value;
    units += exposure.units;
  }
  return {
    violations: rows.length,
    estimated,
    keepaEstimated,
    noSales,
    awaiting: rows.length - estimated - keepaEstimated - noSales,
    awaitingByReason,
    totalValue: estimated > 0 ? roundMoney(value) : null,
    totalUnits: estimated > 0 ? units : null,
    latestSnapshot,
    source: MAP_UNITS_SOURCE,
    stale: rowsStale(
      snapshots,
      (at) => at,
      {
        intervalDays: RECHECK_DAYS.smartscout,
        check: `${MAP_UNITS_SOURCE} snapshot`,
        source: "canvas_listing_sales_loss_v2",
        figure: "discounted retail value",
      },
      now,
    ),
    keepaValue:
      keepaEstimated > 0 ? { low: roundMoney(keepa.low), mid: roundMoney(keepa.mid), high: roundMoney(keepa.high) } : null,
    keepaUnits: keepaEstimated > 0 ? Math.round(keepa.units * 10) / 10 : null,
    latestKeepaRead,
    keepaStale: rowsStale(
      keepaReads,
      (at) => at,
      {
        intervalDays: RECHECK_DAYS.keepa,
        check: `${MAP_KEEPA_SOURCE} read`,
        source: "canvas_listing_sales_loss_v2",
        figure: "Keepa-estimated discounted retail value",
      },
      now,
    ),
  };
}

/** The order the table and its CSV show before a column header is clicked. */
export const MAP_EXPOSURE_ORDER = "Discounted retail value, highest first, then listings awaiting inputs by largest price gap";

/**
 * Estimated listings first, largest discounted retail value first. Listings awaiting inputs
 * follow in the order they arrived (the read's own order: largest price gap first).
 */
export function mapExposureOrder<T extends MapSourceRow>(rows: readonly T[], lookup: MapUnitsLookup): T[] {
  const ranked = rows.map((row, index) => {
    const exposure = mapExposure(row, lookup);
    return { row, index, value: exposure.status === "estimated" ? exposure.value : null };
  });
  // SmartScout and Keepa rows share one order by their (mid) value; each row is tagged by source.
  ranked.sort((a, b) => {
    if (a.value != null && b.value != null && a.value !== b.value) return b.value - a.value;
    if (a.value != null && b.value == null) return -1;
    if (a.value == null && b.value != null) return 1;
    return a.index - b.index;
  });
  return ranked.map((entry) => entry.row);
}

function listingWord(n: number): string {
  return n === 1 ? "listing" : "listings";
}

/**
 * "Covers 17 of 118 listings below MAP." With Keepa estimates:
 * "Covers 213 of 379 listings below MAP: 103 on SmartScout units, 110 on a Keepa estimate."
 */
export function mapExposureCoverage(summary: MapExposureSummary): string {
  const covered = summary.estimated + summary.keepaEstimated;
  const head = `Covers ${formatInt(covered)} of ${formatInt(summary.violations)} ${listingWord(summary.violations)} below MAP`;
  if (summary.keepaEstimated <= 0) return `${head}.`;
  return `${head}: ${formatInt(summary.estimated)} on ${MAP_UNITS_SOURCE} units, ${formatInt(summary.keepaEstimated)} on a ${MAP_KEEPA_SOURCE} estimate.`;
}

/** "159 show no sales in 30 days." Null when none. */
export function mapNoSalesCount(summary: MapExposureSummary): string | null {
  if (summary.noSales <= 0) return null;
  return `${formatInt(summary.noSales)} ${summary.noSales === 1 ? "shows" : "show"} no sales in 30 days.`;
}

/** "101 are awaiting inputs." Null when every listing is estimated. */
export function mapAwaitingCount(summary: MapExposureSummary): string | null {
  if (summary.awaiting <= 0) return null;
  return `${formatInt(summary.awaiting)} ${summary.awaiting === 1 ? "is" : "are"} awaiting inputs.`;
}

/** What "awaiting inputs" means on MAP exposure, in one sentence. */
export const MAP_AWAITING_RULE = `Unit estimates exist only for Amazon, so a listing priced below MAP only at another retailer, or with neither ${MAP_UNITS_SOURCE} units nor a ${MAP_KEEPA_SOURCE} read, is awaiting inputs.`;

/** How the Keepa estimate is made, for the headline tooltips. */
export function keepaRuleSentence(curve: DropsCurve = KEEPA_DROPS_CURVE): string {
  const calibrated = formatSnapshotDay(curve.calibratedOn) ?? curve.calibratedOn;
  return (
    `Where ${MAP_UNITS_SOURCE} has no units, a ${MAP_KEEPA_SOURCE} estimate: the listing's Amazon sales-rank drops in the last 30 days (a drop is the sign of a sale), ` +
    `counted as the units ${MAP_UNITS_SOURCE}-tracked listings with as many drops sell, from ${formatInt(curve.listings)} ${curve.calibratedClient === "fender" ? "Fender " : ""}listings read ${calibrated}. ` +
    `A listing with no drop reads ${NO_SALES_LABEL}. The ${MAP_UNITS_SOURCE} and ${MAP_KEEPA_SOURCE} totals are shown apart and never added.`
  );
}

/** "$14.2K a month, range $9.58K to $18.8K". */
export function formatKeepaValue(range: EstimateRange): string {
  return `${formatMoneyShort(range.mid)} a month, range ${formatMoneySpan(range.low, range.high)}`;
}

/** The Keepa total's tooltip: the rule, its coverage, and the read. */
export function mapKeepaSummaryTip(summary: MapExposureSummary): string {
  const read = formatSnapshotDay(summary.latestKeepaRead);
  return [
    `Each listing's price gap below MAP on Amazon times its ${MAP_KEEPA_SOURCE}-estimated monthly units, added across the ${formatInt(summary.keepaEstimated)} ${listingWord(summary.keepaEstimated)} that have no ${MAP_UNITS_SOURCE} units and at least one sales-rank drop in 30 days.`,
    keepaRuleSentence(),
    summary.keepaValue ? `Range ${formatMoneySpan(summary.keepaValue.low, summary.keepaValue.high)}: each drop band's average plus or minus two standard errors.` : null,
    summary.keepaUnits != null ? `${formatMapUnits(summary.keepaUnits)} estimated monthly units in all.` : null,
    "It is the discount at retail for one month if today's gaps and sales rates hold. It is an analyst estimate.",
    read ? `${MAP_KEEPA_SOURCE} read ${read}.` : null,
  ]
    .filter(Boolean)
    .join(" ");
}

/** The awaiting-inputs breakdown, as one sentence. Null when nothing is awaiting. */
export function mapAwaitingSentence(summary: MapExposureSummary): string | null {
  if (summary.awaiting <= 0) return null;
  const parts = MAP_AWAITING_REASONS.filter((reason) => summary.awaitingByReason[reason] > 0).map((reason) =>
    REASON_COUNT_PHRASE[reason](summary.awaitingByReason[reason]),
  );
  return `${formatInt(summary.awaiting)} ${summary.awaiting === 1 ? "is" : "are"} awaiting inputs and ${summary.awaiting === 1 ? "is" : "are"} not counted as $0: ${parts.join("; ")}.`;
}

/**
 * The headline tooltip: the formula, the source, the coverage, and what is awaiting inputs.
 * `exceptions` is the approved-exceptions sentence when any were left out.
 */
export function mapExposureSummaryTip(summary: MapExposureSummary, exceptions?: string | null): string {
  const read = formatSnapshotDay(summary.latestSnapshot);
  return [
    `Each listing's price gap below MAP on Amazon times its ${MAP_UNITS_SOURCE} estimated monthly units on Amazon, added across the listings that have both.`,
    mapExposureCoverage(summary),
    summary.keepaEstimated > 0 || summary.noSales > 0 ? keepaRuleSentence() : null,
    mapNoSalesCount(summary),
    MAP_AWAITING_RULE,
    mapAwaitingSentence(summary),
    "It is the discount at retail for one month if today's gaps and sales rates hold. It is an analyst estimate.",
    read ? `${MAP_UNITS_SOURCE} read ${read}.` : null,
    exceptions ?? null,
  ]
    .filter(Boolean)
    .join(" ");
}

/** SmartScout unit estimates and Keepa drop counts for the given listings. Null when the read failed. */
export async function loadMapUnits(asins: readonly string[]): Promise<MapUnitsRow[] | null> {
  const keys = [...new Set(asins.map((asin) => mapAsinKey(asin)).filter((key): key is string => key != null))];
  const rows: MapUnitsRow[] = [];
  try {
    for (let start = 0; start < keys.length; start += ASIN_CHUNK) {
      const { data, error } = await getCanvasSupabase()
        .from(UNITS_VIEW)
        .select(UNITS_COLUMNS)
        .in("asin", keys.slice(start, start + ASIN_CHUNK));
      if (error) return null;
      rows.push(...((data ?? []) as MapUnitsRow[]));
    }
    return rows;
  } catch {
    return null;
  }
}
