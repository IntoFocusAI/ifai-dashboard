/**
 * Change alert rules (docs/change-alerts-spec.md sections 2 and 3; Brian Magazu's answers, 10 Dec
 * 2026, decision 254). Pure: no reads, no writes, no client names (X-35).
 *
 *   Buy Box withheld (line 2)  $5K a month or more in a day, or $10K a month or more over 7 days,
 *                              from listings whose state changed, counted after 24 hours
 *   Out of stock now           2 points or more and 5 listings or more in a day, or 3 points or
 *                              more over 7 days, complete Keepa days only
 *   Phase 1 rollup             $10K a month or more from listing state changes only (spec 9.3),
 *                              and only when no line alert explains it (the "rollup only" headline)
 *
 * Only losses alert. Gains are kept as alert rows for the "New" tag and never go to Slack.
 *
 * Slack (Brian Magazu, 10 Dec 2026): #operations hears only when a change is confirmed, again only
 * when a confirmed change has grown by $5K a month or more since its last note, and in one daily
 * digest per client (still confirming, reversed, not re-read, past the cap, collector quiet). A change
 * that opens posts nothing.
 * The hourly database check (supabase/migrations/*_change_alerts.sql, canvas_change_alerts_hourly)
 * applies the Buy Box day rule, the 24-hour confirmation and the collector guard with the same
 * numbers; scripts/change-alerts.test.ts keeps them equal.
 */

import { BUY_BOX_WITHHELD_HOURS } from "@/lib/estimates/benchmarks";
import type { EstimateLineId } from "@/lib/estimates/types";
import type { AlertDirection, AlertListing, AlertWindow, ChangeAlert, DailyListingLine, FigureKey } from "./types";

export const CHANGE_ALERT_RULES = {
  /** Buy Box withheld added in one day, a month, mid. */
  buyBoxDayMonthlyUsd: 5_000,
  /** Buy Box withheld added over 7 days, a month, mid. */
  buyBoxWeekMonthlyUsd: 10_000,
  /** Phase 1 moved by listing state changes, a month, mid. */
  rollupMonthlyUsd: 10_000,
  /** Out of stock now: a rise in one day of at least this many points ... */
  stockDayPoints: 2,
  /** ... and at least this many listings. */
  stockDayListings: 5,
  /** Out of stock now: a rise over 7 days. */
  stockWeekPoints: 3,
  /** A change shows to the client only once a reading this many hours later still shows it. */
  confirmHours: BUY_BOX_WITHHELD_HOURS,
  /** A listing not re-read this many hours after the change is flagged "not re-read" in Slack. */
  notRereadHours: 30,
  /** A confirmed change leads for this many days, then expires. */
  activeDays: 7,
  /** One alert per client, figure and direction in this many days, unless a larger one replaces it. */
  figureCooldownDays: 7,
  /** Collector guard: listings read within this many hours ... */
  collectorFreshHours: 26,
  /** ... must be at least this share of the monitored listings, or no new Buy Box alert opens. */
  collectorMinShare: 0.9,
  /** Slack: at most this many confirmed or grew notes per client per UTC day; the rest wait for the digest. */
  slackMaxNewPerClientDay: 5,
  /** Slack: a confirmed change posts again ("grew") only when it is this much larger, a month, than at its last note. */
  growthMonthlyUsd: 5_000,
  /** Slack: the daily digest goes out in the hourly check at this UTC hour, the first after the 15:17 daily save. */
  digestHourUtc: 16,
  /** Slack digest: the collector line appears only after this many quiet hourly checks in a row (an outage of about this many hours). */
  collectorQuietRunChecks: 3,
  /** Two quiet checks count as in a row when no more than this many minutes apart (the hourly check runs about 60 apart). */
  collectorRunGapMinutes: 90,
} as const;

/** The figures that alert. */
export const BUY_BOX_FIGURE: FigureKey = "line:buy_box";
export const PHASE1_FIGURE: FigureKey = "line:phase_1";
export const STOCK_FIGURE: FigureKey = "story:retail-out-of-stock-now";
export const WITHHELD_SHARE_FIGURE: FigureKey = "hero:buy-box-withheld";

