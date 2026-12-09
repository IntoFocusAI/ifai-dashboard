/**
 * ST-01 dollar cards: one figure per story, the monthly middle of an analyst estimate, its range
 * in the tooltip, opening its inputs, sources and formula (decisions 111, 170, 171, 192).
 * Spokes take P1 (lib/story/spoke-totals.ts); where a line is missing the spoke's largest single
 * line stands in. Summary's still-open figure is the measured total; Radar's is the outreach slice.
 */

import { formatLastCheckDay } from "@/lib/fender-canvas/canvas-reads";
import { formatMoneyShort, formatMoneySpan } from "@/lib/fender-canvas/format";
import { opportunityCandidates, pickOpportunity } from "@/lib/fender-canvas/hub-slot-picks";
import { AI_SLICE_PLACEHOLDER_TIP, sliceMonthly } from "@/lib/estimates/ai-slices";
import { perMonth } from "@/lib/estimates/monthly";
import type { EstimateResult } from "@/lib/estimates/types";
import { PENDING_FIGURE_WORD } from "@/lib/pending-figure";
import type { StoryInput } from "@/lib/story/build-stories";
import { NOT_AVAILABLE } from "@/lib/story/evidence";
import { aiSearchTotal, listingSpokeTotal, monthlyOf, type SpokeTotal, type SpokeTotalId } from "@/lib/story/spoke-totals";
import { stillOpen } from "@/lib/roadmap/progress";
import { monthFigure, stillOpenFigureTip } from "@/components/v3/live/progress/progress-copy";
import type { ClientEstimates } from "@/lib/estimates/live-inputs";
import type { StoryDollar, StoryFigureKey } from "@/lib/story/types";

const SPOKE_OF: Record<SpokeTotalId, { spokeId: string; key: StoryFigureKey }> = {
  catalog_health_total: { spokeId: "ecommerce", key: "retail-total" },
  ai_readiness_total: { spokeId: "specs", key: "specs-total" },
  ai_search_total: { spokeId: "aeo", key: "aeo-total" },
};

const joinTip = (...lines: Array<string | null | undefined>) => lines.filter(Boolean).join("\n") || null;

function freshness(input: Pick<StoryInput, "estimates">): string | null {
  const day = input.estimates ? formatLastCheckDay(input.estimates.dataAsOf) : null;
  return day ? `Sales data as of ${day}.` : null;
}

/** A monthly result as a card: the middle figure, the range and any asterisk's reason in the tooltip. */
function card(key: StoryFigureKey, label: string, monthly: EstimateResult, input: Pick<StoryInput, "estimates">, note: string | null = null): StoryDollar {
  const range = monthly.status === "estimated" ? monthly.range : null;
  if (!range) return { key, figure: NOT_AVAILABLE, monthly: null, label, tip: monthly.trail.notes.join(" ") || null, trail: monthly, fallback: false };
  return {
    key,
    figure: `${formatMoneyShort(range.mid)}${monthly.asterisk ? "*" : ""}`,
    monthly: range.mid,
    label,
    tip: joinTip(`Range: ${formatMoneySpan(range.low, range.high)} a month.`, note, freshness(input), monthly.asterisk ? monthly.trail.coverage.tooltip : null),
    trail: monthly,
    fallback: false,
  };
}

const pending = (key: StoryFigureKey, label: string): StoryDollar => ({ key, figure: PENDING_FIGURE_WORD, monthly: null, label, tip: null, trail: null, fallback: false });

/** The line whose monthly middle is largest among a total's parts, for the spoke headline. */
function largestPart(total: SpokeTotal | null): string | null {
  const parts = total?.result.parts ?? [];
  const best = parts.reduce<EstimateResult | null>((top, p) => ((p.range?.mid ?? 0) > (top?.range?.mid ?? 0) ? p : top), null);
  return best && (best.range?.mid ?? 0) > 0 ? best.lineId : null;
}

