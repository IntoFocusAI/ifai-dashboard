/**
 * The display read (change alerts part 2 reads this; docs/change-alerts-spec.md section 5).
 *
 *   loadActiveChanges(client, { clientKey, staff })  ->  ActiveChangesRead
 *
 * clientKey is the set-aside key (clientProfile(key).setAsideKey: fmic, ledlenser). `client` is the
 * signed-in public-schema client (getPublicCanvasSupabase()); row-level security already limits a
 * client viewer to confirmed, non-shadow rows of their own client. During the trial
 * (CHANGE_ALERTS_CLIENT_VISIBLE false, lib/alerts/config.ts) `changes` is empty for everyone and
 * staff see the trial's alerts under `staff`.
 *
 * Active: a confirmed change within 7 days of confirmation; for staff also a change still confirming.
 * Each change carries its figure's daily line (last 30 saved days, backfill included) for the
 * card's marker. Dollars are a month, mid, labeled analyst estimate.
 */

import { CHANGE_ALERTS_CLIENT_VISIBLE } from "./config";
import { alertFromRow, type ChangeAlertRow } from "./rows";
import { BUY_BOX_FIGURE, CHANGE_ALERT_RULES, PHASE1_FIGURE, ruleText, STOCK_FIGURE } from "./rules";
import type { ActiveChange, ActiveChangesRead, ChangeAlert, DailyPoint, FigureKey } from "./types";

const DAY_MS = 86_400_000;
export const SERIES_DAYS = 30;

/** Draft labels; Brian Magazu owns the wording. */
export const FIGURE_LABELS: Partial<Record<FigureKey, string>> = {
  [BUY_BOX_FIGURE]: "Buy Box held back on Amazon",
  [STOCK_FIGURE]: "Out of stock on Amazon",
  [PHASE1_FIGURE]: "Phase 1 lift",
};

type Result<T> = PromiseLike<{ data: T | null; error: { message: string } | null }>;

/** Enough of supabase-js for the two reads. */
export type ActiveChangesClient = {
  from: (table: string) => {
    select: (columns: string) => {
      eq: (column: string, value: string) => {
        in: (column: string, values: string[]) => {
          gte: (column: string, value: string) => {
            order: (column: string, options?: { ascending?: boolean }) => Result<unknown[]>;
          };
        };
      };
    };
  };
};

const ALERT_COLUMNS =
  "id,client_key,figure_key,change_at,base_day,change_window,kind,direction,before,after,delta,listing_delta,listings,status,confirmed_at,ended_at,slack_ts,shadow,opened_by,notes";

/** Pure: an alert row as the display reads it. */
export function toActiveChange(a: ChangeAlert, series: DailyPoint[]): ActiveChange {
  const dollars = a.kind === "dollars";
  return {
    id: a.id ?? `${a.figureKey}|${a.changeAt}`,
    figureKey: a.figureKey,
    label: FIGURE_LABELS[a.figureKey] ?? a.figureKey,
    direction: a.direction,
    window: a.window,
    kind: a.kind,
    status: a.status === "confirmed" ? "confirmed" : "confirming",
    count: a.figureKey === STOCK_FIGURE ? (a.listingDelta ?? null) : a.listings.length || null,
    monthlyDollars: dollars ? a.delta : null,
    dollarLabel: "analyst estimate",
    before: a.before,
    after: a.after,
    delta: a.delta,
    changeDay: (a.figureKey === STOCK_FIGURE && typeof a.notes.day === "string" ? a.notes.day : a.changeAt).slice(0, 10),
    changeAt: a.changeAt,
    confirmedAt: a.confirmedAt,
    expiresAt: a.confirmedAt ? new Date(Date.parse(a.confirmedAt) + CHANGE_ALERT_RULES.activeDays * DAY_MS).toISOString() : null,
    listings: a.listings,
    series,
    rule: ruleText(a),
  };
}

/** Losses before gains; dollar changes by monthly dollars, then points changes by points (spec 5.1). */
export function rankChanges(changes: ActiveChange[]): ActiveChange[] {
  const score = (c: ActiveChange) => (c.direction === "loss" ? 0 : 2) + (c.monthlyDollars != null ? 0 : 1);
  return [...changes].sort((a, b) => score(a) - score(b) || Math.abs(b.monthlyDollars ?? b.delta) - Math.abs(a.monthlyDollars ?? a.delta));
}

/** Pure: which alerts are active now, split by who may see them. */
export function activeSplit(alerts: readonly ChangeAlert[], now: Date, opts: { staff: boolean; clientVisible: boolean }) {
  const live = (a: ChangeAlert) => a.status === "confirmed" && a.confirmedAt != null && Date.parse(a.confirmedAt) + CHANGE_ALERT_RULES.activeDays * DAY_MS > now.getTime();
  const confirmed = alerts.filter(live);
  return {
    client: opts.clientVisible ? confirmed.filter((a) => !a.shadow) : [],
    staffConfirmed: opts.staff ? confirmed : null,
    staffConfirming: opts.staff ? alerts.filter((a) => a.status === "confirming") : null,
  };
}

export async function loadActiveChanges(client: ActiveChangesClient, opts: { clientKey: string; staff: boolean; now?: Date }): Promise<ActiveChangesRead> {
  const now = opts.now ?? new Date();
  const since = new Date(now.getTime() - (CHANGE_ALERT_RULES.activeDays + 7) * DAY_MS).toISOString();
  try {
    const alerts = await client.from("canvas_change_alerts").select(ALERT_COLUMNS).eq("client_key", opts.clientKey).in("status", ["confirming", "confirmed"]).gte("change_at", since).order("change_at", { ascending: true });
    if (alerts.error) return { phase: "error", message: alerts.error.message };
    const rows = ((alerts.data ?? []) as ChangeAlertRow[]).map(alertFromRow);
    const split = activeSplit(rows, now, { staff: opts.staff, clientVisible: CHANGE_ALERTS_CLIENT_VISIBLE });
    const used = [...split.client, ...(split.staffConfirmed ?? []), ...(split.staffConfirming ?? [])];
    const keys = [...new Set(used.map((a) => a.figureKey))];
    const series = new Map<string, DailyPoint[]>();
    if (keys.length) {
      const from = new Date(now.getTime() - SERIES_DAYS * DAY_MS).toISOString().slice(0, 10);
      const figures = await client.from("canvas_daily_figures").select("day,figure_key,value,display,rebuilt").eq("client_key", opts.clientKey).in("figure_key", keys).gte("day", from).order("day", { ascending: true });
      if (figures.error) return { phase: "error", message: figures.error.message };
      for (const f of (figures.data ?? []) as Array<{ day: string; figure_key: string; value: number | string | null; display: string | null; rebuilt: boolean }>) {
        const list = series.get(f.figure_key) ?? [];
        list.push({ day: f.day, value: f.value == null ? null : Number(f.value), display: f.display, rebuilt: f.rebuilt });
        series.set(f.figure_key, list);
      }
    }
    const view = (list: ChangeAlert[]) => rankChanges(list.map((a) => toActiveChange(a, series.get(a.figureKey) ?? [])));
    return {
      phase: "ready",
      clientVisible: CHANGE_ALERTS_CLIENT_VISIBLE,
      changes: view(split.client),
      staff: opts.staff ? { confirmed: view(split.staffConfirmed ?? []), confirming: view(split.staffConfirming ?? []) } : null,
    };
  } catch (error) {
    return { phase: "error", message: error instanceof Error ? error.message : String(error) };
  }
}
