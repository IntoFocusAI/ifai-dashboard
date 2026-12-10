/**
 * Change alerts (docs/change-alerts-spec.md; Brian Magazu's answers, 10 Dec 2026, decision 254).
 * Shared types for the daily save, the alert rules, the Slack notes and the display read.
 *
 * Keep these shapes stable: the display worker (part 2) reads ActiveChange and ActiveChangesRead.
 * Add optional fields rather than renaming or removing.
 */

import type { EstimateLineId } from "@/lib/estimates/types";

/**
 * One saved figure's key:
 *   line:<EstimateLineId>            a dollar line or rollup from lib/estimates ("line:buy_box", "line:phase_1")
 *   story:<StoryFigureKey>           a story figure ("story:retail-out-of-stock-now")
 *   hero:<name>                      a map hero figure ("hero:buy-box-withheld")
 */
export type FigureKey = `line:${EstimateLineId}` | `story:${string}` | `hero:${string}`;

/** One row of public.canvas_daily_figures: a figure as the screen computes it on one UTC day. */
export type DailyFigure = {
  /** The set-aside key (fmic, ledlenser), as canvas_score_snapshots uses. */
  clientKey: string;
  /** UTC day of the save, YYYY-MM-DD. */
  day: string;
  figureKey: FigureKey;
  /** The number behind the figure: a share in points, a count, or a yearly dollar mid. Null when Not available*. */
  value: number | null;
  /** As shown: "$205K*", "9.4%", "92 of 1,223". */
  display: string | null;
  n: number | null;
  m: number | null;
  /** Dollar figures only, a year. */
  low: number | null;
  mid: number | null;
  high: number | null;
  /** The asterisk. */
  partial: boolean;
  dataAsOf: string | null;
  commitSha: string | null;
  inputs: Record<string, unknown>;
  /** True when the backfill rebuilt the row from history at today's rates. */
  rebuilt?: boolean;
};

/**
 * A listing's state for a line. buy_box: withheld, present, no_active_offer, not_checked.
 * out_of_stock: out_of_stock. Other lines: flagged. "new" never appears in a save: a listing missing
 * from the earlier save is new, and a new listing is never a change.
 */
export type ListingState = "withheld" | "present" | "no_active_offer" | "not_checked" | "out_of_stock" | "flagged";

/** One row of public.canvas_daily_listing_lines. */
export type DailyListingLine = {
  clientKey: string;
  day: string;
  asin: string;
  lineId: EstimateLineId;
  title: string | null;
  state: ListingState | null;
  /** The start of the current state, from the Buy Box history, when known. */
  stateSince: string | null;
  /** True when the line counts today (line 2: after the 24-hour rule). */
  counted: boolean;
  /** A year, from the app's own line function. Null when the listing is Not available* or not in the line. */
  low: number | null;
  mid: number | null;
  high: number | null;
  /** Line 2 only: the listing's yearly Buy Box value if it were withheld today (lib/estimates/buy-box.ts). */
  ifWithheldMid: number | null;
  /** smartscout_30, smartscout_365, estimated, none. */
  rateSource: string | null;
};

export type AlertStatus = "confirming" | "confirmed" | "reversed" | "expired";
export type AlertWindow = "1d" | "7d";
export type AlertKind = "dollars" | "points" | "count";
/** Only losses alert and lead (spec 2.3). Gains are saved for the "New" tag and never sent to Slack. */
export type AlertDirection = "loss" | "gain";

/** One listing inside an alert. */
export type AlertListing = {
  asin: string;
  title: string | null;
  before: string | null;
  after: string | null;
  /** A month, mid, analyst estimate. Line 2: if_withheld_mid / 12. */
  monthly: number | null;
  /** When the listing was first seen in its new state. Confirmation counts 24 hours from here. */
  since: string | null;
};

/** One row of public.canvas_change_alerts. */
export type ChangeAlert = {
  id?: string;
  clientKey: string;
  figureKey: FigureKey;
  /** The first reading that showed the change. */
  changeAt: string;
  /** The saved day the change is measured from. */
  baseDay: string | null;
  window: AlertWindow;
  kind: AlertKind;
  direction: AlertDirection;
  /** Dollars: a month, mid. Points: the share in points. */
  before: number | null;
  after: number | null;
  /** Dollars: a month (analyst estimate). Points: share points. */
  delta: number;
  /** Listings that moved (count = listings.length when the figure is per listing). */
  listings: AlertListing[];
  /** The change in listings for a count figure (stock): after minus before. */
  listingDelta?: number | null;
  status: AlertStatus;
  confirmedAt: string | null;
  endedAt: string | null;
  slackTs: string | null;
  /** True during the trial (decision 254, answer 5): Slack only, never on a client screen. */
  shadow: boolean;
  /** opened_by: "hourly" (the database check) or "daily" (the save job). */
  openedBy: "hourly" | "daily";
  notes: Record<string, unknown>;
};

/** One daily point of a figure, for the change card's line and marker. */
export type DailyPoint = { day: string; value: number | null; display: string | null; rebuilt: boolean };

/**
 * The display read's contract (lib/alerts/active-changes.ts). One active change: a confirmed alert
 * within 7 days of confirmation, or for staff a change still confirming.
 */
export type ActiveChange = {
  id: string;
  figureKey: FigureKey;
  /** The figure's own label, draft wording: "Buy Box withheld", "Out of stock on Amazon". */
  label: string;
  direction: AlertDirection;
  window: AlertWindow;
  kind: AlertKind;
  status: "confirming" | "confirmed";
  /** Listings in the change (line 2: listings withheld; stock: the rise in out-of-stock listings). Null when the figure has no count. */
  count: number | null;
  /** A month, mid, analyst estimate. Null for a points figure. */
  monthlyDollars: number | null;
  /** Always shown with a dollar figure. */
  dollarLabel: "analyst estimate";
  /** Points figures: before and after in points; dollar figures: a month. */
  before: number | null;
  after: number | null;
  delta: number;
  /** UTC day of the change, YYYY-MM-DD: where the chart marker goes. */
  changeDay: string;
  changeAt: string;
  confirmedAt: string | null;
  /** confirmedAt + 7 days: the headline and the tag return to normal after it. */
  expiresAt: string | null;
  listings: AlertListing[];
  /** The figure's daily line (last 30 saved days, backfill included), oldest first. */
  series: DailyPoint[];
  /** Plain-language rule for the headline tooltip (draft). */
  rule: string;
};

export type ActiveChangesRead =
  | {
      phase: "ready";
      /** False during the trial: `changes` is then empty for every client view. */
      clientVisible: boolean;
      /** Confirmed changes the client may see, largest monthly dollar first, then by points. */
      changes: ActiveChange[];
      /** Staff only: confirmed changes during the trial, and changes still confirming. Null for a client viewer. */
      staff: { confirmed: ActiveChange[]; confirming: ActiveChange[] } | null;
    }
  | { phase: "error"; message: string };