/** Phase 1's lines (lib/estimates/rollup.ts estimateListingLines). */
export const PHASE1_LINES: readonly EstimateLineId[] = ["out_of_stock", "buy_box", "splintered", "missing_specs", "miscategorized", "aplus", "amazon_bullets"];

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

export const toMonthly = (yearly: number | null | undefined): number | null => (yearly == null || !Number.isFinite(yearly) ? null : yearly / 12);

export function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

export function utcDay(at: Date | string): string {
  return (typeof at === "string" ? new Date(at) : at).toISOString().slice(0, 10);
}

const sumMonthly = (listings: readonly AlertListing[]) => listings.reduce((s, l) => s + (l.monthly ?? 0), 0);
const round2 = (n: number) => Math.round(n * 100) / 100;

function alert(base: Omit<ChangeAlert, "status" | "confirmedAt" | "endedAt" | "slackTs" | "notes"> & Partial<Pick<ChangeAlert, "status" | "confirmedAt" | "notes">>): ChangeAlert {
  return { status: "confirming", confirmedAt: null, endedAt: null, slackTs: null, notes: {}, ...base };
}

// ---------------------------------------------------------------------------------------------
// Readings and the collector guard
// ---------------------------------------------------------------------------------------------

/** One listing's latest Featured Offer reading (canvas_retail_listings). */
export type ListingReading = {
  asin: string;
  title: string | null;
  state: string | null;
  checkedAt: string | null;
  lastError: string | null;
};

export type CollectorHealth = { quiet: boolean; read: number; total: number; share: number | null };

/**
 * Spec section 8: if fewer than 90% of monitored listings were read in the last 26 hours, the check
 * stops opening Buy Box alerts and posts one "collector quiet" note. A gap never confirms or reverses.
 */
export function collectorHealth(readings: readonly ListingReading[], now: Date, rules = CHANGE_ALERT_RULES): CollectorHealth {
  const total = readings.length;
  const since = now.getTime() - rules.collectorFreshHours * HOUR_MS;
  const read = readings.filter((r) => r.checkedAt != null && Date.parse(r.checkedAt) >= since).length;
  const share = total > 0 ? read / total : null;
  return { quiet: share == null || share < rules.collectorMinShare, read, total, share };
}

// ---------------------------------------------------------------------------------------------
// Buy Box withheld, one day
// ---------------------------------------------------------------------------------------------

/** A listing as the last save holds it (canvas_daily_listing_lines, line buy_box). */
export type SavedBuyBox = Pick<DailyListingLine, "asin" | "title" | "state" | "counted" | "mid" | "ifWithheldMid">;

/**
 * Listings withheld now whose last saved state was known and not withheld. A listing the last save
 * does not hold is new to monitoring and never a change (spec section 8). Priced at the saved
 * if_withheld_mid, a month.
 */
export function newlyWithheld(
  saved: ReadonlyMap<string, SavedBuyBox>,
  readings: readonly ListingReading[],
  sinceOf: (asin: string) => string,
): AlertListing[] {
  const out: AlertListing[] = [];
  for (const r of readings) {
    if (r.state !== "withheld") continue;
    const prior = saved.get(r.asin);
    if (!prior || prior.state == null || prior.state === "withheld") continue;
    out.push({ asin: r.asin, title: r.title ?? prior.title ?? null, before: prior.state, after: "withheld", monthly: toMonthly(prior.ifWithheldMid), since: sinceOf(r.asin) });
  }
  return out.sort((a, b) => (b.monthly ?? 0) - (a.monthly ?? 0));
}

