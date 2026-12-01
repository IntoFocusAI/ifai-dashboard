import type { DataStatus } from "@/lib/canvas-sdk/data-status";
import { READ_NOT_AVAILABLE } from "@/lib/fender-canvas/canvas-reads";
import { formatInt, formatMoneyRange, formatMoneyShort, formatMoneySpan, sanitizeUiText } from "@/lib/fender-canvas/format";
import type {
  Benchmark,
  BenchmarkSource,
  EstimateConfidence,
  EstimateResult,
  EstimateTrail,
  EstimateTrailInput,
  SalesSource,
} from "@/lib/estimates/types";

/**
 * Line-specific names for a shared input. Line 1's touched sales is the listing-level missed sales,
 * before the brand-loss share, that the Out of Stock table adds up (decision 112, PM29 item 1).
 */
const LINE_INPUT_LABELS: Partial<Record<EstimateTrail["lineId"], Record<string, string>>> = {
  out_of_stock: { touched_sales: "Listing-level missed sales before brand loss, 12 months" },
};

/** The input's name on this line's trail. */
export function inputLabel(input: Pick<EstimateTrailInput, "key" | "label">, trail: Pick<EstimateTrail, "lineId">): string {
  return LINE_INPUT_LABELS[trail.lineId]?.[input.key] ?? input.label;
}

/** The required label on every dollar estimate (AGENTS.md), as a heading. */
export const ANALYST_ESTIMATE = "Analyst estimate";

export const ANALYST_ESTIMATE_TIP =
  "Sales of the brand's products at retail prices, per year, worked out by IntoFocus from the inputs below. The range is the same formula run with each benchmark at its low and its high.";

export const NOT_AVAILABLE_LISTINGS_TIP =
  "Listings with no sales figure yet. They are left out of the figure, not counted as $0, until a sales figure is collected for them.";

/** The figure as mid with its range, or Not available* when no listing had a sales figure. */
export function resultFigureText(result: Pick<EstimateResult, "status" | "range" | "rangeOnly">): string {
  if (result.status !== "estimated" || !result.range) return READ_NOT_AVAILABLE;
  // A range-only slice shows its mid too (Brian Magazu, 30 Nov 2026); sliceRangeTip holds its range.
  if (result.rangeOnly) return formatMoneyShort(result.range.mid);
  // Every listing measured with no sales (decision 113): "$0", not "$0, range $0 to $0".
  const { low, mid, high } = result.range;
  return low === mid && mid === high ? formatMoneyShort(mid) : formatMoneyRange(result.range);
}

/** A range-only slice's low and high, for its figure's tooltip: "Range: $11.3K to $902K a year". */
export function sliceRangeTip(result: Pick<EstimateResult, "status" | "range" | "rangeOnly">): string | null {
  if (!result.rangeOnly || result.status !== "estimated" || !result.range) return null;
  return `Range: ${formatMoneySpan(result.range.low, result.range.high)} a year`;
}

/** The trail's own figure: a range-only slice keeps its range beside the mid, with the formula. */
export function trailFigureText(result: Pick<EstimateResult, "status" | "range" | "rangeOnly">): string {
  if (result.rangeOnly && result.status === "estimated" && result.range) return formatMoneyRange(result.range);
  return resultFigureText(result);
}

/**
 * A hero card's figure: the mid as the big figure and "range $X to $Y" for the line below it, in
 * the N of M type. The range is null when there is none to show (Not available*, or low = mid = high).
 */
export function resultHeroText(result: Pick<EstimateResult, "status" | "range" | "rangeOnly">): { figure: string; range: string | null } {
  if (result.status !== "estimated" || !result.range) return { figure: READ_NOT_AVAILABLE, range: null };
  if (result.rangeOnly) return { figure: formatMoneyShort(result.range.mid), range: null };
  const { low, mid, high } = result.range;
  if (low === mid && mid === high) return { figure: formatMoneyShort(mid), range: null };
  return { figure: formatMoneyShort(mid), range: `range ${formatMoneySpan(low, high)}` };
}

/**
 * The figure's mid split by where each listing's sales come from (decision 112): the part on
 * measured sales (the brand's own or SmartScout) and the part on estimated sales (Keepa monthly
 * sold or sales rank). null when the figure is Not available*.
 */
export function figureSplit(result: Pick<EstimateResult, "status" | "range" | "trail" | "rangeOnly">): { measured: number; estimated: number } | null {
  // A range-only slice rests on all-channel sales, not on listings, so it has no split.
  if (result.status !== "estimated" || !result.range || result.rangeOnly) return null;
  const part = (source: SalesSource) => result.trail.salesSources[source]?.estimate ?? 0;
  return { measured: part("brand_reported") + part("smartscout"), estimated: part("keepa_monthly_sold") + part("sales_rank_curve") };
}

