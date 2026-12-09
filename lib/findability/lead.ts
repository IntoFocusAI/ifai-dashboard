import type { PieDiscData } from "@/lib/ai-search/citation-pies";
import type { NodeStatus } from "@/lib/canvas-sdk/types";
import { bucketLabel, OUTCOME_LABEL } from "@/lib/findability/copy";
import { formatInt, formatPct, formatRatio } from "@/lib/fender-canvas/format";
import {
  FINDABILITY_OUTCOMES,
  type FindabilityBucket,
  type OutcomeCounts,
} from "@/lib/findability/outcomes";

/**
 * Findability colour bands (decision 223, Brian Magazu, 8 Dec 2026; replaces decision 125's 25/60).
 * Exact official page: green at 95% and above, amber from 85% to under 95%, red below 85%.
 * `greenAbove` stays for readers that compare with ">"; `greenFrom` is the inclusive edge.
 */
export const EXACT_PAGE_SHARE_BANDS = { redBelow: 85, greenFrom: 95, greenAbove: 95 } as const;

/**
 * Shares where less is better (decision 223): green up to and including `greenUpTo`, amber up to and
 * including `amberUpTo`, red above it. Not found and ambiguous are each graded on their own share.
 * Not checked is green only at 0%.
 */
export const LOW_SHARE_BANDS = {
  completed_not_found: { greenUpTo: 2, amberUpTo: 5 },
  ambiguous_candidate: { greenUpTo: 2, amberUpTo: 5 },
  not_checked: { greenUpTo: 0, amberUpTo: 2 },
} as const;

type GradedTone = Exclude<NodeStatus, "neutral">;

/** Decision 223 status for the exact official page share (0-100). */
export function exactPageShareTone(pct: number): GradedTone {
  if (pct < EXACT_PAGE_SHARE_BANDS.redBelow) return "danger";
  if (pct >= EXACT_PAGE_SHARE_BANDS.greenFrom) return "success";
  return "warning";
}

/** Decision 223 status for a share where less is better (0-100). */
function lowShareTone(pct: number, bands: { greenUpTo: number; amberUpTo: number }): GradedTone {
  if (pct <= bands.greenUpTo) return "success";
  if (pct <= bands.amberUpTo) return "warning";
  return "danger";
}

const TONE_TOKEN: Record<GradedTone, string> = {
  success: "var(--success-green)",
  warning: "var(--warning-amber)",
  danger: "var(--danger-red)",
};

/** Heroes shown for this read: the five outcomes, plus Other when present. */
export function findabilityLeadBuckets(counts: OutcomeCounts): FindabilityBucket[] {
  if (counts.other > 0) return [...FINDABILITY_OUTCOMES, "other"];
  return [...FINDABILITY_OUTCOMES];
}

function outcomeCount(counts: OutcomeCounts, bucket: FindabilityBucket): number {
  return counts[bucket];
}

/** Share of this outcome in the read, as a 0-100 percentage. Null when empty. */
export function outcomeSharePct(counts: OutcomeCounts, bucket: FindabilityBucket): number | null {
  if (counts.total <= 0) return null;
  return (100 * outcomeCount(counts, bucket)) / counts.total;
}

/** Large hero figure: share of this outcome. Empty reads invent no percentage. */
export function outcomeShareFigure(counts: OutcomeCounts, bucket: FindabilityBucket): string | null {
  const pct = outcomeSharePct(counts, bucket);
  if (pct == null) return null;
  return formatPct(pct);
}

/** N of M for the Findability hero. Empty reads never invent a zero figure. */
export function outcomeRatioFigure(counts: OutcomeCounts, bucket: FindabilityBucket): string | null {
  if (counts.total <= 0) return null;
  return formatRatio(outcomeCount(counts, bucket), counts.total);
}

/** Exact-page N of M. Prefer outcomeRatioFigure for other outcomes. */
export function exactPageFigure(counts: OutcomeCounts): string | null {
  return outcomeRatioFigure(counts, "exact_official_product");
}

/** Traffic-light color for the exact-page share. Null when there is no population. */
export function exactPageShareColor(counts: OutcomeCounts): string | null {
  const pct = outcomeSharePct(counts, "exact_official_product");
  if (pct == null) return null;
  return TONE_TOKEN[exactPageShareTone(pct)];
}

/**
 * Figure color for one Findability outcome hero, from its decision 223 status. The family page,
 * and Other, are not graded and stay uncoloured (null).
 */
export function outcomeShareColor(counts: OutcomeCounts, bucket: FindabilityBucket): string | null {
  const tone = outcomeShareTone(counts, bucket);
  return tone ? TONE_TOKEN[tone] : null;
}

/**
 * Status (X-34) for one Findability outcome hero, on the decision 223 bands. Exact official page,
 * not found, ambiguous and not checked are graded, so each carries a status color, mark, and word.
 * The family page is uncoloured (decision 223), and Other has no band, so both return null.
 */
export function outcomeShareTone(counts: OutcomeCounts, bucket: FindabilityBucket): GradedTone | null {
  const pct = outcomeSharePct(counts, bucket);
  if (pct == null) return null;
  if (bucket === "exact_official_product") return exactPageShareTone(pct);
  if (bucket === "completed_not_found" || bucket === "ambiguous_candidate" || bucket === "not_checked") {
    return lowShareTone(pct, LOW_SHARE_BANDS[bucket]);
  }
  return null;
}

/** Pie slice key for this outcome so the disc uses an existing chart color. */
function outcomeSliceKey(bucket: FindabilityBucket): string {
  if (bucket === "exact_official_product") return "matched";
  if (bucket === "official_family_page") return "owned";
  if (bucket === "completed_not_found") return "contradicted";
  if (bucket === "ambiguous_candidate") return "community";
  if (bucket === "not_checked") return "other";
  return "other";
}

function outcomeLabel(bucket: FindabilityBucket): string {
  return bucket === "other" ? bucketLabel("other") : OUTCOME_LABEL[bucket];
}

/**
 * Disc of one outcome versus the rest of this read.
 * The outcome label comes from OUTCOME_LABEL so a later rename is picked up.
 */
export function outcomeLeadPie(counts: OutcomeCounts, bucket: FindabilityBucket): PieDiscData | null {
  if (counts.total <= 0) return null;
  const count = outcomeCount(counts, bucket);
  const rest = counts.total - count;
  if (count < 0 || rest < 0) return null;
  const label = outcomeLabel(bucket);
  return {
    id: `findability-${bucket}`,
    title: label,
    total: counts.total,
    totalLabel: "listings in this read",
    slices: [
      { key: outcomeSliceKey(bucket), label, count },
      { key: "none", label: "Rest of this read", count: rest },
    ].filter((slice) => slice.count > 0),
  };
}

/** Disc of exact official product pages versus the rest of this read. */
export function exactPageLeadPie(counts: OutcomeCounts): PieDiscData | null {
  return outcomeLeadPie(counts, "exact_official_product");
}

/** Plain N of M for the disc tip. */
export function outcomeLeadTip(counts: OutcomeCounts, bucket: FindabilityBucket): string {
  return `${formatInt(outcomeCount(counts, bucket))} of ${formatInt(counts.total)}`;
}

export function exactPageLeadTip(counts: OutcomeCounts): string {
  return outcomeLeadTip(counts, "exact_official_product");
}
