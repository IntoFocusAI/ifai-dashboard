/**
 * ST-01 dollar figures (docs/st01-story-spec.md section 4). P1, the spoke total, approved by
 * Brian Magazu on 8 Dec 2026: a spoke's figure is the sum of its approved lines under the
 * approved overlap rules, the same arithmetic as Phase 1 and the measured total, cut by spoke.
 * It adds no input and no benchmark. Where a line it needs reads Not available*, the story falls
 * back to the spoke's largest single line (the X-22 pick, approved 30 Nov 2026).
 *
 * Pure: no reads, no client names.
 */

import type { ClientEstimates } from "@/lib/estimates/live-inputs";
import { add, ZERO } from "@/lib/estimates/line";
import { perMonth } from "@/lib/estimates/monthly";
import { rollup, rollupMeasuredTotal, type RollupLineId, type RollupSpec } from "@/lib/estimates/rollup";
import type { EstimateLineId, EstimateRange, EstimateResult } from "@/lib/estimates/types";

export type SpokeTotalId = Extract<RollupLineId, "catalog_health_total" | "ai_readiness_total" | "ai_search_total">;

/** The lines each listing spoke total adds, in the proposal's order. */
export const SPOKE_TOTAL_LINES: Record<Exclude<SpokeTotalId, "ai_search_total">, EstimateLineId[]> = {
  // MAP sits beside the total, never in it (overlap rule 2).
  catalog_health_total: ["out_of_stock", "buy_box", "splintered"],
  // Each listing's content lifts are already combined under the 30% cap (overlap rule 3).
  // Brand-site pages are a share of the AI lines and stay out (overlap rule 6).
  ai_readiness_total: ["missing_specs", "aplus", "amazon_bullets"],
};

const WIDER = "Adding the lows and the highs is wider than the truth, since not every line lands low at once.";

const SPECS: Record<SpokeTotalId, RollupSpec> = {
  catalog_health_total: {
    title: "Catalog Health total",
    means: "Added sales in a year from fixing out-of-stock days, the held-back Buy Box and splintered listings.",
    formula: "Out of stock + Buy Box + splintered listings. The low figure adds the lows and the high figure adds the highs.",
    confidence: "medium",
    confidenceReason: "Out of stock rests on measured days. The Buy Box and splintered lines rest on IntoFocus assumptions.",
    mostImprovedBy: "The brand's own Amazon sales by listing (onboarding question 4), in place of SmartScout.",
    notes: ["MAP leakage is retail value below MAP, not lost brand revenue. It is shown beside this figure and never added to it.", WIDER],
  },
  ai_readiness_total: {
    title: "AI Readiness total",
    means: "Added sales in a year from complete Amazon specs, A+ content and all five Amazon bullets.",
    formula: "Missing Amazon specs + A+ content + Amazon bullets, each listing's lifts combined under the 30% content cap. The low figure adds the lows and the high figure adds the highs.",
    confidence: "low",
    confidenceReason: "The content lifts are associations from published studies, not measured on these listings.",
    mostImprovedBy: "The brand's own Amazon sales by listing (onboarding question 4), in place of SmartScout.",
    notes: ["Brand-site pages are a share of the AI Search lines and are never added.", WIDER],
  },
  ai_search_total: {
    title: "AI Search Visibility total",
    means: "Added sales in a year from closing the Unbranded Discovery and Branded Consideration gaps, less the part listing fixes already carry.",
    formula: "(Unbranded Discovery gap + Branded Consideration gap) x (1 minus the retailer share of AI sources). The low figure adds the lows and the high figure adds the highs.",
    confidence: "low",
    confidenceReason: "The share of shopping an AI answer shapes is the widest range in the estimates.",
    mostImprovedBy: "The brand's sales in every channel (onboarding question 1).",
    notes: ["The retailer share of AI sources is removed, because listing fixes already carry it.", WIDER],
  },
};

/** A spoke total, yearly, and whether every line it adds has a figure. */
export type SpokeTotal = { result: EstimateResult; complete: boolean };

const lineOf = (est: ClientEstimates, id: EstimateLineId) => est.lines.find((line) => line.lineId === id) ?? null;
const priced = (line: EstimateResult | null): line is EstimateResult => Boolean(line && line.status === "estimated" && line.range);

/** Catalog Health or AI Readiness: the sum of the spoke's listing lines. */
export function listingSpokeTotal(est: ClientEstimates, id: keyof typeof SPOKE_TOTAL_LINES): SpokeTotal {
  const lines = SPOKE_TOTAL_LINES[id].map((lineId) => lineOf(est, lineId));
  const parts = lines.filter(priced);
  const range = parts.length ? parts.reduce((sum, p) => add(sum, p.range!), ZERO) : null;
  return { result: rollup(id, SPECS[id], parts, range, est.catalog, est.dataAsOf), complete: parts.length === lines.length };
}

/** AI Search Visibility: lines 8 and 9 less the retailer share (overlap rule 7). Null while the AI lines read. */
export function aiSearchTotal(est: ClientEstimates): SpokeTotal | null {
  const ai = est.ai;
  if (!ai || ai.phase === "loading") return null;
  if (ai.phase !== "ready") {
    return { result: rollup("ai_search_total", SPECS.ai_search_total, [], null, est.catalog, est.dataAsOf), complete: false };
  }
  const parts = [ai.unbranded, ai.branded].filter(priced);
  const share = ai.retailerShare;
  const keep = 1 - Math.min(1, Math.max(0, share ?? 0));
  const sum = parts.reduce((total, p) => add(total, p.range!), ZERO);
  const range: EstimateRange | null = parts.length ? { low: sum.low * keep, mid: sum.mid * keep, high: sum.high * keep } : null;
  const result = rollup("ai_search_total", SPECS.ai_search_total, parts, range, est.catalog, est.dataAsOf);
  result.trail.inputs.push({ key: "retailer_share", label: "Retailer share of AI sources", value: share, unit: "share", kind: "collected", source: "canvas_site_types.site_type" });
  return { result, complete: parts.length === 2 && share != null };
}

/** Summary's still-open figure: the approved measured total (Phase 1 + the AI lines net of the retailer share). */
export function measuredTotal(est: ClientEstimates): SpokeTotal | null {
  const ai = est.ai;
  if (!ai || ai.phase === "loading") return null;
  const ready = ai.phase === "ready";
  const unbranded = ready && priced(ai.unbranded) ? ai.unbranded.range : null;
  const branded = ready && priced(ai.branded) ? ai.branded.range : null;
  const result = rollupMeasuredTotal(est.phase1, { unbranded, branded, retailerShare: ready ? (ai.retailerShare ?? 0) : 0 }, est.catalog, est.dataAsOf);
  return { result, complete: priced(est.phase1) && Boolean(unbranded && branded) };
}

/** The monthly figure on screen: the yearly result divided by 12, with the same trail (X-11). */
export function monthlyOf(total: SpokeTotal): EstimateResult {
  return perMonth(total.result);
}