/** The day rule: a confirming Buy Box alert when the newly withheld listings add $5K a month or more. */
export function buyBoxDayCandidate(
  clientKey: string,
  listings: readonly AlertListing[],
  at: Date,
  baseDay: string,
  opts: { shadow: boolean; openedBy: ChangeAlert["openedBy"] },
  rules = CHANGE_ALERT_RULES,
): ChangeAlert | null {
  const delta = sumMonthly(listings);
  if (listings.length === 0 || delta < rules.buyBoxDayMonthlyUsd) return null;
  return alert({
    clientKey,
    figureKey: BUY_BOX_FIGURE,
    changeAt: at.toISOString(),
    baseDay,
    window: "1d",
    kind: "dollars",
    direction: "loss",
    before: null,
    after: null,
    delta: round2(delta),
    listings: [...listings],
    shadow: opts.shadow,
    openedBy: opts.openedBy,
  });
}

/**
 * The 7-day rule: listings the app counts today (line 2 after its 24-hour rule) whose saved state
 * 7 days before was known and not withheld, at their line 2 value, a month. $10K or more fires,
 * already confirmed, since every listing in it has held for 24 hours.
 */
export function buyBoxWeekCandidate(
  clientKey: string,
  today: readonly SavedBuyBox[],
  weekAgo: ReadonlyMap<string, SavedBuyBox>,
  at: Date,
  baseDay: string,
  opts: { shadow: boolean },
  rules = CHANGE_ALERT_RULES,
): ChangeAlert | null {
  const listings: AlertListing[] = [];
  for (const l of today) {
    if (l.state !== "withheld" || !l.counted || l.mid == null) continue;
    const prior = weekAgo.get(l.asin);
    if (!prior || prior.state == null || prior.state === "withheld") continue;
    listings.push({ asin: l.asin, title: l.title, before: prior.state, after: "withheld", monthly: toMonthly(l.mid), since: null });
  }
  listings.sort((a, b) => (b.monthly ?? 0) - (a.monthly ?? 0));
  const delta = sumMonthly(listings);
  if (delta < rules.buyBoxWeekMonthlyUsd) return null;
  const now = at.toISOString();
  return alert({
    clientKey,
    figureKey: BUY_BOX_FIGURE,
    changeAt: now,
    baseDay,
    window: "7d",
    kind: "dollars",
    direction: "loss",
    before: null,
    after: null,
    delta: round2(delta),
    listings,
    status: "confirmed",
    confirmedAt: now,
    shadow: opts.shadow,
    openedBy: "daily",
  });
}

export type BuyBoxConfirmation = {
  status: "confirming" | "confirmed" | "reversed";
  held: AlertListing[];
  left: AlertListing[];
  waiting: AlertListing[];
  /** True when a listing still waiting has not been re-read 30 hours after its change. */
  notReread: boolean;
  /** Held listings, a month. */
  delta: number;
  /** Held and waiting listings, a month: the most the change can still confirm at. */
  possible: number;
};

/**
 * Spec 3.2: a listing is held once a reading at least 24 hours after its change still shows it
 * withheld with no read error. A listing that is no longer withheld has left the change: if it went
 * to no active offer, the stock rule decides (spec section 8). The alert is confirmed as soon as its
 * held listings reach the rule's dollars, and reversed once its held and waiting listings together
 * no longer can. While it waits, it shrinks to the listings still in it, so a stale change never
 * blocks a new one under the 7-day cap.
 * A collector gap leaves listings waiting: a gap never confirms or reverses anything.
 */
export function confirmBuyBox(a: Pick<ChangeAlert, "changeAt" | "listings" | "window">, readings: ReadonlyMap<string, ListingReading>, now: Date, rules = CHANGE_ALERT_RULES): BuyBoxConfirmation {
  const threshold = a.window === "7d" ? rules.buyBoxWeekMonthlyUsd : rules.buyBoxDayMonthlyUsd;
  const held: AlertListing[] = [];
  const left: AlertListing[] = [];
  const waiting: AlertListing[] = [];
  let notReread = false;
  for (const l of a.listings) {
    const since = Date.parse(l.since ?? a.changeAt);
    const r = readings.get(l.asin);
    const checked = r?.checkedAt ? Date.parse(r.checkedAt) : null;
    if (r && r.state != null && r.state !== "withheld" && checked != null && checked >= since) {
      left.push({ ...l, after: r.state });
      continue;
    }
    if (r && r.state === "withheld" && checked != null && checked >= since + rules.confirmHours * HOUR_MS && !(r.lastError ?? "").trim()) {
      held.push(l);
      continue;
    }
    waiting.push(l);
    if (now.getTime() - since >= rules.notRereadHours * HOUR_MS) notReread = true;
  }
  const delta = round2(sumMonthly(held));
  const possible = round2(delta + sumMonthly(waiting));
  const status = delta >= threshold ? "confirmed" : possible >= threshold ? "confirming" : "reversed";
  return { status, held, left, waiting, notReread, delta, possible };
}

