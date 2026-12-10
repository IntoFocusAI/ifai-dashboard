// Change alerts, part 1 (docs/change-alerts-spec.md; decision 254): thresholds, the 24-hour
// confirmation, the collector guard, the caps, the Slack frequency cap, the display read's trial
// switch, and the hourly SQL keeping the same numbers. Synthetic readings, hand-checked; the 10 Dec
// and 27 Nov shapes come from the spec's table 2.1.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { activeSplit, loadActiveChanges, rankChanges, toActiveChange, type ActiveChangesClient } from "../lib/alerts/active-changes.ts";
import { runChecks, type SavedDay } from "../lib/alerts/check.ts";
import { CHANGE_ALERTS_CLIENT_VISIBLE } from "../lib/alerts/config.ts";
import { replayChecks, rebuildBuyBoxDay, timeline, type HistoryRow } from "../lib/alerts/replay.ts";
import { alertFromRow, alertToJson, dailySaveSql, sqlText, type ChangeAlertRow } from "../lib/alerts/rows.ts";
import {
  applyFigureCap,
  buyBoxDayCandidate,
  buyBoxWeekCandidate,
  CHANGE_ALERT_RULES,
  collectorHealth,
  completeStockDay,
  confirmBuyBox,
  confirmStock,
  expireAlerts,
  newlyWithheld,
  rollupCandidate,
  slackBudget,
  splitPhase1,
  stockCandidates,
  type ListingReading,
  type SavedBuyBox,
  type StockPoint,
} from "../lib/alerts/rules.ts";
import { notesFor, openedText, SHADOW_LINE } from "../lib/alerts/slack.ts";
import type { ChangeAlert, DailyListingLine } from "../lib/alerts/types.ts";

const H = 3_600_000;
const at = (iso: string) => new Date(iso);
const reading = (asin: string, state: string | null, checkedAt: string | null, lastError: string | null = null): ListingReading => ({ asin, title: null, state, checkedAt, lastError });
const saved = (asin: string, state: SavedBuyBox["state"], ifWithheldMid: number | null, extra: Partial<SavedBuyBox> = {}): SavedBuyBox => ({
  asin,
  title: null,
  state,
  counted: false,
  mid: null,
  ifWithheldMid,
  ...extra,
});
const savedMap = (rows: SavedBuyBox[]) => new Map(rows.map((r) => [r.asin, r]));
const day = (d: string, rows: SavedBuyBox[], lines?: DailyListingLine[]): SavedDay => ({ day: d, buyBox: savedMap(rows), lines });

// 10 Dec 2026, 16:01 UTC: B0F1D641NZ ($30.8K a month) and B0DNNBDWZB ($13.8K) went to withheld.
const tenDecSave = [saved("B0F1D641NZ", "present", 30_800 * 12), saved("B0DNNBDWZB", "present", 13_800 * 12), saved("SMALL", "present", 1_200 * 12), saved("WHD", "withheld", 9_000 * 12)];

test("the rules are the approved numbers (decision 254)", () => {
  assert.equal(CHANGE_ALERT_RULES.buyBoxDayMonthlyUsd, 5000);
  assert.equal(CHANGE_ALERT_RULES.buyBoxWeekMonthlyUsd, 10000);
  assert.equal(CHANGE_ALERT_RULES.stockDayPoints, 2);
  assert.equal(CHANGE_ALERT_RULES.stockDayListings, 5);
  assert.equal(CHANGE_ALERT_RULES.stockWeekPoints, 3);
  assert.equal(CHANGE_ALERT_RULES.confirmHours, 24);
  assert.equal(CHANGE_ALERT_RULES.activeDays, 7);
  assert.equal(CHANGE_ALERT_RULES.slackMaxNewPerClientDay, 5);
});