/** A spoke's dollar card (P1), and its largest line for the headline. */
export function spokeDollar(input: StoryInput, id: SpokeTotalId): { dollar: StoryDollar | null; largestLine: string | null } {
  const { spokeId, key } = SPOKE_OF[id];
  const est = input.estimates;
  if (input.estimatesLoading || input.planPending) return { dollar: pending(key, ""), largestLine: null };
  if (!est) return { dollar: null, largestLine: null };
  const total = id === "ai_search_total" ? aiSearchTotal(est) : listingSpokeTotal(est, id);
  if (!total) return { dollar: pending(key, ""), largestLine: null };
  const largestLine = largestPart(total);
  if (total.complete) return { dollar: card(key, total.result.trail.title, monthlyOf(total), input), largestLine };
  // P1 needs every line: with one missing, the spoke's largest single line stands in (X-22 pick).
  // MAP leakage sits beside the totals, never in them (overlap rule 2), so it never stands in for one.
  const beside = new Set(est.lines.filter((line) => !line.countsInTotal).map((line) => line.trail.title));
  const pick = pickOpportunity(opportunityCandidates(input.plan ?? [], est, spokeId).filter((c) => !beside.has(c.label) && c.trail?.lineId !== "map_leakage"));
  if (!pick) return { dollar: card(key, total.result.trail.title, monthlyOf(total), input), largestLine };
  return {
    dollar: {
      key,
      figure: `${formatMoneyShort(pick.monthly)}${pick.asterisk ? "*" : ""}`,
      monthly: pick.monthly,
      label: pick.label,
      tip: joinTip(pick.rangeTip ? `${pick.rangeTip}.` : null, "The spoke's largest line: another line it adds is not available yet.", freshness(input), pick.asteriskTip),
      trail: pick.trail ?? null,
      fallback: true,
    },
    largestLine,
  };
}

/**
 * Summary's still-open figure: Roadmap · Progress's own rule and words (lib/roadmap/progress.ts,
 * PR 423), so the two screens always match. Phase 1 rebuilt from the listing-fix lines not Done or
 * set aside, a month; the page passes the closed lines, and with none it equals Phase 1 divided by 12.
 */
export function stillOpenDollar(est: Pick<ClientEstimates, "phase1" | "catalog" | "dataAsOf">, closed: ReadonlySet<string> = new Set()): StoryDollar | null {
  const open = stillOpen(est.phase1, est.catalog, closed, est.dataAsOf);
  if (!open) return null;
  return {
    key: "summary-still-open",
    figure: monthFigure(open.sum, open.result),
    monthly: open.sum.mid,
    label: "Still open",
    tip: stillOpenFigureTip(open.sum, open.result),
    trail: open.result,
    fallback: false,
  };
}

export function summaryDollar(input: StoryInput): StoryDollar | null {
  if (input.estimatesLoading) return pending("summary-still-open", "Still open");
  return input.estimates ? stillOpenDollar(input.estimates) : null;
}

/** Competitive Radar: the outreach slice (approved 30 Nov 2026), a month. */
export function radarDollar(input: StoryInput): StoryDollar | null {
  const key: StoryFigureKey = "competitors-outreach";
  if (input.estimatesLoading || input.ai.phase === "loading") return pending(key, "");
  const slice = input.estimates?.slices?.outreach ?? null;
  if (!slice || sliceMonthly(slice) == null) return null;
  const monthly = perMonth(slice);
  const range = monthly.range;
  if (!range) return card(key, slice.trail.title, monthly, input, RADAR_NOTE);
  // The slice is approved as a range only (30 Nov 2026): a compact range on the figure's line, never one middle figure.
  return {
    key,
    figure: `${formatMoneyShort(range.low)}–${formatMoneyShort(range.high)}${monthly.asterisk ? "*" : ""}`,
    monthly: range.mid,
    label: slice.trail.title,
    tip: joinTip(RADAR_NOTE, freshness(input), monthly.asterisk ? (monthly.trail.coverage.tooltip ?? AI_SLICE_PLACEHOLDER_TIP) : null),
    trail: monthly,
    fallback: false,
    range: true,
  };
}

const RADAR_NOTE = "Part of the AI Search Visibility figure, never added.";