// ---------------------------------------------------------------------------------------------
// Out of stock now (share points)
// ---------------------------------------------------------------------------------------------

/** One complete Keepa day of the stock card's line (lib/story/cards.ts stockTrend). */
export type StockPoint = { day: string; count: number; population: number; share: number };

/**
 * Keepa's newest days are partial (spec 1.3), so stock compares complete days only: yesterday
 * against the day before. The newest complete day is the day before the run, or the newest Keepa
 * day when that is older.
 */
export function completeStockDay(series: readonly StockPoint[], runDay: string): string | null {
  const yesterday = addDays(runDay, -1);
  const days = series.map((p) => p.day).filter((d) => d <= yesterday).sort();
  return days.length ? days[days.length - 1]! : null;
}

function stockMove(series: readonly StockPoint[], day: string, base: string, window: AlertWindow, rules = CHANGE_ALERT_RULES): { direction: AlertDirection; cur: StockPoint; prev: StockPoint } | null {
  const cur = series.find((p) => p.day === day);
  const prev = series.find((p) => p.day === base);
  if (!cur || !prev) return null;
  const dp = cur.share - prev.share;
  const dn = cur.count - prev.count;
  if (window === "1d") {
    if (dp >= rules.stockDayPoints && dn >= rules.stockDayListings) return { direction: "loss", cur, prev };
    if (dp <= -rules.stockDayPoints && dn <= -rules.stockDayListings) return { direction: "gain", cur, prev };
    return null;
  }
  if (dp >= rules.stockWeekPoints) return { direction: "loss", cur, prev };
  if (dp <= -rules.stockWeekPoints) return { direction: "gain", cur, prev };
  return null;
}

/** Stock candidates on the newest complete day: the 1-day and 7-day rules, both directions. Born confirming. */
export function stockCandidates(clientKey: string, series: readonly StockPoint[], runDay: string, at: Date, opts: { shadow: boolean }, rules = CHANGE_ALERT_RULES): ChangeAlert[] {
  const day = completeStockDay(series, runDay);
  if (!day) return [];
  const out: ChangeAlert[] = [];
  for (const window of ["1d", "7d"] as const) {
    const base = addDays(day, window === "1d" ? -1 : -7);
    const move = stockMove(series, day, base, window, rules);
    if (!move) continue;
    out.push(
      alert({
        clientKey,
        figureKey: STOCK_FIGURE,
        changeAt: at.toISOString(),
        baseDay: base,
        window,
        kind: "points",
        direction: move.direction,
        before: round2(move.prev.share),
        after: round2(move.cur.share),
        delta: round2(move.cur.share - move.prev.share),
        listingDelta: move.cur.count - move.prev.count,
        listings: [],
        shadow: opts.shadow,
        openedBy: "daily",
        notes: { day, beforeCount: move.prev.count, afterCount: move.cur.count, population: move.cur.population },
      }),
    );
  }
  return out;
}

/**
 * A stock change is confirmed when a newer complete day, compared with the same base day, still
 * passes the rule in the same direction; reversed when it does not. No newer day: still confirming.
 */
export function confirmStock(a: Pick<ChangeAlert, "baseDay" | "window" | "direction" | "notes">, series: readonly StockPoint[], runDay: string, rules = CHANGE_ALERT_RULES): "confirming" | "confirmed" | "reversed" {
  const measured = typeof a.notes.day === "string" ? a.notes.day : null;
  const day = completeStockDay(series, runDay);
  if (!measured || !day || !a.baseDay || day <= measured) return "confirming";
  const move = stockMove(series, day, a.baseDay, a.window, rules);
  return move && move.direction === a.direction ? "confirmed" : "reversed";
}