test("the hourly SQL check uses the same numbers as lib/alerts/rules.ts", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261210190000_change_alerts.sql", import.meta.url), "utf8");
  const constant = (name: string) => Number(new RegExp(`${name} constant (?:numeric|integer) := ([0-9.]+);`).exec(sql)?.[1]);
  assert.equal(constant("c_day_usd"), CHANGE_ALERT_RULES.buyBoxDayMonthlyUsd);
  assert.equal(constant("c_week_usd"), CHANGE_ALERT_RULES.buyBoxWeekMonthlyUsd);
  assert.equal(constant("c_confirm_hours"), CHANGE_ALERT_RULES.confirmHours);
  assert.equal(constant("c_not_reread_hours"), CHANGE_ALERT_RULES.notRereadHours);
  assert.equal(constant("c_active_days"), CHANGE_ALERT_RULES.activeDays);
  assert.equal(constant("c_cooldown_days"), CHANGE_ALERT_RULES.figureCooldownDays);
  assert.equal(constant("c_fresh_hours"), CHANGE_ALERT_RULES.collectorFreshHours);
  assert.equal(constant("c_min_share"), CHANGE_ALERT_RULES.collectorMinShare);
  assert.equal(constant("c_max_posts"), CHANGE_ALERT_RULES.slackMaxNewPerClientDay);
  // No client names in the check (X-35): clients come from core.tenant.
  assert.doesNotMatch(sql.slice(sql.indexOf("create or replace function public.canvas_change_alerts_hourly")), /fender|fmic|ledlenser/i);
});

test("Buy Box day rule: $5K a month or more of newly withheld listings opens a confirming alert", () => {
  const now = at("2026-12-10T16:07:00Z");
  const readings = [reading("B0F1D641NZ", "withheld", "2026-12-10T16:01:00Z"), reading("B0DNNBDWZB", "withheld", "2026-12-10T16:01:00Z"), reading("SMALL", "present", "2026-12-10T16:01:00Z"), reading("WHD", "withheld", "2026-12-10T16:01:00Z"), reading("NEWLY-LISTED", "withheld", "2026-12-10T16:01:00Z")];
  const listings = newlyWithheld(savedMap(tenDecSave), readings, () => now.toISOString());
  assert.deepEqual(listings.map((l) => l.asin), ["B0F1D641NZ", "B0DNNBDWZB"], "already withheld and new-to-monitoring listings are not changes");
  const alert = buyBoxDayCandidate("fmic", listings, now, "2026-12-10", { shadow: true, openedBy: "hourly" });
  assert.ok(alert);
  assert.equal(alert.status, "confirming");
  assert.equal(alert.delta, 44_600);
  assert.equal(alert.window, "1d");
  // Under $5K: no alert. Exactly $5K: an alert.
  assert.equal(buyBoxDayCandidate("fmic", [{ asin: "A", title: null, before: "present", after: "withheld", monthly: 4_999.99, since: null }], now, "2026-12-10", { shadow: true, openedBy: "daily" }), null);
  assert.ok(buyBoxDayCandidate("fmic", [{ asin: "A", title: null, before: "present", after: "withheld", monthly: 5_000, since: null }], now, "2026-12-10", { shadow: true, openedBy: "daily" }));
});

test("Buy Box 7-day rule: $10K a month or more of listings counted after 24 hours, born confirmed", () => {
  const now = at("2026-12-09T15:17:00Z");
  const week = savedMap([saved("A", "present", 60_000), saved("B", "present", 72_000), saved("C", "withheld", 500_000)]);
  const today = [saved("A", "withheld", 60_000, { counted: true, mid: 60_000 }), saved("B", "withheld", 72_000, { counted: true, mid: 72_000 }), saved("C", "withheld", 500_000, { counted: true, mid: 500_000 }), saved("D", "withheld", 900_000, { counted: false, mid: null })];
  const alert = buyBoxWeekCandidate("fmic", today, week, now, "2026-12-02", { shadow: true });
  assert.ok(alert);
  assert.equal(alert.status, "confirmed");
  assert.equal(alert.delta, 11_000, "A $5K + B $6K; C was already withheld, D is not counted yet (24-hour rule)");
  assert.equal(buyBoxWeekCandidate("fmic", today.slice(0, 1), week, now, "2026-12-02", { shadow: true }), null);
});

