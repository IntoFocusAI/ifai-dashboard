/**
 * The largest-line pick (FDD X-22, approved by Brian Magazu on 30 Nov 2026; carried into ST-01):
 * a spoke's dollar candidates and its largest monthly analyst-estimate figure. Each candidate is
 * a plan item's monthly dollars (the figure Priorities and Action Items show), or an estimate line
 * no item carries (yearly mid divided by 12), with its range for a tooltip and its per-month trail.
 * The story column (lib/story/dollars.ts) uses it where a P1 spoke total is missing a line.
 *
 * Pure: no reads, no client names.
 */

import { AI_SLICE_PLACEHOLDER_TIP } from "@/lib/estimates/ai-slices";
import type { ClientEstimates } from "@/lib/estimates/live-inputs";
import { MONTHS_PER_YEAR } from "@/lib/estimates/monthly";
import type { EstimateLineId, EstimateResult } from "@/lib/estimates/types";
import { FIX_ROW_LINES, fixRowEstimate } from "@/lib/fender-canvas/action-items-fix-list";
import { partialFigureTip } from "@/lib/fender-canvas/canvas-reads";
import { formatMoneySpan } from "@/lib/fender-canvas/format";
import { priorityTrail } from "@/lib/fender-canvas/priority-trail";
import type { PlanItem } from "@/lib/fender-canvas/roadmap-plan";

/** The bubble each estimate line belongs to: the tab where its problem is measured. */
const LINE_SPOKE: Partial<Record<EstimateLineId, string>> = {
  out_of_stock: "ecommerce",
  buy_box: "ecommerce",
  map_leakage: "ecommerce",
  splintered: "ecommerce",
  missing_specs: "specs",
  aplus: "specs",
  amazon_bullets: "specs",
  brand_site_pages: "specs",
  ai_unbranded: "aeo",
  ai_branded: "aeo",
  ai_actuation: "aeo",
};

/** An opportunity candidate: a monthly analyst-estimate dollar figure. */
export type OpportunityCandidate = {
  monthly: number;
  label: string;
  asterisk: boolean;
  /** The asterisk's reason, for the panel tooltip. */
  asteriskTip: string | null;
  /** Listings priced of listings the line touches, when the line states it. */
  coverage: { priced: number; total: number } | null;
  /** The monthly range around the middle figure, "Range: $939 to $75.1K a month", for the panel tooltip. */
  rangeTip: string | null;
  /** The per-month trail of the plan item behind the figure; null for an estimate line no item carries. */
  trail?: EstimateResult | null;
};

const monthlyRangeTip = (low: number, high: number) => `Range: ${formatMoneySpan(low, high)} a month`;

function coverageOf(line: EstimateResult | null | undefined): OpportunityCandidate["coverage"] {
  const c = line?.trail.coverage;
  return c && c.total > 0 ? { priced: c.measured + c.estimated, total: c.total } : null;
}

/** Every estimate line on screen: lines 1 to 7 and the AI lines, never the rollups. */
function estimateLines(est: ClientEstimates | null): EstimateResult[] {
  if (!est) return [];
  const ai = est.ai?.phase === "ready" ? [est.ai.unbranded, est.ai.branded] : [];
  return [...est.lines, ...ai];
}

/**
 * The spoke's dollar candidates: each plan item on the bubble's tab with monthly dollars (the
 * figure Priorities shows), then each estimate line of the bubble that no plan item carries.
 * The held line (miscategorized) is never a candidate: it is not in the line-to-bubble map.
 */
export function opportunityCandidates(plan: readonly PlanItem[], est: ClientEstimates | null, spokeId: string): OpportunityCandidate[] {
  const lines = estimateLines(est);
  const lineOf = (id: EstimateLineId | undefined) => (id ? lines.find((line) => line.lineId === id) ?? null : null);
  // The same trail the item's Priorities card opens (X-11); a read with no per-listing prices has none.
  const trailOf = (item: PlanItem) => (item.inputs.monthlyRange || est?.byListing ? priorityTrail(item, est) : null);
  const carried = new Set(plan.map((item) => FIX_ROW_LINES[item.id]).filter(Boolean));
  const fromItems = plan.flatMap((item): OpportunityCandidate[] => {
    const monthly = item.inputs.monthly;
    if (item.open.spokeId !== spokeId || monthly == null || !(monthly > 0)) return [];
    const line = lineOf(FIX_ROW_LINES[item.id]);
    // An AI slice (exact pages, outreach by publication): its monthly mid, range and placeholder asterisk.
    const sliced = item.inputs.monthlyRange;
    if (sliced) {
      return [
        {
          monthly,
          label: item.slice?.trail.title ?? item.title,
          asterisk: sliced.asterisk,
          asteriskTip: sliced.asterisk ? AI_SLICE_PLACEHOLDER_TIP : null,
          coverage: null,
          rangeTip: monthlyRangeTip(sliced.low, sliced.high),
          trail: trailOf(item),
        },
      ];
    }
    const asterisk = line ? line.asterisk : item.partial != null;
    const asteriskTip = line ? line.trail.coverage.tooltip : item.partial ? partialFigureTip(item.partial) : null;
    // The Buy Box figure is its 30-day known mid, with no yearly range behind it.
    const range = line && line.lineId !== "buy_box" ? ((est?.byListing ? fixRowEstimate(item.id, est)?.range : null) ?? line.range) : null;
    const rangeTip = range ? monthlyRangeTip(range.low / MONTHS_PER_YEAR, range.high / MONTHS_PER_YEAR) : null;
    return [{ monthly, label: line?.trail.title ?? item.title, asterisk, asteriskTip: asterisk ? asteriskTip : null, coverage: coverageOf(line), rangeTip, trail: trailOf(item) }];
  });
  const fromLines = lines.flatMap((line): OpportunityCandidate[] => {
    if (LINE_SPOKE[line.lineId] !== spokeId || carried.has(line.lineId)) return [];
    if (line.status !== "estimated" || !line.range || !(line.range.mid > 0)) return [];
    const asteriskTip = line.asterisk ? line.trail.coverage.tooltip : null;
    const rangeTip = monthlyRangeTip(line.range.low / MONTHS_PER_YEAR, line.range.high / MONTHS_PER_YEAR);
    return [{ monthly: line.range.mid / MONTHS_PER_YEAR, label: line.trail.title, asterisk: line.asterisk, asteriskTip, coverage: coverageOf(line), rangeTip }];
  });
  return [...fromItems, ...fromLines];
}

/** The largest monthly figure; ties keep input order. */
export function pickOpportunity(candidates: readonly OpportunityCandidate[]): OpportunityCandidate | null {
  return candidates.reduce<OpportunityCandidate | null>((best, c) => (!best || c.monthly > best.monthly ? c : best), null);
}
