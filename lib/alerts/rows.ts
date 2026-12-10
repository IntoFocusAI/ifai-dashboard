/**
 * Database rows for the change alert tables (supabase/migrations/20261210211011_change_alerts.sql)
 * and the SQL the daily job sends through psql. Pure.
 */

import type { AlertListing, ChangeAlert, DailyFigure, DailyListingLine, FigureKey } from "./types";

/** public.canvas_change_alerts as PostgREST and the read function return it. */
export type ChangeAlertRow = {
  id: string;
  client_key: string;
  figure_key: string;
  change_at: string;
  base_day: string | null;
  change_window: string;
  kind: string;
  direction: string;
  before: number | string | null;
  after: number | string | null;
  delta: number | string;
  listing_delta: number | string | null;
  listings: AlertListing[] | null;
  status: string;
  confirmed_at: string | null;
  ended_at: string | null;
  slack_ts: string | null;
  shadow: boolean;
  opened_by: string;
  notes: Record<string, unknown> | null;
};

const num = (v: number | string | null | undefined): number | null => (v == null || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);

export function alertFromRow(r: ChangeAlertRow): ChangeAlert {
  return {
    id: r.id,
    clientKey: r.client_key,
    figureKey: r.figure_key as FigureKey,
    changeAt: new Date(r.change_at).toISOString(),
    baseDay: r.base_day,
    window: r.change_window === "7d" ? "7d" : "1d",
    kind: r.kind as ChangeAlert["kind"],
    direction: r.direction === "gain" ? "gain" : "loss",
    before: num(r.before),
    after: num(r.after),
    delta: num(r.delta) ?? 0,
    listingDelta: num(r.listing_delta),
    listings: Array.isArray(r.listings) ? r.listings : [],
    status: r.status as ChangeAlert["status"],
    confirmedAt: r.confirmed_at ? new Date(r.confirmed_at).toISOString() : null,
    endedAt: r.ended_at ? new Date(r.ended_at).toISOString() : null,
    slackTs: r.slack_ts,
    shadow: r.shadow,
    openedBy: r.opened_by === "hourly" ? "hourly" : "daily",
    notes: r.notes ?? {},
  };
}

/** The jsonb canvas_change_alert_upsert takes. */
export function alertToJson(a: ChangeAlert): Record<string, unknown> {
  return {
    client_key: a.clientKey,
    figure_key: a.figureKey,
    change_at: a.changeAt,
    base_day: a.baseDay,
    change_window: a.window,
    kind: a.kind,
    direction: a.direction,
    before: a.before,
    after: a.after,
    delta: a.delta,
    listing_delta: a.listingDelta ?? null,
    listings: a.listings,
    status: a.status,
    confirmed_at: a.confirmedAt,
    ended_at: a.endedAt,
    slack_ts: a.slackTs,
    shadow: a.shadow,
    opened_by: a.openedBy,
    notes: a.notes,
  };
}

export function figureToJson(f: DailyFigure): Record<string, unknown> {
  return {
    figure_key: f.figureKey,
    value: f.value,
    display: f.display,
    n: f.n,
    m: f.m,
    low: f.low,
    mid: f.mid,
    high: f.high,
    partial: f.partial,
    data_as_of: f.dataAsOf,
    commit_sha: f.commitSha,
    inputs: f.inputs,
  };
}

const r2 = (v: number | null) => (v == null ? null : Math.round(v * 100) / 100);

export function lineToJson(l: DailyListingLine): Record<string, unknown> {
  return {
    asin: l.asin,
    line_id: l.lineId,
    title: l.title,
    state: l.state,
    state_since: l.stateSince,
    counted: l.counted,
    low: r2(l.low),
    mid: r2(l.mid),
    high: r2(l.high),
    if_withheld_mid: r2(l.ifWithheldMid),
    rate_source: l.rateSource,
  };
}

/** A SQL string literal (standard_conforming_strings on): single quotes doubled. */
export function sqlText(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

/** One day's save for one client: figures and listing lines in a single function call. */
export function dailySaveSql(clientKey: string, day: string, figures: readonly DailyFigure[], lines: readonly DailyListingLine[], rebuilt = false): string {
  return `select public.canvas_daily_save(${sqlText(clientKey)}, ${sqlText(day)}::date, ${sqlText(JSON.stringify(figures.map(figureToJson)))}::jsonb, ${sqlText(JSON.stringify(lines.map(lineToJson)))}::jsonb, ${rebuilt});`;
}

export function alertUpsertSql(a: ChangeAlert): string {
  return `select public.canvas_change_alert_upsert(${sqlText(JSON.stringify(alertToJson(a)))}::jsonb);`;
}

/** The alerts that may still be open, for the writer login (it has no table access): JSON, one array. */
export function recentAlertsSql(clientKey: string, since: string): string {
  return `select coalesce(json_agg(a), '[]'::json) from public.canvas_change_alerts_recent(${sqlText(clientKey)}, ${sqlText(since)}::timestamptz) a;`;
}

/** Notes posted today, for the Slack cap. */
export function postedTodaySql(clientKey: string): string {
  return `select public.canvas_change_alert_posted_today(${sqlText(clientKey)});`;
}

export function postLogSql(clientKey: string, kind: string, text: string, sent: boolean, alertKey: { figureKey: string; changeAt: string } | null): string {
  return `select public.canvas_change_alert_post_log(${sqlText(clientKey)}, ${sqlText(kind)}, ${sqlText(text)}, ${sent}, ${alertKey ? sqlText(alertKey.figureKey) : "null"}, ${alertKey ? `${sqlText(alertKey.changeAt)}::timestamptz` : "null"});`;
}