test("24-hour confirmation needs a real second reading at least 24 hours after the change", () => {
  const changeAt = "2026-12-10T16:07:00Z";
  const alert: Pick<ChangeAlert, "changeAt" | "listings" | "window"> = {
    changeAt,
    window: "1d",
    listings: [
      { asin: "B0F1D641NZ", title: null, before: "present", after: "withheld", monthly: 30_800, since: changeAt },
      { asin: "B0DNNBDWZB", title: null, before: "present", after: "withheld", monthly: 13_800, since: changeAt },
    ],
  };
  // 23 hours later, still withheld: waiting.
  let c = confirmBuyBox(alert, new Map([["B0F1D641NZ", reading("B0F1D641NZ", "withheld", "2026-12-11T15:07:00Z")], ["B0DNNBDWZB", reading("B0DNNBDWZB", "withheld", "2026-12-11T15:07:00Z")]]), at("2026-12-11T15:10:00Z"));
  assert.equal(c.status, "confirming");
  // No newer reading at all (the collector was quiet): never confirms on its own.
  c = confirmBuyBox(alert, new Map([["B0F1D641NZ", reading("B0F1D641NZ", "withheld", "2026-12-10T16:01:00Z")]]), at("2026-12-12T00:00:00Z"));
  assert.equal(c.status, "confirming");
  assert.equal(c.notReread, true, "30 hours without a reading is flagged");
  // A reading 24 hours on with a read error does not count.
  c = confirmBuyBox(alert, new Map([["B0F1D641NZ", reading("B0F1D641NZ", "withheld", "2026-12-11T16:30:00Z", "keepa timeout")]]), at("2026-12-11T17:00:00Z"));
  assert.equal(c.status, "confirming");
  // 24 hours on, still withheld: confirmed at the held listings' dollars.
  c = confirmBuyBox(alert, new Map([["B0F1D641NZ", reading("B0F1D641NZ", "withheld", "2026-12-11T16:30:00Z")], ["B0DNNBDWZB", reading("B0DNNBDWZB", "withheld", "2026-12-11T16:30:00Z")]]), at("2026-12-11T17:07:00Z"));
  assert.equal(c.status, "confirmed");
  assert.equal(c.delta, 44_600);
});

test("27 Nov shape: withheld for 14 hours, then no active offer, reverses (the stock rule decides)", () => {
  const changeAt = "2026-11-27T07:07:00Z";
  const alert = { changeAt, window: "1d" as const, listings: [{ asin: "B0F1D641NZ", title: null, before: "present", after: "withheld", monthly: 23_300, since: changeAt }] };
  const c = confirmBuyBox(alert, new Map([["B0F1D641NZ", reading("B0F1D641NZ", "no_active_offer", "2026-11-27T21:00:00Z")]]), at("2026-11-27T21:07:00Z"));
  assert.equal(c.status, "reversed");
  assert.equal(c.left[0]!.after, "no_active_offer");
});

test("a change that can no longer reach the rule reverses; one still able to shrinks and waits", () => {
  const changeAt = "2026-12-09T09:07:00Z";
  const alert = {
    changeAt,
    window: "1d" as const,
    listings: [
      { asin: "BIG", title: null, before: "present", after: "withheld", monthly: 18_600, since: changeAt },
      { asin: "MID", title: null, before: "present", after: "withheld", monthly: 6_000, since: changeAt },
    ],
  };
  const left = new Map([["BIG", reading("BIG", "no_active_offer", "2026-12-09T15:00:00Z")], ["MID", reading("MID", "withheld", "2026-12-09T15:00:00Z")]]);
  const c = confirmBuyBox(alert, left, at("2026-12-09T15:07:00Z"));
  assert.equal(c.status, "confirming", "MID alone ($6K) can still confirm");
  assert.equal(c.possible, 6_000);
  const recent: ChangeAlert = { ...buyBoxDayCandidate("fmic", alert.listings, at(changeAt), "2026-12-08", { shadow: true, openedBy: "hourly" })! };
  const result = runChecks({ clientKey: "fmic", now: at("2026-12-09T15:07:00Z"), shadow: true, readings: [...left.values()], base: null, recent: [recent] }, "hourly");
  assert.equal(result.upserts[0]!.delta, 6_000, "the stale $24.6K shrinks, so it cannot block a new change under the cap");
  assert.deepEqual(result.upserts[0]!.listings.map((l) => l.asin), ["MID"]);
  const gone = confirmBuyBox(alert, new Map([["BIG", reading("BIG", "no_active_offer", "2026-12-09T15:00:00Z")], ["MID", reading("MID", "present", "2026-12-09T15:00:00Z")]]), at("2026-12-09T15:07:00Z"));
  assert.equal(gone.status, "reversed");
});

