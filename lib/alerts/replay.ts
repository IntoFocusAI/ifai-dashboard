/**
 * The backfill and the replay (docs/change-alerts-spec.md 4.3). Pure.
 *
 *   rebuildBuyBoxDay   one past day's line 2 listing rows and figure, from the Buy Box history: each
 *                      listing's state at the save time, line 2's own 24-hour rule (withheldPersistence)
 *                      and today's rates (if_withheld_mid). The rows are marked rebuilt; the tooltip
 *                      says history before the first save uses today's rates.
 *   replayChecks       runs the same checks (lib/alerts/check.ts) hour by hour over that history, to
 *                      show what would have fired: the dry run's report.
 */

import { BUY_BOX_HISTORY_LOOKBACK_DAYS, withheldPersistence } from "@/lib/estimates/buy-box-withheld";
import { formatMoneyShort } from "@/lib/fender-canvas/format";
import { alertKey, runChecks, type SavedDay } from "./check";
import { addDays, BUY_BOX_FIGURE, CHANGE_ALERT_RULES, STOCK_FIGURE, type ListingReading, type SavedBuyBox, type StockPoint } from "./rules";
import { digestFor, longestQuietRun, notesFor } from "./slack";
import { readingState } from "./snapshot";
import type { ChangeAlert, DailyFigure, DailyListingLine } from "./types";

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

/** The daily save's time of day, UTC (pg_cron dispatches at 15:17). */
export const SAVE_HOUR_UTC = 15;
export const SAVE_MINUTE_UTC = 17;
/** The hourly check's minute. */
export const HOURLY_MINUTE = 7;

/** One Buy Box history row: the listing's Featured Offer reading from `at` on. */
export type HistoryRow = { asin: string; at: string; state: string | null; checkedAt: string | null; lastError: string | null };

export type Timeline = Map<string, Array<{ t: number; row: HistoryRow }>>;

export function timeline(rows: readonly HistoryRow[]): Timeline {
  const out: Timeline = new Map();
  for (const row of rows) {
    const t = Date.parse(row.at);
    if (!row.asin || !Number.isFinite(t)) continue;
    const list = out.get(row.asin) ?? [];
    list.push({ t, row });
    out.set(row.asin, list);
  }
  for (const list of out.values()) list.sort((a, b) => a.t - b.t);
  return out;
}

/** Each listing's reading as it stood at `at`. A listing with no history row by then has no reading. */
export function readingsAt(tl: Timeline, at: Date, titles: ReadonlyMap<string, string | null>): ListingReading[] {
  const out: ListingReading[] = [];
  const t = at.getTime();
  for (const [asin, list] of tl) {
    let hit: HistoryRow | null = null;
    for (const e of list) {
      if (e.t > t) break;
      if (e.row.state != null && e.row.state !== "") hit = e.row;
    }
    if (!hit) continue;
    out.push({ asin, title: titles.get(asin) ?? null, state: hit.state, checkedAt: hit.checkedAt ?? hit.at, lastError: hit.lastError });
  }
  return out;
}

export const saveTime = (day: string) => new Date(`${day}T${String(SAVE_HOUR_UTC).padStart(2, "0")}:${String(SAVE_MINUTE_UTC).padStart(2, "0")}:00Z`);

/** One past day's line 2 rows and figure, at today's rates. */
export function rebuildBuyBoxDay(
  clientKey: string,
  day: string,
  tl: Timeline,
  ifWithheld: ReadonlyMap<string, { mid: number | null; rateSource: string }>,
  titles: ReadonlyMap<string, string | null>,
): { lines: DailyListingLine[]; figures: DailyFigure[]; saved: SavedDay } {
  const at = saveTime(day);
  const readings = readingsAt(tl, at, titles);
  const withheld = readings.filter((r) => r.state === "withheld").map((r) => r.asin);
  const start = new Date(at.getTime() - BUY_BOX_HISTORY_LOOKBACK_DAYS * DAY_MS);
  const history = withheld.flatMap((asin) => (tl.get(asin) ?? []).filter((e) => e.t >= start.getTime()).map((e) => ({ asin, at: e.row.at, state: e.row.state })));
  const persisted = withheldPersistence(withheld, history, at, start);
  const lines: DailyListingLine[] = [];
  let mid = 0;
  for (const r of readings) {
    const w = ifWithheld.get(r.asin);
    if (!w) continue; // not in today's catalog: no price, and no save holds it
    const p = persisted.get(r.asin);
    const counted = r.state === "withheld" && Boolean(p?.persisted) && w.mid != null;
    if (counted) mid += w.mid!;
    lines.push({
      clientKey,
      day,
      asin: r.asin,
      lineId: "buy_box",
      title: r.title,
      state: readingState(r.state),
      stateSince: p?.since ?? null,
      counted,
      low: null,
      mid: counted ? w.mid : null,
      high: null,
      ifWithheldMid: w.mid,
      rateSource: w.rateSource,
    });
  }
  const figure: DailyFigure = {
    clientKey,
    day,
    figureKey: BUY_BOX_FIGURE,
    value: mid,
    display: formatMoneyShort(mid),
    n: lines.filter((l) => l.counted).length,
    m: lines.filter((l) => l.state === "withheld").length,
    low: null,
    mid,
    high: null,
    partial: false,
    dataAsOf: at.toISOString(),
    commitSha: null,
    inputs: { rebuilt: "Buy Box history at today's rates" },
    rebuilt: true,
  };
  const saved: SavedDay = { day, buyBox: new Map(lines.map((l) => [l.asin, l as SavedBuyBox])) };
  return { lines, figures: [figure], saved };
}