// ---------------------------------------------------------------------------------------------
// Rollups: the three-part split (spec 3.3)
// ---------------------------------------------------------------------------------------------

export type RollupSplit = {
  /** A month: listings that entered or left a counted line. Only this part alerts. */
  state: number;
  /** A month: the same listings in the same lines, priced on new inputs. Saved, never alerts. */
  repricing: number;
  /** True when a different commit computed the two saves. Saved, never alerts. */
  codeChanged: boolean;
  listings: AlertListing[];
};

const countedMid = (l: Pick<DailyListingLine, "counted" | "mid"> | undefined) => (l && l.counted && l.mid != null ? l.mid : 0);

/**
 * Phase 1's move between two saves, split by cause. A listing the earlier save does not hold (no
 * buy_box row: every monitored listing has one) is new and left out.
 */
export function splitPhase1(
  prior: readonly DailyListingLine[],
  today: readonly DailyListingLine[],
  commits: { prior: string | null; today: string | null } = { prior: null, today: null },
): RollupSplit {
  const key = (l: Pick<DailyListingLine, "asin" | "lineId">) => `${l.asin}|${l.lineId}`;
  const before = new Map(prior.filter((l) => PHASE1_LINES.includes(l.lineId)).map((l) => [key(l), l]));
  const after = new Map(today.filter((l) => PHASE1_LINES.includes(l.lineId)).map((l) => [key(l), l]));
  const known = new Set(prior.filter((l) => l.lineId === "buy_box").map((l) => l.asin));
  const byListing = new Map<string, AlertListing & { yearly: number }>();
  let state = 0;
  let repricing = 0;
  for (const k of new Set([...before.keys(), ...after.keys()])) {
    const b = before.get(k);
    const t = after.get(k);
    const asin = (t ?? b)!.asin;
    if (!known.has(asin)) continue;
    const diff = countedMid(t) - countedMid(b);
    if (diff === 0) continue;
    if (Boolean(b?.counted) !== Boolean(t?.counted)) {
      state += diff;
      const entry = byListing.get(asin) ?? { asin, title: t?.title ?? b?.title ?? null, before: null, after: null, monthly: 0, since: null, yearly: 0 };
      entry.yearly += diff;
      entry.monthly = entry.yearly / 12;
      byListing.set(asin, entry);
    } else repricing += diff;
  }
  const listings: AlertListing[] = [...byListing.values()]
    .map((l) => ({ asin: l.asin, title: l.title, before: l.before, after: l.after, since: l.since, monthly: round2(l.monthly ?? 0) }))
    .sort((a, b) => Math.abs(b.monthly ?? 0) - Math.abs(a.monthly ?? 0));
  return { state: round2(state / 12), repricing: round2(repricing / 12), codeChanged: Boolean(commits.prior && commits.today && commits.prior !== commits.today), listings };
}

/**
 * The rollup rule: Phase 1 moved by $10K a month or more from state changes. It alerts only when
 * no line alert for the client explains it (spec 5.1 "Rollup only (several lines)").
 */
export function rollupCandidate(
  clientKey: string,
  split: RollupSplit,
  window: AlertWindow,
  at: Date,
  baseDay: string,
  opts: { shadow: boolean; lineAlertActive: boolean },
  rules = CHANGE_ALERT_RULES,
): ChangeAlert | null {
  if (opts.lineAlertActive || Math.abs(split.state) < rules.rollupMonthlyUsd) return null;
  return alert({
    clientKey,
    figureKey: PHASE1_FIGURE,
    changeAt: at.toISOString(),
    baseDay,
    window,
    kind: "dollars",
    direction: split.state > 0 ? "loss" : "gain",
    before: null,
    after: null,
    delta: split.state,
    listings: split.listings,
    shadow: opts.shadow,
    openedBy: "daily",
    notes: { repricing: split.repricing, codeChanged: split.codeChanged },
  });
}