test("collector guard: under 90% of listings read in 26 hours stops new Buy Box alerts", () => {
  const now = at("2026-12-04T12:00:00Z");
  const fresh = (i: number) => reading(`L${i}`, "present", "2026-12-04T06:00:00Z");
  const stale = (i: number) => reading(`L${i}`, "present", "2026-12-03T06:00:00Z");
  assert.equal(collectorHealth([...Array.from({ length: 90 }, (_, i) => fresh(i)), ...Array.from({ length: 10 }, (_, i) => stale(i + 90))], now).quiet, false);
  const quiet = collectorHealth([...Array.from({ length: 89 }, (_, i) => fresh(i)), ...Array.from({ length: 11 }, (_, i) => stale(i + 89))], now);
  assert.equal(quiet.quiet, true);
  assert.equal(quiet.read, 89);
  assert.equal(collectorHealth([], now).quiet, true, "no readings at all is quiet");

  // With the collector quiet, a big flip opens nothing; confirmation still waits.
  const readings = [reading("B0F1D641NZ", "withheld", "2026-12-04T11:00:00Z"), ...Array.from({ length: 20 }, (_, i) => stale(i))];
  const result = runChecks({ clientKey: "fmic", now, shadow: true, readings, base: day("2026-12-03", tenDecSave), recent: [] }, "hourly");
  assert.equal(result.collector.quiet, true);
  assert.equal(result.opened.length, 0);
});

test("the 7-day cap: one alert per figure unless larger; a flap counts once; confirmed keeps leading", () => {
  const now = at("2026-12-10T17:07:00Z");
  const mk = (delta: number, status: ChangeAlert["status"], changeAt: string, asins = ["A"]): ChangeAlert => ({
    ...buyBoxDayCandidate("fmic", asins.map((asin) => ({ asin, title: null, before: "present", after: "withheld", monthly: delta / asins.length, since: changeAt })), at(changeAt), "2026-12-09", { shadow: true, openedBy: "hourly" })!,
    status,
  });
  const open = mk(20_000, "confirming", "2026-12-08T10:07:00Z");
  // Smaller: dropped.
  assert.equal(applyFigureCap([mk(8_000, "confirming", now.toISOString(), ["B"])], [open], now).open.length, 0);
  // Larger: opens and the open one ends as expired.
  const larger = applyFigureCap([mk(30_000, "confirming", now.toISOString(), ["B"])], [open], now);
  assert.equal(larger.open.length, 1);
  assert.equal(larger.replaced[0]!.status, "expired");
  // Older than 7 days: does not block.
  assert.equal(applyFigureCap([mk(8_000, "confirming", now.toISOString(), ["B"])], [mk(20_000, "confirming", "2026-12-02T10:07:00Z")], now).open.length, 1);
  // A flap: the same listing withheld again after a reversed change does not open again.
  assert.equal(applyFigureCap([mk(8_000, "confirming", now.toISOString(), ["A"])], [mk(8_000, "reversed", "2026-12-09T10:07:00Z", ["A"])], now).open.length, 0);
  // A confirmed change is not ended by a larger one still confirming.
  const confirmed = mk(10_000, "confirmed", "2026-12-08T10:07:00Z");
  const r = applyFigureCap([mk(30_000, "confirming", now.toISOString(), ["B"])], [confirmed], now);
  assert.equal(r.open.length, 1);
  assert.equal(r.replaced.length, 0);
  // Gains and losses are separate slots.
  assert.equal(applyFigureCap([{ ...mk(8_000, "confirming", now.toISOString(), ["B"]), direction: "gain" }], [open], now).open.length, 1);
  // Expiry: 7 days after confirmation.
  const old = { ...confirmed, confirmedAt: "2026-12-03T17:00:00Z" };
  assert.equal(expireAlerts([old], now)[0]!.status, "expired");
  assert.equal(expireAlerts([{ ...old, confirmedAt: "2026-12-04T17:08:00Z" }], now).length, 0);
});