const SALES_SOURCE_WORDS: Record<SalesSource, string> = {
  brand_reported: "the brand's own sales",
  smartscout: "SmartScout",
  keepa_monthly_sold: "Keepa monthly sold",
  sales_rank_curve: "sales rank",
  none: "no sales figure",
};

/** What the estimated listings are estimated from: "sales rank", or both in order of listings. */
export function estimatedFrom(trail: Pick<EstimateTrail, "salesSources">): string | null {
  const used = (["keepa_monthly_sold", "sales_rank_curve"] as const)
    .filter((source) => (trail.salesSources[source]?.listings ?? 0) > 0)
    .sort((a, b) => trail.salesSources[b].listings - trail.salesSources[a].listings)
    .map((source) => SALES_SOURCE_WORDS[source]);
  return used.length ? used.join(" and ") : null;
}

export type CoverageParts = {
  /** "Based on 182 of 214 listings" (N = listings with a sales figure, measured or estimated). */
  lead: string;
  /** "62 measured", or "62 measured (38 with no sales)" when SmartScout reports none for some (decision 113). */
  measured: string;
  /** "120 estimated from sales rank" ("0 estimated" when none are). */
  estimated: string;
  /** "32", shown before Not available*, or null when every listing has a sales figure. */
  notAvailable: string | null;
};

export function coverageParts(trail: Pick<EstimateTrail, "coverage" | "salesSources">): CoverageParts {
  const { coverage } = trail;
  const from = coverage.estimated > 0 ? estimatedFrom(trail) : null;
  return {
    lead: `Based on ${formatInt(coverage.measured + coverage.estimated)} of ${formatInt(coverage.total)} listings`,
    measured: `${formatInt(coverage.measured)} measured${(coverage.reportedNoSales ?? 0) > 0 ? ` (${formatInt(coverage.reportedNoSales)} with no sales)` : ""}`,
    estimated: `${formatInt(coverage.estimated)} estimated${from ? ` from ${from}` : ""}`,
    notAvailable: coverage.notAvailable > 0 ? formatInt(coverage.notAvailable) : null,
  };
}

/** The short line, for the asterisk's tooltip: "Based on 182 of 214 listings (62 measured, 120 estimated)". */
export function coverageShortText(trail: Pick<EstimateTrail, "coverage">): string {
  const { coverage } = trail;
  return `Based on ${formatInt(coverage.measured + coverage.estimated)} of ${formatInt(coverage.total)} listings (${formatInt(coverage.measured)} measured, ${formatInt(coverage.estimated)} estimated)`;
}

/** Every count, for the drawer: "Based on 182 of 214 listings: 62 measured, 120 estimated from sales rank, 32 Not available*" */
export function coverageText(trail: Pick<EstimateTrail, "coverage" | "salesSources">): string {
  const parts = coverageParts(trail);
  const counts = [parts.measured, parts.estimated, parts.notAvailable ? `${parts.notAvailable} ${READ_NOT_AVAILABLE}` : null];
  return `${parts.lead}: ${counts.filter(Boolean).join(", ")}`;
}

/**
 * Where the sales figures come from, one row per source used, largest first (approval 10), with the
 * part of the estimate that rests on each (decision 112). `estimate` is null for a source that
 * prices nothing.
 */
export function salesSourceRows(trail: Pick<EstimateTrail, "salesSources">) {
  return (Object.keys(SALES_SOURCE_WORDS) as SalesSource[])
    .map((source) => ({ source, ...(trail.salesSources[source] ?? { listings: 0, annualSales: 0 }) }))
    .filter((row) => row.listings > 0)
    .sort((a, b) => b.listings - a.listings)
    .map((row) => ({
      source: row.source,
      label: SALES_SOURCE_LABELS[row.source],
      listings: formatInt(row.listings),
      annualSales: row.source === "none" ? READ_NOT_AVAILABLE : `${formatMoneyShort(row.annualSales)} a year`,
      estimate: row.source === "none" || row.estimate == null ? null : formatMoneyShort(row.estimate),
    }));
}

export const SALES_SOURCE_LABELS: Record<SalesSource, string> = {
  brand_reported: "Brand-reported Amazon sales",
  smartscout: "SmartScout sales estimate",
  keepa_monthly_sold: "Estimated from Keepa monthly sold",
  sales_rank_curve: "Estimated from sales rank",
  none: "No sales figure yet",
};

