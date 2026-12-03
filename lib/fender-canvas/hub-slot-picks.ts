/**
 * What fills the map's hover cards (FDD X-22; Brian Magazu, 30 Nov 2026). Each main bubble's
 * three cards read the one central plan (roadmap-plan.ts, ranked by priority-rank.ts), scoped
 * to the items that open on the bubble's own tab (item.open.spokeId):
 *
 *   Performance gap   the worst status figure (Critical, then At risk, then the rest), then the
 *                     most listings or AI answers it touches, on the central ranking's common
 *                     base (all monitored listings, or all resolved AI answers): N of M.
 *   Opportunity       the largest monthly analyst-estimate dollar figure: an item's monthly
 *                     dollars (the figure Priorities and Action Items show), or an estimate line
 *                     no item carries (yearly mid divided by 12). The card shows the middle
 *                     figure; its range goes in the panel tooltip (Brian Magazu, 30 Nov 2026).
 *   Next action       the bubble's best-ranked item in the central order (hub-slots.ts).
 *
 * Pure: no reads, no client names.
 */

import type { HubSlot, NodeStatus } from "@/lib/canvas-sdk/types";
import { AI_SLICE_PLACEHOLDER_TIP } from "@/lib/estimates/ai-slices";
import type { ClientEstimates } from "@/lib/estimates/live-inputs";
import { MONTHS_PER_YEAR } from "@/lib/estimates/monthly";
import type { EstimateLineId, EstimateResult } from "@/lib/estimates/types";
import { FIX_ROW_LINES, fixRowEstimate } from "@/lib/fender-canvas/action-items-fix-list";
import { partialFigureTip } from "@/lib/fender-canvas/canvas-reads";
import { formatInt, formatMoneyShort, formatMoneySpan } from "@/lib/fender-canvas/format";
import { priorityTrail } from "@/lib/fender-canvas/priority-trail";
import { severityOf, SEVERITY_ORDER, type ItemCount, type ReachUnit } from "@/lib/fender-canvas/priority-rank";
import type { PlanItem } from "@/lib/fender-canvas/roadmap-plan";

/** The common base's words, as the central ranking states them. */
const BASE_WORD: Record<ReachUnit, string> = {
  listings: "monitored listings",
  answers: "resolved AI answers",
};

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

/** Every dollar opens Revenue Estimates, where each line opens to its inputs, sources and formula. */
export const ESTIMATE_OPEN = { spokeId: "suggestions", subTab: "Revenue Estimates" } as const;

function isReach(unit: string | null | undefined): unit is ReachUnit {
  return unit === "listings" || unit === "answers";
}

/** The common base per unit, as the central ranking set it on the plan's counted items. */
export function planReach(plan: readonly PlanItem[]): Record<ReachUnit, number | null> {
  const reach: Record<ReachUnit, number | null> = { listings: null, answers: null };
  for (const item of plan) {
    const count = item.count;
    if (count && isReach(count.unit) && count.common != null && count.common > 0) {
      reach[count.unit] = Math.max(reach[count.unit] ?? 0, count.common);
    }
  }
  return reach;
}

/** A gap candidate: a counted status figure on its common base. */
export type GapCandidate = {
  tone: NodeStatus;
  affected: number;
  common: number;
  unit: ReachUnit;
  label: string;
  partial: boolean;
  /** The asterisk's reason, for the panel tooltip. */
  partialTip: string | null;
  spokeId: string;
  subTab?: string;
};

/** The plan's items for one bubble that count listings or answers on a common base. */
export function planGapCandidates(plan: readonly PlanItem[], spokeId: string): GapCandidate[] {
  return plan.flatMap((item) => {
    const count: ItemCount | null = item.count;
    if (item.open.spokeId !== spokeId || item.loading || !count || !isReach(count.unit)) return [];
    if (count.common == null || count.common <= 0 || count.affected <= 0 || count.affected > count.common) return [];
    return [
      {
        tone: item.tone ?? "neutral",
        affected: count.affected,
        common: count.common,
        unit: count.unit,
        label: count.label,
        partial: count.partial,
        partialTip: item.partial ? partialFigureTip(item.partial) : null,
        spokeId: item.open.spokeId,
        subTab: item.open.tab,
      },
    ];
  });
}

/**
 * The bubble's own status card as a candidate, put on the common base: its chart's part is the
 * count. Null when the card has no status, no count, or no common base to measure it on.
 */
export function cardGapCandidate(card: HubSlot, reach: Record<ReachUnit, number | null>): GapCandidate | null {
  if (card.tone === "neutral" || card.tone === "success" || !card.chart) return null;
  const unit: ReachUnit = card.chart.unit === "answers" ? "answers" : "listings";
  const common = reach[unit];
  const affected = card.chart.part;
  if (common == null || affected <= 0 || affected > common) return null;
  return { tone: card.tone, affected, common, unit, label: card.label, partial: false, partialTip: null, spokeId: card.spokeId, subTab: card.subTab };
}

/** Worst status first (the central ranking's severity order), then the larger share of the common base. Ties keep input order. */
export function pickGap(candidates: readonly GapCandidate[]): GapCandidate | null {
  let best: GapCandidate | null = null;
  for (const candidate of candidates) {
    if (!best) {
      best = candidate;
      continue;
    }
    const bySeverity = SEVERITY_ORDER[severityOf(candidate.tone)] - SEVERITY_ORDER[severityOf(best.tone)];
    if (bySeverity < 0 || (bySeverity === 0 && candidate.affected / candidate.common > best.affected / best.common)) best = candidate;
  }
  return best;
}

/** The gap card: N on the figure, the common base M on the chart. */
export function gapSlot(pick: GapCandidate, statusWord: (tone: NodeStatus) => string): HubSlot {
  const word = BASE_WORD[pick.unit];
  return {
    role: "gap",
    figure: `${formatInt(pick.affected)}${pick.partial ? "*" : ""}`,
    label: pick.label,
    detail: `${formatInt(pick.affected)} of ${formatInt(pick.common)} ${word}`,
    note: "",
    tone: pick.tone,
    statusWord: statusWord(pick.tone),
    chart: { part: pick.affected, total: pick.common, partLabel: "Touched by this gap", restLabel: "Not touched", unit: word },
    spokeId: pick.spokeId,
    subTab: pick.subTab,
  };
}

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
 * The bubble's dollar candidates: each plan item on the bubble's tab with monthly dollars (the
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

/**
 * The dollar card: the figure in the upside green with no status mark (decision 127), "analyst
 * estimate" on the context line, and the listings it is priced on. A plan item opens its per-month trail, as its Priorities card does; any other estimate line opens Revenue Estimates.
 */
export function opportunitySlot(pick: OpportunityCandidate): HubSlot {
  const priced = pick.coverage ? ` Priced on ${formatInt(pick.coverage.priced)} of ${formatInt(pick.coverage.total)} listings.` : "";
  return {
    role: "opportunity",
    figure: `${formatMoneyShort(pick.monthly)}${pick.asterisk ? "*" : ""}`,
    label: pick.label,
    detail: `Analyst estimate, a month.${priced}`,
    note: "",
    tone: "neutral",
    statusWord: "Analyst estimate",
    upside: true,
    chart: null,
    spokeId: ESTIMATE_OPEN.spokeId,
    subTab: ESTIMATE_OPEN.subTab,
    trail: pick.trail ?? null,
  };
}