test("hourly run on the 10 Dec shape: opens once, then confirms 24 hours later, then is not opened again", () => {
  const base = day("2026-12-10", tenDecSave);
  const flip = "2026-12-10T16:01:00Z";
  const pad = Array.from({ length: 30 }, (_, i) => reading(`P${i}`, "present", "2026-12-10T16:00:00Z"));
  const first = runChecks({ clientKey: "fmic", now: at("2026-12-10T16:07:00Z"), shadow: true, readings: [reading("B0F1D641NZ", "withheld", flip), reading("B0DNNBDWZB", "withheld", flip), ...pad], base, recent: [] }, "hourly");
  assert.equal(first.opened.length, 1);
  const opened = first.opened[0]!;
  const next = runChecks({ clientKey: "fmic", now: at("2026-12-10T17:07:00Z"), shadow: true, readings: [reading("B0F1D641NZ", "withheld", "2026-12-10T17:01:00Z"), reading("B0DNNBDWZB", "withheld", "2026-12-10T17:01:00Z"), ...pad.map((p) => ({ ...p, checkedAt: "2026-12-10T17:00:00Z" }))], base, recent: [opened] }, "hourly");
  assert.equal(next.opened.length, 0, "the same change is not opened twice");
  const later = runChecks({ clientKey: "fmic", now: at("2026-12-11T17:07:00Z"), shadow: true, readings: [reading("B0F1D641NZ", "withheld", "2026-12-11T17:01:00Z"), reading("B0DNNBDWZB", "withheld", "2026-12-11T17:01:00Z"), ...pad.map((p) => ({ ...p, checkedAt: "2026-12-11T17:00:00Z" }))], base: day("2026-12-11", tenDecSave.map((s) => (s.asin.startsWith("B0") ? { ...s, state: "withheld" as const } : s))), recent: [opened] }, "hourly");
  assert.equal(later.confirmed.length, 1);
  assert.equal(later.confirmed[0]!.status, "confirmed");
  assert.equal(later.opened.length, 0);
});

test("stock: 2 points and 5 listings in a day, or 3 points over 7 days, complete days only", () => {
  let pop = 250;
  const series = (counts: number[], end: string): StockPoint[] =>
    counts.map((count, i) => ({ day: new Date(Date.parse(`${end}T00:00:00Z`) - (counts.length - 1 - i) * 86_400_000).toISOString().slice(0, 10), count, population: pop, share: (count * 100) / pop }));
  // Run on 10 Dec: the newest complete day is 9 Dec, whatever the partial 10 Dec shows.
  const s = series([20, 20, 20, 20, 20, 20, 20, 21, 26, 0], "2026-12-10");
  assert.equal(completeStockDay(s, "2026-12-10"), "2026-12-09");
  const c = stockCandidates("ledlenser", s, "2026-12-10", at("2026-12-10T15:17:00Z"), { shadow: true });
  assert.deepEqual(c.map((a) => `${a.window} ${a.direction} ${a.delta}`), ["1d loss 2"], "+5 listings and +2 points in a day; +2.4 points over 7 days is under 3");
  // 2 points but only 4 listings (a small catalog): no 1-day alert.
  const small = [{ day: "2026-12-08", count: 4, population: 100, share: 4 }, { day: "2026-12-09", count: 8, population: 100, share: 8 }];
  assert.equal(stockCandidates("x", small, "2026-12-10", at("2026-12-10T15:17:00Z"), { shadow: true }).filter((a) => a.window === "1d").length, 0);
  // 7 days: +3 points.
  pop = 200;
  const week = series([20, 21, 22, 23, 24, 25, 25, 26, 0], "2026-12-10");
  assert.deepEqual(stockCandidates("x", week, "2026-12-10", at("2026-12-10T15:17:00Z"), { shadow: true }).map((a) => `${a.window} ${a.direction}`), ["7d loss"]);
  // Confirmation: the next complete day still shows it against the same base.
  const alert = c[0]!;
  pop = 250;
  assert.equal(confirmStock(alert, s, "2026-12-10"), "confirming", "no newer complete day yet");
  assert.equal(confirmStock(alert, [...s.slice(0, -1), { day: "2026-12-10", count: 27, population: pop, share: 10.8 }], "2026-12-11"), "confirmed");
  assert.equal(confirmStock(alert, [...s.slice(0, -1), { day: "2026-12-10", count: 21, population: pop, share: 8.4 }], "2026-12-11"), "reversed");
});

