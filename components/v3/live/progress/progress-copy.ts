import { formatInt, formatMoneyShort, formatMoneySpan } from "@/lib/fender-canvas/format";
import { PLAN_PHASES } from "@/lib/fender-canvas/roadmap-plan";
import type { EstimateResult } from "@/lib/estimates/types";
import { PROGRESS_TRACKING_START, type ProgressSum, type ProgressWindow } from "@/lib/roadmap/progress";

/* Every on-screen string of Roadmap · Progress (S-03), in one place so Brian Magazu can approve the
   wording (he owns it). Drafts until approved. Brand voice: no contractions, emojis or em dashes. */

export const PROGRESS_TAB = "Progress";

const DATE = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const SHORT_DATE = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/** "Dec 3, 2026" */
export function progressDate(iso: string): string {
  return DATE.format(new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso));
}

/** "Dec 3" (chart axis) */
export function progressShortDate(iso: string): string {
  return SHORT_DATE.format(new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso));
}

export const TRACKING_START_LABEL = progressDate(PROGRESS_TRACKING_START);

export const WON_BACK_LABEL = "won back to date, a month";
export const STILL_OPEN_LABEL = "still open, a month";
export const ANALYST_ESTIMATE_WORD = "analyst estimate";
export const ANALYST_ESTIMATE_TITLE = "Analyst estimate";

export const PROGRESS_NOTE = `Counted from ${TRACKING_START_LABEL}. When a to-do is marked Done, the analyst estimate it carried moves from still open to won back.`;

/** A month figure: "$12.4K". */
export function monthText(sum: Pick<ProgressSum, "mid">): string {
  return formatMoneyShort(sum.mid);
}

/**
 * A month figure with the asterisk its estimate carries (X-25): "$142K*". Shared by Roadmap ·
 * Progress and the story column's Summary ledger (ST-01), so the two always print the same text.
 */
export function monthFigure(sum: Pick<ProgressSum, "mid">, result?: Pick<EstimateResult, "asterisk"> | null): string {
  return `${monthText(sum)}${result?.asterisk ? "*" : ""}`;
}

/** Still open's tooltip, with the asterisk's reason when the figure carries one. */
export function stillOpenFigureTip(sum: ProgressSum, result?: Pick<EstimateResult, "asterisk" | "trail"> | null): string {
  const reason = result?.asterisk ? result.trail.coverage.tooltip : null;
  return reason ? `${stillOpenTip(sum)} ${reason}.` : stillOpenTip(sum);
}

export function wonBackTip(sum: ProgressSum): string {
  const range = sum.priced ? ` Range: ${formatMoneySpan(sum.low, sum.high)} a month.` : "";
  return `The monthly analyst estimate each Done listing fix carried when it was marked Done, added up under the same overlap rules as Phase 1: each line once, MAP and the AI Search shares listed but not added. ${formatInt(sum.priced)} of ${formatInt(sum.total)} Done items since ${TRACKING_START_LABEL} are added.${range}`;
}

export function stillOpenTip(sum: ProgressSum): string {
  const range = ` Range: ${formatMoneySpan(sum.low, sum.high)} a month.`;
  return `The measured total divided by 12, less won back to date. The measured total is every listing fix (Phase 1) plus the AI Search lines, less the retailer share of AI sources: ${formatInt(sum.priced)} of ${formatInt(sum.total)} lines have a figure.${range} Opens its inputs, sources and formula.`;
}

export const STILL_OPEN_ERROR_TIP = "The measured total could not be read, so the figure still open is not shown.";

export const NOT_ADDED_TITLE = "Listed, not added";
export function notAddedTip(line: string | null): string {
  if (line === "map_leakage") return "MAP leakage is retail value below MAP, not lost brand revenue. It sits beside Phase 1 and is never added (overlap rule 2).";
  if (line && /^(ai_|brand_site_pages)/.test(line)) return "This estimate is a share of the AI Search lines, so it is never added (overlap rule 6).";
  return "Another Done item on the same line is already counted, so this one is not added again.";
}

export const ANALYST_ESTIMATE_MONTH_TIP =
  "Sales of the brand's products at retail prices, a month, calculated by IntoFocus. Each figure opens to its inputs, sources and formula.";

export const READ_ERROR_TITLE = "Done records";
export function readErrorTip(message: string): string {
  return `The Done records could not be read (${message}).`;
}

export const CHART_TITLE = "Won back over time";
export const CHART_AXIS_NOTE = "a month, analyst estimate";
export function chartPointTip(date: string, mid: number, added: number): string {
  return `${progressDate(date)}: ${formatMoneyShort(mid)} a month won back to date, after ${formatInt(added)} ${added === 1 ? "item" : "items"} marked Done.`;
}
export function chartAria(points: number, total: number): string {
  return total
    ? `Won back to date over time, ${formatInt(total)} Done items on ${formatInt(points)} days.`
    : `Won back to date over time, $0 since ${TRACKING_START_LABEL}.`;
}

export const LIST_TITLE = "Done items";
export const LIST_EMPTY = `No Done items since ${TRACKING_START_LABEL}.`;
export const LIST_ITEM_HEAD = "To-do";
export const LIST_DONE_HEAD = "Done";
export const LIST_ESTIMATE_HEAD = "Estimate it carried";
export const OTHER_WINDOW = "Not on the current plan";
export const OTHER_WINDOW_TIP = "Done items from Action Items tables, or to-dos the current plan no longer holds.";

export function windowLabel(window: ProgressWindow): string {
  if (window === "other") return OTHER_WINDOW;
  return PLAN_PHASES.find((phase) => phase.id === window)?.label ?? OTHER_WINDOW;
}

export const NO_ESTIMATE = "No estimate";
export const NO_ESTIMATE_TIP = "This item showed no approved analyst estimate when it was marked Done.";
export const NOT_AVAILABLE_TIP = "This item's estimate read Not available* when it was marked Done.";
export const NO_SNAPSHOT_TIP = "The estimate was not saved when this item was marked Done.";

/** "$1.2K a month" */
export function rowEstimateText(mid: number): string {
  return `${formatMoneyShort(mid)} a month`;
}
