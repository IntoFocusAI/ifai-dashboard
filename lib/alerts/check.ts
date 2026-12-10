/**
 * One pass of the change checks for one client (docs/change-alerts-spec.md section 3): what to open,
 * confirm, reverse and expire. Pure. The daily job runs it after each save; the backfill's replay
 * runs it hour by hour over history to show what would have fired and what Slack would have heard.
 * The hourly database check (canvas_change_alerts_hourly) runs the Buy Box part of it in SQL with
 * the same rules.
 */

import {
  announce,
  applyFigureCap,
  BUY_BOX_FIGURE,
  buyBoxDayCandidate,
  buyBoxWeekCandidate,
  collectorHealth,
  confirmBuyBox,
  confirmRollup,
  confirmStock,
  expireAlerts,
  newlyWithheld,
  PHASE1_FIGURE,
  rollupCandidate,
  splitPhase1,
  STOCK_FIGURE,
  stockCandidates,
  supersede,
  type Announcement,
  type CollectorHealth,
  type ListingReading,
  type SavedBuyBox,
  type StockPoint,
} from "./rules";
import type { ChangeAlert, DailyListingLine } from "./types";

/** A save as the checks read it. */
export type SavedDay = {
  day: string;
  buyBox: ReadonlyMap<string, SavedBuyBox>;
  /** Every listing line saved that day, for the Phase 1 split. Absent in the replay. */
  lines?: readonly DailyListingLine[];
  commitSha?: string | null;
};

export type CheckInput = {
  clientKey: string;
  now: Date;
  shadow: boolean;
  /** The latest Featured Offer reading per listing. */
  readings: readonly ListingReading[];
  /** The latest save before today: the 1-day base. Null when there is none (no alert, spec section 8). */
  base: SavedDay | null;
  /** Daily only: today's save, and the save 7 days before it. */
  today?: SavedDay | null;
  weekAgo?: SavedDay | null;
  /** Daily only: the stock card's daily points and the run's UTC day. */
  stock?: readonly StockPoint[] | null;
  runDay?: string;
  /** Alerts for the client that may still be open (change_at in the last 14 days). */
  recent: readonly ChangeAlert[];
  /** Confirmed and grew notes already logged for the client today (UTC), for the cap. Default 0. */
  postedToday?: number;
};

export type CheckResult = {
  /** Every row to write: new alerts and changed ones. */
  upserts: ChangeAlert[];
  opened: ChangeAlert[];
  confirmed: ChangeAlert[];
  reversed: ChangeAlert[];
  /** Still confirming with a listing not re-read in 30 hours; flagged once, for the digest. */
  notReread: ChangeAlert[];
  /** Slack: the confirmed and grew notes this run posts, and the confirmations past the cap. */
  posts: Announcement[];
  /** Ended because a larger change replaced them, or 7 days after confirmation. */
  expired: ChangeAlert[];
  collector: CollectorHealth;
};

/** An alert's identity: unique (client_key, figure_key, change_at). */
export const alertKey = (a: Pick<ChangeAlert, "clientKey" | "figureKey" | "changeAt">) => `${a.clientKey}|${a.figureKey}|${Date.parse(a.changeAt)}`;