test("rollups: only state changes alert, and only when no line alert explains them", () => {
  const line = (asin: string, lineId: DailyListingLine["lineId"], counted: boolean, mid: number | null): DailyListingLine => ({
    clientKey: "fmic", day: "x", asin, lineId, title: null, state: null, stateSince: null, counted, low: null, mid, high: null, ifWithheldMid: null, rateSource: null,
  });
  const prior = [line("A", "buy_box", false, null), line("B", "buy_box", false, null), line("A", "aplus", true, 12_000)];
  const today = [line("A", "buy_box", true, 120_000), line("B", "buy_box", false, null), line("A", "aplus", true, 36_000), line("NEW", "buy_box", true, 999_000)];
  const split = splitPhase1(prior, today, { prior: "abc", today: "def" });
  assert.equal(split.state, 10_000, "A entered line 2: $120K a year");
  assert.equal(split.repricing, 2_000, "A's A+ line re-priced: $24K a year");
  assert.equal(split.codeChanged, true);
  assert.deepEqual(split.listings.map((l) => l.asin), ["A"], "a listing new to monitoring never counts");
  assert.ok(rollupCandidate("fmic", split, "1d", at("2026-12-10T15:17:00Z"), "2026-12-09", { shadow: true, lineAlertActive: false }));
  assert.equal(rollupCandidate("fmic", split, "1d", at("2026-12-10T15:17:00Z"), "2026-12-09", { shadow: true, lineAlertActive: true }), null);
  // A SmartScout reload (re-pricing only) never alerts.
  const reload = splitPhase1(prior, [line("A", "buy_box", false, null), line("B", "buy_box", false, null), line("A", "aplus", true, 500_000)]);
  assert.equal(reload.state, 0);
  assert.equal(rollupCandidate("fmic", reload, "1d", at("2026-12-10T15:17:00Z"), "2026-12-09", { shadow: true, lineAlertActive: false }), null);
});

test("Slack frequency cap: 5 own notes per client per day, then one digest line; gains never post", () => {
  assert.deepEqual(slackBudget(0, 3), { own: 3, digest: 0 });
  assert.deepEqual(slackBudget(4, 3), { own: 1, digest: 2 });
  assert.deepEqual(slackBudget(5, 2), { own: 0, digest: 2 });
  const now = at("2026-12-10T16:07:00Z");
  const loss = (n: number): ChangeAlert => buyBoxDayCandidate(`c`, [{ asin: `A${n}`, title: null, before: "present", after: "withheld", monthly: 6_000 + n, since: now.toISOString() }], now, "2026-12-10", { shadow: true, openedBy: "hourly" })!;
  const gain: ChangeAlert = { ...loss(99), direction: "gain" };
  const notes = notesFor("Brand", "https://x/dashboard?client=b", { opened: [loss(1), loss(2), loss(3), gain], confirmed: [], reversed: [], notReread: [] }, 3, now);
  assert.deepEqual(notes.map((n) => n.kind), ["opened", "opened", "digest"]);
  assert.ok(notes.every((n) => !/fee|retainer|price of intofocus/i.test(n.text)));
  assert.ok(notes[0]!.text.includes(SHADOW_LINE), "trial notes say the client does not see them");
});