/** One past day's stock figure from the card's line (story:retail-out-of-stock-now), rebuilt. */
export function rebuildStockFigure(clientKey: string, point: StockPoint): DailyFigure {
  return {
    clientKey,
    day: point.day,
    figureKey: STOCK_FIGURE,
    value: point.share,
    display: point.share >= 10 ? `${Math.round(point.share)}%` : `${point.share.toFixed(1)}%`,
    n: point.count,
    m: point.population,
    low: null,
    mid: null,
    high: null,
    partial: false,
    dataAsOf: null,
    commitSha: null,
    inputs: { rebuilt: "Keepa daily stretches, today's monitored base" },
    rebuilt: true,
  };
}

export type ReplayEvent = { at: string; kind: "opened" | "confirmed" | "reversed" | "not_reread" | "expired" | "collector_quiet"; alert: ChangeAlert | null; note?: string };

/** A Slack note the replay would have posted under the rule of 10 Dec 2026 (lib/alerts/slack.ts). */
export type ReplayPost = { at: string; kind: "confirmed" | "grew" | "digest"; text: string };

/**
 * Runs the checks over [from, to): the daily check at each day's save time and the hourly check at
 * :07 every hour, against saves rebuilt from history. The stock line is today's Keepa stretches.
 */
export function replayChecks(input: {
  clientKey: string;
  from: string;
  to: Date;
  tl: Timeline;
  saves: ReadonlyMap<string, SavedDay>;
  stock: readonly StockPoint[] | null;
  titles: ReadonlyMap<string, string | null>;
  brand?: string;
}): { events: ReplayEvent[]; posts: ReplayPost[]; oldQuietNotes: number; alerts: ChangeAlert[]; hours: number; quietHours: number } {
  const brand = input.brand ?? "Client";
  const alerts = new Map<string, ChangeAlert>();
  const events: ReplayEvent[] = [];
  const posts: ReplayPost[] = [];
  const postedByDay = new Map<string, number>();
  const quietLog: Array<{ t: number; read: number; total: number }> = [];
  let lastOldQuietNote = -Infinity;
  let oldQuietNotes = 0;
  let quiet = false;
  let hours = 0;
  let quietHours = 0;
  const start = Date.parse(`${input.from}T00:00:00Z`);
  for (let t = start + HOURLY_MINUTE * 60_000; t < input.to.getTime(); t += HOUR_MS) {
    const now = new Date(t);
    const day = now.toISOString().slice(0, 10);
    const isSaveHour = now.getUTCHours() === SAVE_HOUR_UTC;
    // The base is the latest save before now; the daily run sits right after today's save.
    const savedBefore = [...input.saves.keys()].filter((d) => saveTime(d).getTime() <= t).sort();
    const latest = savedBefore.length ? input.saves.get(savedBefore[savedBefore.length - 1]!)! : null;
    const yesterday = input.saves.get(addDays(day, -1)) ?? null;
    const readings = readingsAt(input.tl, now, input.titles);
    const recent = [...alerts.values()].filter((a) => Date.parse(a.changeAt) >= t - 14 * DAY_MS || a.status === "confirming" || a.status === "confirmed");
    const daily = isSaveHour && input.saves.has(day);
    const result = runChecks(
      daily
        ? { clientKey: input.clientKey, now, shadow: true, readings, base: yesterday, today: input.saves.get(day)!, weekAgo: input.saves.get(addDays(day, -7)) ?? null, stock: input.stock, runDay: day, recent, postedToday: postedByDay.get(day) ?? 0 }
        : { clientKey: input.clientKey, now, shadow: true, readings, base: latest, recent, postedToday: postedByDay.get(day) ?? 0 },
      daily ? "daily" : "hourly",
    );
    for (const a of result.upserts) alerts.set(alertKey(a), a);
    const iso = now.toISOString();
    for (const note of notesFor(brand, result.posts)) {
      posts.push({ at: iso, kind: note.kind, text: note.text });
      postedByDay.set(day, (postedByDay.get(day) ?? 0) + 1);
    }
    // A quiet check is logged, never posted; the digest counts the last 24 hours of them.
    if (result.collector.quiet) {
      quietLog.push({ t, read: result.collector.read, total: result.collector.total });
      // The earlier rule's own collector note, at most once in 24 hours: counted for comparison only.
      if (t - lastOldQuietNote >= DAY_MS) {
        oldQuietNotes += 1;
        lastOldQuietNote = t;
      }
    }
    if (now.getUTCHours() === CHANGE_ALERT_RULES.digestHourUtc) {
      const window = quietLog.filter((q) => q.t > t - DAY_MS);
      const quietChecks = window.length ? { longestRun: longestQuietRun(window.map((q) => q.t)), latest: window[window.length - 1]! } : null;
      const digest = digestFor(brand, [...alerts.values()], now, quietChecks, true);
      if (digest) posts.push({ at: iso, kind: "digest", text: digest });
    }
    for (const a of result.opened) events.push({ at: iso, kind: "opened", alert: a });
    for (const a of result.confirmed) events.push({ at: iso, kind: "confirmed", alert: a });
    for (const a of result.reversed) events.push({ at: iso, kind: "reversed", alert: a });
    for (const a of result.notReread) events.push({ at: iso, kind: "not_reread", alert: a });
    if (result.collector.quiet && !quiet) events.push({ at: iso, kind: "collector_quiet", alert: null, note: `${result.collector.read} of ${result.collector.total} read in 26 hours` });
    quiet = result.collector.quiet;
    hours += 1;
    if (quiet) quietHours += 1;
  }
  return { events, posts, oldQuietNotes, alerts: [...alerts.values()].sort((a, b) => a.changeAt.localeCompare(b.changeAt)), hours, quietHours };
}