/** A rollup change is confirmed when the next save still shows the state part past the rule in the same direction. */
export function confirmRollup(a: Pick<ChangeAlert, "direction">, split: RollupSplit, rules = CHANGE_ALERT_RULES): "confirmed" | "reversed" {
  const passes = Math.abs(split.state) >= rules.rollupMonthlyUsd && (split.state > 0 ? "loss" : "gain") === a.direction;
  return passes ? "confirmed" : "reversed";
}

// ---------------------------------------------------------------------------------------------
// Caps and expiry (spec 3.4, section 6)
// ---------------------------------------------------------------------------------------------

const isOpen = (a: ChangeAlert) => a.status === "confirming" || a.status === "confirmed";
const sameSlot = (a: ChangeAlert, b: ChangeAlert) => a.clientKey === b.clientKey && a.figureKey === b.figureKey && a.direction === b.direction;

/**
 * One alert per client, figure and direction per 7 days. A larger change inside those 7 days
 * replaces the open one (the open one ends as expired, noting what replaced it), and listings it
 * shared keep their first-seen time so confirmation is not reset. Candidates in one run compete the
 * same way: the larger leads. A change made only of listings from a change that reversed in the
 * same 7 days does not open again.
 */
export function applyFigureCap(candidates: readonly ChangeAlert[], recent: readonly ChangeAlert[], now: Date, rules = CHANGE_ALERT_RULES): { open: ChangeAlert[]; replaced: ChangeAlert[] } {
  const best: ChangeAlert[] = [];
  for (const c of candidates) {
    const i = best.findIndex((b) => sameSlot(b, c));
    if (i < 0) best.push(c);
    else if (Math.abs(c.delta) > Math.abs(best[i]!.delta)) best[i] = c;
  }
  const since = now.getTime() - rules.figureCooldownDays * DAY_MS;
  const open: ChangeAlert[] = [];
  const replaced: ChangeAlert[] = [];
  for (const c of best) {
    const inSlot = recent.filter((r) => sameSlot(r, c) && Date.parse(r.changeAt) >= since);
    const existing = inSlot.filter(isOpen);
    if (existing.some((r) => Math.abs(r.delta) >= Math.abs(c.delta))) continue;
    // A listing that flaps (withheld, present, withheld) counts once (spec section 8): a change whose
    // listings all sat in a change that reversed in the last 7 days does not open again.
    if (c.listings.length > 0 && inSlot.some((r) => r.status === "reversed" && c.listings.every((l) => r.listings.some((x) => x.asin === l.asin)))) continue;
    const firstSeen = new Map(existing.flatMap((r) => r.listings.map((l) => [l.asin, l.since] as const)));
    open.push({ ...c, listings: c.listings.map((l) => (firstSeen.get(l.asin) ? { ...l, since: firstSeen.get(l.asin)! } : l)) });
    // A confirmed change keeps leading until the larger one is confirmed too (see supersede).
    for (const r of existing) {
      if (r.status === "confirmed" && c.status === "confirming") continue;
      replaced.push({ ...r, status: "expired", endedAt: now.toISOString(), notes: { ...r.notes, replacedBy: `${c.window} ${c.changeAt}` } });
    }
  }
  return { open, replaced };
}

/** When a change confirms, the smaller confirmed changes in its slot end: the larger one leads. */
export function supersede(confirmed: ChangeAlert, recent: readonly ChangeAlert[], now: Date): ChangeAlert[] {
  return recent
    .filter((r) => r !== confirmed && r.status === "confirmed" && sameSlot(r, confirmed) && r.changeAt !== confirmed.changeAt && Math.abs(r.delta) < Math.abs(confirmed.delta))
    .map((r) => ({ ...r, status: "expired" as const, endedAt: now.toISOString(), notes: { ...r.notes, replacedBy: `${confirmed.window} ${confirmed.changeAt}` } }));
}