test("the Slack note reads like the spec's draft", () => {
  const now = at("2026-12-10T16:07:00Z");
  const a = buyBoxDayCandidate("fmic", [
    { asin: "B0F1D641NZ", title: "Squier Strat bundle", before: "present", after: "withheld", monthly: 30_800, since: "2026-12-10T16:01:00Z" },
    { asin: "B0DNNBDWZB", title: "Squier Strat Daphne", before: "present", after: "withheld", monthly: 13_800, since: "2026-12-10T16:01:00Z" },
  ], now, "2026-12-10", { shadow: false, openedBy: "hourly" })!;
  const text = openedText(a, "Fender", "https://ifai-dashboard.netlify.app/dashboard?client=fender", ["B0F1D641NZ withheld on 27 Nov"]);
  assert.equal(
    text,
    "Change alert, Fender: 2 listings went to Buy Box withheld at 16:01 UTC on 10 Dec, $44.6K a month in all (analyst estimate). B0F1D641NZ Squier Strat bundle ($30.8K a month, analyst estimate), B0DNNBDWZB Squier Strat Daphne ($13.8K). Confirming: joins the totals at 16:01 UTC on 11 Dec if it holds. Seen before: B0F1D641NZ withheld on 27 Nov. Open the listings: https://ifai-dashboard.netlify.app/dashboard?client=fender",
  );
});

test("the display read: nothing for clients during the trial; staff see confirming and confirmed", async () => {
  assert.equal(CHANGE_ALERTS_CLIENT_VISIBLE, false, "the 7-day trial is on (decision 254)");
  const now = at("2026-12-12T00:00:00Z");
  const base = buyBoxDayCandidate("fmic", [{ asin: "A", title: null, before: "present", after: "withheld", monthly: 9_000, since: "2026-12-10T16:01:00Z" }], at("2026-12-10T16:07:00Z"), "2026-12-10", { shadow: true, openedBy: "hourly" })!;
  const confirmed: ChangeAlert = { ...base, id: "1", status: "confirmed", confirmedAt: "2026-12-11T16:07:00Z" };
  const confirming: ChangeAlert = { ...base, id: "2", changeAt: "2026-12-11T20:07:00Z", status: "confirming" };
  assert.deepEqual(activeSplit([confirmed, confirming], now, { staff: false, clientVisible: false }).client, []);
  assert.deepEqual(activeSplit([confirmed, { ...confirmed, id: "3", shadow: false }], now, { staff: false, clientVisible: true }).client.map((a) => a.id), ["3"], "after the trial, shadow rows still never show");
  const staff = activeSplit([confirmed, confirming], now, { staff: true, clientVisible: false });
  assert.deepEqual(staff.staffConfirmed?.map((a) => a.id), ["1"]);
  assert.deepEqual(staff.staffConfirming?.map((a) => a.id), ["2"]);
  assert.equal(activeSplit([confirmed], at("2026-12-18T16:08:00Z"), { staff: true, clientVisible: true }).staffConfirmed?.length, 0, "expired after 7 days");

  const change = toActiveChange(confirmed, [{ day: "2026-12-10", value: 1, display: "$1", rebuilt: false }]);
  assert.equal(change.monthlyDollars, 9_000);
  assert.equal(change.dollarLabel, "analyst estimate");
  assert.equal(change.changeDay, "2026-12-10");
  assert.equal(change.count, 1);
  assert.equal(change.expiresAt, "2026-12-18T16:07:00.000Z");
  assert.match(change.rule, /24 hours/);
  const ranked = rankChanges([{ ...change, id: "pts", monthlyDollars: null, delta: 9 }, { ...change, id: "gain", direction: "gain" }, change]);
  assert.deepEqual(ranked.map((c) => c.id), ["1", "pts", "gain"]);

  // The read itself, against a stub client: rows map, series attach, the client sees nothing yet.
  const rows: ChangeAlertRow[] = [{ ...(alertToJson(confirmed) as unknown as ChangeAlertRow), id: "1" }, { ...(alertToJson(confirming) as unknown as ChangeAlertRow), id: "2" }];
  const stub: ActiveChangesClient = {
    from: (table) => ({
      select: () => ({
        eq: () => ({
          in: () => ({
            gte: () => ({
              order: () => Promise.resolve({ data: table === "canvas_change_alerts" ? rows : [{ day: "2026-12-11", figure_key: "line:buy_box", value: "1200", display: "$1.2K", rebuilt: false }], error: null }),
            }),
          }),
        }),
      }),
    }),
  };
  const client = await loadActiveChanges(stub, { clientKey: "fmic", staff: false, now });
  assert.equal(client.phase, "ready");
  if (client.phase === "ready") {
    assert.equal(client.clientVisible, false);
    assert.deepEqual(client.changes, []);
    assert.equal(client.staff, null);
  }
  const staffRead = await loadActiveChanges(stub, { clientKey: "fmic", staff: true, now });
  if (staffRead.phase !== "ready") throw new Error("read failed");
  assert.equal(staffRead.staff?.confirmed[0]!.series[0]!.value, 1200);
  assert.equal(staffRead.staff?.confirming[0]!.status, "confirming");
});

