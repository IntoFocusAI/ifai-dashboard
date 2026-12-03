/**
 * FDD X-11: the trail behind a Priorities card's monthly dollar ("$25.1K a month, analyst
 * estimate"), so the figure opens to its inputs, sources and formula like the same item's
 * Action Items dollar. The trail's middle figure is the card's figure (decision 149):
 *
 *   an AI slice (exact pages, outreach by publication)  its yearly slice divided by 12
 *   the Buy Box item                                     the 30-day Buy Box figure itself
 *   any other priced item                                its yearly line divided by 12
 *
 * Null when the item shows no dollar, or no priced listing backs it. Pure: no reads, no client names.
 */

import { buyBoxForPeriod, buyBoxKnownMid } from "@/lib/estimates/buy-box";
import type { ClientEstimates } from "@/lib/estimates/live-inputs";
import { perMonth } from "@/lib/estimates/monthly";
import { DEFAULT_PERIOD_DAYS } from "@/lib/estimates/period";
import type { EstimateResult } from "@/lib/estimates/types";
import { FIX_ROW_LINES, fixRowEstimate } from "@/lib/fender-canvas/action-items-fix-list";
import type { PlanItem } from "@/lib/fender-canvas/roadmap-plan";

export function priorityTrail(item: Pick<PlanItem, "id" | "inputs" | "slice">, est: ClientEstimates | null): EstimateResult | null {
  if (item.inputs.monthly == null) return null;
  if (item.inputs.monthlyRange) {
    return item.slice?.status === "estimated" && item.slice.range ? perMonth(item.slice) : null;
  }
  if (!est) return null;
  if (FIX_ROW_LINES[item.id] === "buy_box") {
    const line = buyBoxForPeriod(est, DEFAULT_PERIOD_DAYS);
    return buyBoxKnownMid(line) != null ? line : null;
  }
  const figure = fixRowEstimate(item.id, est);
  if (!figure?.range || figure.status !== "estimated") return null;
  return perMonth({ ...figure.line, status: "estimated", range: figure.range });
}