/** The Buy Box day rule and the 24-hour confirmation: run every hour, and by the daily job. */
export function runChecks(input: CheckInput, mode: "hourly" | "daily"): CheckResult {
  const { clientKey, now, shadow } = input;
  const result: CheckResult = { upserts: [], opened: [], confirmed: [], reversed: [], notReread: [], posts: [], expired: [], collector: collectorHealth(input.readings, now) };
  const byAsin = new Map(input.readings.map((r) => [r.asin, r]));
  const recent = input.recent.map((a) => ({ ...a }));
  const changed = new Map<string, ChangeAlert>();
  const update = (a: ChangeAlert, next: ChangeAlert) => {
    changed.set(alertKey(a), next);
    const i = recent.findIndex((r) => alertKey(r) === alertKey(a));
    if (i >= 0) recent[i] = next;
  };

  // 1. Confirm or reverse what is confirming.
  for (const a of [...recent]) {
    if (a.status !== "confirming") continue;
    if (a.figureKey === BUY_BOX_FIGURE) {
      const c = confirmBuyBox(a, byAsin, now);
      if (c.status === "confirmed") {
        const next = { ...a, status: "confirmed" as const, confirmedAt: now.toISOString(), delta: c.delta, listings: c.held, notes: { ...a.notes, left: [...(Array.isArray(a.notes.left) ? (a.notes.left as unknown[]) : []), ...c.left.map((l) => ({ asin: l.asin, after: l.after }))], waiting: c.waiting.map((l) => l.asin) } };
        update(a, next);
        result.confirmed.push(next);
      } else if (c.status === "reversed") {
        const next = { ...a, status: "reversed" as const, endedAt: now.toISOString(), notes: { ...a.notes, left: [...(Array.isArray(a.notes.left) ? (a.notes.left as unknown[]) : []), ...c.left.map((l) => ({ asin: l.asin, after: l.after }))] } };
        update(a, next);
        result.reversed.push(next);
      } else {
        let next = a;
        if (c.left.length > 0) {
          const before = Array.isArray(a.notes.left) ? (a.notes.left as unknown[]) : [];
          next = { ...next, listings: [...c.held, ...c.waiting], delta: c.possible, notes: { ...next.notes, left: [...before, ...c.left.map((l) => ({ asin: l.asin, after: l.after }))] } };
        }
        if (c.notReread && !a.notes.notRereadAt) {
          next = { ...next, notes: { ...next.notes, notRereadAt: now.toISOString(), notReread: c.waiting.map((l) => l.asin) } };
          result.notReread.push(next);
        }
        if (next !== a) update(a, next);
      }
      continue;
    }
    if (mode !== "daily") continue;
    if (a.figureKey === STOCK_FIGURE && input.stock && input.runDay) {
      const status = confirmStock(a, input.stock, input.runDay);
      if (status === "confirming") continue;
      const next = { ...a, status, ...(status === "confirmed" ? { confirmedAt: now.toISOString() } : { endedAt: now.toISOString() }) };
      update(a, next);
      (status === "confirmed" ? result.confirmed : result.reversed).push(next);
    } else if (a.figureKey === PHASE1_FIGURE && input.today?.lines && a.baseDay) {
      // The rollup re-measures from its base save to today's.
      const base = a.baseDay === input.base?.day ? input.base : a.baseDay === input.weekAgo?.day ? input.weekAgo : null;
      if (!base?.lines || input.today.day <= String(a.notes.day ?? "")) continue;
      const status = confirmRollup(a, splitPhase1(base.lines, input.today.lines));
      const next = { ...a, status, ...(status === "confirmed" ? { confirmedAt: now.toISOString() } : { endedAt: now.toISOString() }) };
      update(a, next);
      (status === "confirmed" ? result.confirmed : result.reversed).push(next);
    }
  }

  // 2. New candidates.
  const candidates: ChangeAlert[] = [];
  const at = now.toISOString();
  if (input.base && !result.collector.quiet) {
    const openSince = new Map(recent.filter((a) => a.figureKey === BUY_BOX_FIGURE && a.status === "confirming").flatMap((a) => a.listings.map((l) => [l.asin, l.since ?? a.changeAt] as const)));
    const listings = newlyWithheld(input.base.buyBox, input.readings, (asin) => openSince.get(asin) ?? at);
    const c = buyBoxDayCandidate(clientKey, listings, now, input.base.day, { shadow, openedBy: mode });
    if (c) candidates.push(c);
  }
  if (mode === "daily" && input.today) {
    if (input.weekAgo) {
      const week = buyBoxWeekCandidate(clientKey, [...input.today.buyBox.values()], input.weekAgo.buyBox, now, input.weekAgo.day, { shadow });
      if (week) candidates.push(week);
    }
    if (input.stock && input.runDay) {
      candidates.push(...stockCandidates(clientKey, input.stock, input.runDay, now, { shadow }));
    }
    const lineAlertActive = candidates.some((c) => c.direction === "loss" && c.figureKey === BUY_BOX_FIGURE) || recent.some((a) => (a.status === "confirming" || a.status === "confirmed") && a.figureKey !== PHASE1_FIGURE && a.direction === "loss");
    for (const [base, window] of [
      [input.base, "1d"],
      [input.weekAgo, "7d"],
    ] as const) {
      if (!base?.lines || !input.today.lines) continue;
      const split = splitPhase1(base.lines, input.today.lines, { prior: base.commitSha ?? null, today: input.today.commitSha ?? null });
      const c = rollupCandidate(clientKey, split, window, now, base.day, { shadow, lineAlertActive });
      if (c) candidates.push({ ...c, notes: { ...c.notes, day: input.today.day } });
    }
  }
  const capped = applyFigureCap(candidates, recent, now);
  for (const r of capped.replaced) {
    update(r, r);
    result.expired.push(r);
  }
  result.opened.push(...capped.open);

  // 3. A newly confirmed change ends the smaller confirmed ones in its slot (the larger one leads).
  for (const c of [...result.confirmed, ...capped.open.filter((a) => a.status === "confirmed")]) {
    for (const e of supersede(c, recent, now)) {
      update(e, e);
      result.expired.push(e);
    }
  }

  // 4. Slack: each loss that confirmed this run, largest first, posts "confirmed", "grew" or nothing.
  const opened = [...capped.open];
  const known = [...recent, ...opened];
  let postedToday = input.postedToday ?? 0;
  const newlyConfirmed = [...result.confirmed, ...opened.filter((a) => a.status === "confirmed")].sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta));
  for (const c of newlyConfirmed) {
    const current = known.find((k) => alertKey(k) === alertKey(c)) ?? c;
    const n = announce(current, known, postedToday, now);
    if (n.alert === current) continue;
    const i = opened.findIndex((o) => alertKey(o) === alertKey(c));
    if (i >= 0) opened[i] = n.alert;
    else update(current, n.alert);
    known[known.findIndex((k) => alertKey(k) === alertKey(c))] = n.alert;
    const j = result.confirmed.findIndex((r) => alertKey(r) === alertKey(c));
    if (j >= 0) result.confirmed[j] = n.alert;
    if (n.post) result.posts.push(n);
    if (n.post === "confirmed" || n.post === "grew") postedToday += 1;
  }
  result.opened = opened;

  // 5. Expire confirmed alerts 7 days after confirmation.
  for (const e of expireAlerts(recent, now)) {
    update(e, e);
    result.expired.push(e);
  }

  result.upserts = [...changed.values(), ...opened];
  return result;
}