test("rows round-trip and the save SQL quotes text", () => {
  const a = buyBoxDayCandidate("fmic", [{ asin: "A", title: "Player's Strat", before: "present", after: "withheld", monthly: 9_000, since: null }], at("2026-12-10T16:07:00Z"), "2026-12-10", { shadow: true, openedBy: "daily" })!;
  const back = alertFromRow({ ...(alertToJson(a) as unknown as ChangeAlertRow), id: "x" });
  assert.equal(back.delta, a.delta);
  assert.equal(back.window, "1d");
  assert.equal(sqlText("Player's"), "'Player''s'");
  assert.match(dailySaveSql("fmic", "2026-12-10", [], [], true), /canvas_daily_save\('fmic', '2026-12-10'::date, '\[\]'::jsonb, '\[\]'::jsonb, true\)/);
});

test("backfill and replay: history rebuilds a day with line 2's 24-hour rule and replays the 27 Nov reversal", () => {
  const rows: HistoryRow[] = [];
  for (let h = 0; h < 72; h += 1) {
    const t = new Date(Date.parse("2026-11-25T00:00:00Z") + h * H).toISOString();
    rows.push({ asin: "B0F1D641NZ", at: t, state: h >= 30 && h < 44 ? "withheld" : h >= 44 ? "no_active_offer" : "present", checkedAt: t, lastError: null });
    rows.push({ asin: "STEADY", at: t, state: "withheld", checkedAt: t, lastError: null });
  }
  const tl = timeline(rows);
  const prices = new Map([["B0F1D641NZ", { mid: 23_300 * 12, rateSource: "smartscout_30" }], ["STEADY", { mid: 1_000 * 12, rateSource: "smartscout_30" }]]);
  const titles = new Map<string, string | null>();
  const d25 = rebuildBuyBoxDay("fmic", "2026-11-25", tl, prices, titles);
  const d26 = rebuildBuyBoxDay("fmic", "2026-11-26", tl, prices, titles);
  assert.equal(d25.lines.find((l) => l.asin === "STEADY")!.counted, false, "withheld for 15 hours at the 25 Nov save: not counted yet");
  assert.equal(d26.lines.find((l) => l.asin === "STEADY")!.counted, true);
  assert.equal(d26.figures[0]!.rebuilt, true);
  const saves = new Map([["2026-11-25", d25.saved], ["2026-11-26", d26.saved], ["2026-11-27", rebuildBuyBoxDay("fmic", "2026-11-27", tl, prices, titles).saved]]);
  const { events } = replayChecks({ clientKey: "fmic", from: "2026-11-26", to: at("2026-11-28T00:00:00Z"), tl, saves, stock: null, titles });
  assert.deepEqual(events.filter((e) => e.alert).map((e) => `${e.kind} ${e.at.slice(0, 16)}`), ["opened 2026-11-26T06:07", "reversed 2026-11-26T20:07"], "withheld at 06:00, gone to no active offer at 20:00 (14 hours)");
});