/** 0.4 reads 40%; 0.017 reads 1.7%. */
export function formatShare(share: number): string {
  const pct = Math.round(share * 1000) / 10;
  return `${Number.isInteger(pct) ? pct.toFixed(0) : pct.toFixed(1)}%`;
}

function unitValue(unit: EstimateTrailInput["unit"] | Benchmark["unit"], value: number): string {
  switch (unit) {
    case "usd":
      return formatMoneyShort(value);
    case "usd_per_day":
      return `${formatMoneyShort(value)} a day`;
    case "share":
      return formatShare(value);
    case "days":
      return `${formatInt(value)} ${value === 1 ? "day" : "days"}`;
    case "units":
      return `${formatInt(value)} ${value === 1 ? "unit" : "units"}`;
    case "units_per_month":
      return `${formatInt(value)} a month`;
    default:
      return formatInt(value);
  }
}

/** The benchmark an input cites, when its source is a benchmark id. */
export function inputBenchmark(input: Pick<EstimateTrailInput, "source">, trail: Pick<EstimateTrail, "benchmarks">) {
  return trail.benchmarks.find((benchmark) => benchmark.id === input.source) ?? null;
}

/** The value as used, with the benchmark's range beside it: "40% (30% to 55%)". */
export function inputValueText(input: Pick<EstimateTrailInput, "unit" | "value">, benchmark?: Benchmark | null): string {
  if (input.value == null || input.value === "") return READ_NOT_AVAILABLE;
  if (typeof input.value === "string") return sanitizeUiText(input.value);
  const value = unitValue(input.unit, input.value);
  if (!benchmark || benchmark.low === benchmark.high) return value;
  return `${value} (${unitValue(benchmark.unit, benchmark.low)} to ${unitValue(benchmark.unit, benchmark.high)})`;
}

/**
 * Where an input comes from, in the operator's words. The trail's kinds map to the brief's four:
 * collected is measured, an approved IntoFocus assumption is a placeholder until our own results
 * replace it, and derived is worked out from the inputs above it. "client" is ready for when the
 * formula core marks client-given inputs.
 */
export const INPUT_KIND_LABELS: Record<string, string> = {
  collected: "Measured",
  client: "Client-provided",
  benchmark: "Benchmark",
  assumption: "Placeholder",
  derived: "Worked out",
};

export const INPUT_KIND_TIPS: Record<string, string> = {
  collected: "Read by IntoFocus from the data behind this dashboard, listing by listing.",
  client: "Given by the brand, for example during onboarding.",
  benchmark: "A published study or industry figure. The source is listed below.",
  assumption: "An IntoFocus assumption, used until our own before-and-after results replace it.",
  derived: "Worked out from the other inputs in this list.",
};

export function inputKindLabel(kind: string): string {
  return INPUT_KIND_LABELS[kind] ?? kind;
}

/** The kind's definition, with the exact column or benchmark id for anyone checking the figure. */
export function inputKindTip(input: Pick<EstimateTrailInput, "kind" | "source">): string {
  const base = INPUT_KIND_TIPS[input.kind] ?? "";
  return sanitizeUiText(input.source ? `${base} Read from: ${input.source}.`.trim() : base);
}

/** Confidence wears the status mark and word (StatusMark), never color alone. */
export const CONFIDENCE_STATUS: Record<EstimateConfidence, DataStatus> = {
  high: "good",
  medium: "okay",
  low: "bad",
};

export const CONFIDENCE_WORD: Record<EstimateConfidence, string> = {
  high: "High",
  medium: "Medium",
  low: "Low",
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * An input's as-of date in words: a data date "2026-11-17" reads "17 Nov 2026"; a publication date
 * already in words ("Apr 2026") reads as given. null when the input has none.
 */
export function asOfText(asOf: string | null | undefined): string | null {
  const text = asOf?.trim();
  if (!text) return null;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (iso) {
    const month = MONTHS[Number(iso[2]) - 1];
    if (month) return `${Number(iso[3])} ${month} ${iso[1]}`;
  }
  return sanitizeUiText(text);
}

/** A source link only when it is a web address; anything else shows as plain text. */
export function sourceHref(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : null;
  } catch {
    return null;
  }
}

export const SOURCE_NOT_CHECKED = "Source not yet checked against the page itself.";

/** The source's tooltip: what it is used for, how far it is trusted, and whether it is checked. */
export function sourceTip(source: BenchmarkSource): string {
  return sanitizeUiText(
    [
      source.usedFor ? `Used for: ${source.usedFor}.` : null,
      source.credibility ? `Credibility: ${source.credibility}.` : null,
      source.verified ? null : SOURCE_NOT_CHECKED,
    ]
      .filter(Boolean)
      .join(" "),
  );
}