/** Confirmed alerts 7 days after confirmation end as expired. */
export function expireAlerts(alerts: readonly ChangeAlert[], now: Date, rules = CHANGE_ALERT_RULES): ChangeAlert[] {
  return alerts
    .filter((a) => a.status === "confirmed" && a.confirmedAt && Date.parse(a.confirmedAt) + rules.activeDays * DAY_MS <= now.getTime())
    .map((a) => ({ ...a, status: "expired" as const, endedAt: now.toISOString() }));
}

export type Announcement = {
  /** The alert with notes.postedDelta and notes.postedAt (and notes.cappedAt when capped) recorded. */
  alert: ChangeAlert;
  /** "confirmed" or "grew" posts; "capped" waits for the digest; null posts nothing. */
  post: "confirmed" | "grew" | "capped" | null;
  /** The slot's last note: its delta and time, when there was one. */
  last: { delta: number; at: string | null } | null;
};

/**
 * The note for a loss alert that just confirmed (the SQL canvas_change_alert_announce does the same).
 * No note in its slot (client, figure, direction) from a change confirmed in the last 7 days:
 * "confirmed". Otherwise it is the same change grown: "grew" when a dollar change is $5K a month or
 * more above the last note's delta, else nothing, and the last note's delta carries forward. Past 5
 * confirmed or grew notes for the client today: "capped", listed in the next digest.
 */
export function announce(a: ChangeAlert, recent: readonly ChangeAlert[], postedToday: number, now: Date, rules = CHANGE_ALERT_RULES): Announcement {
  if (a.direction !== "loss" || a.status !== "confirmed") return { alert: a, post: null, last: null };
  const since = now.getTime() - rules.activeDays * DAY_MS;
  const prior = recent
    .filter((r) => sameSlot(r, a) && r.changeAt !== a.changeAt && (r.status === "confirmed" || r.status === "expired") && r.confirmedAt != null && Date.parse(r.confirmedAt) >= since && typeof r.notes.postedDelta === "number")
    .sort((x, y) => Date.parse(y.confirmedAt!) - Date.parse(x.confirmedAt!))[0];
  const last = prior ? { delta: prior.notes.postedDelta as number, at: typeof prior.notes.postedAt === "string" ? prior.notes.postedAt : null } : null;
  const at = now.toISOString();
  if (last && !(a.kind === "dollars" && a.delta - last.delta >= rules.growthMonthlyUsd)) {
    return { alert: { ...a, notes: { ...a.notes, postedDelta: last.delta, postedAt: last.at } }, post: null, last };
  }
  if (postedToday >= rules.slackMaxNewPerClientDay) {
    return { alert: { ...a, notes: { ...a.notes, postedDelta: a.delta, postedAt: at, cappedAt: at } }, post: "capped", last };
  }
  return { alert: { ...a, notes: { ...a.notes, postedDelta: a.delta, postedAt: at } }, post: last ? "grew" : "confirmed", last };
}

/** The headline tooltip's rule, draft wording (spec 5.1). */
export function ruleText(a: Pick<ChangeAlert, "figureKey" | "window">, rules = CHANGE_ALERT_RULES): string {
  const held = `and the change held for ${rules.confirmHours} hours`;
  if (a.figureKey === BUY_BOX_FIGURE) {
    return a.window === "1d"
      ? `Shown because listings newly withheld from the Buy Box add $${rules.buyBoxDayMonthlyUsd / 1000}K a month or more in one day ${held}.`
      : `Shown because listings withheld from the Buy Box over 7 days add $${rules.buyBoxWeekMonthlyUsd / 1000}K a month or more ${held}.`;
  }
  if (a.figureKey === STOCK_FIGURE) {
    return a.window === "1d"
      ? `Shown because out of stock listings rose by ${rules.stockDayPoints} points and ${rules.stockDayListings} listings or more in one day ${held}.`
      : `Shown because out of stock listings rose by ${rules.stockWeekPoints} points or more over 7 days ${held}.`;
  }
  return `Shown because listing changes moved Phase 1 by $${rules.rollupMonthlyUsd / 1000}K a month or more ${held}.`;
}
