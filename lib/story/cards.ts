/**
 * ST-01 focal cards for Summary and Catalog Health (Brian Magazu, 9 Dec 2026; Worker 38.6's
 * mockup). Every figure is one the dashboard already shows, from the same functions: the AI card
 * is the Summary headline's category lead (periodCategoryLeads, as Category Battlecards reads it);
 * the stock card counts the Out of Stock tab's own rows (loadStockLossRows). Trends reuse the
 * history the app reads, and their last point is always the card's big figure.
 * Pure: no reads, no client names (X-35). New wording here is draft; Brian Magazu owns it.
 */

import { LEAD_STATUS_LABELS, type CategoryLead } from "@/lib/ai-search/category-on-track";
import { periodCategoryLeads } from "@/lib/ai-search/category-standing";
import { headlineCompetitorWins, roleTally } from "@/lib/ai-search/question-role";
import { RADAR_TABS } from "@/lib/ai-search/canvas-surfaces";
import type { AiCallRow } from "@/lib/ai-search/types";
import type { NodeStatus } from "@/lib/canvas-sdk/types";
import { formatInt } from "@/lib/fender-canvas/format";
import { PENDING_FIGURE_WORD } from "@/lib/pending-figure";
import { NOT_AVAILABLE, nOfM } from "@/lib/story/evidence";
import type { StoryCard, StoryFigureKey, StoryRank, StoryTrend } from "@/lib/story/types";

const DAY_MS = 86_400_000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** The AI windows are 30 days, as the date pill's default and the earlier window (decision 83). */
const WINDOW_DAYS = 30;
/** A window counts as read when its first stored answer is within one run cadence of its start. */
const COVER_DAYS = 7;

/** A share on the card: whole points from 10%, one decimal below, so a small share is not read as 0. */
export function shareText(share: number): string {
  return share >= 10 ? `${Math.round(share)}%` : `${share.toFixed(1)}%`;
}

/** "9 Nov" from an ISO day or time (UTC). */
export function dayLabel(iso: string): string {
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
  return Number.isNaN(d.getTime()) ? iso : `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

const dayOf = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : null);
const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

const LEAD_TONE: Record<CategoryLead["status"], NodeStatus> = { behind: "danger", tied: "warning", on_track: "success", not_available: "neutral" };

/** Rivals and the brand ranked by answers that recommend them; the brand keeps its row, at its true rank. */
export function categoryRanks(lead: CategoryLead, calls: readonly AiCallRow[], brand: string): StoryRank[] {
  const rivals = headlineCompetitorWins(calls.filter((call) => (call.category ?? "") === lead.key));
  const all = [...rivals.map((r) => ({ label: r.brand, value: r.wins, own: false })), { label: brand, value: lead.fenderLeads, own: true }]
    .sort((a, b) => b.value - a.value || Number(a.own) - Number(b.own) || a.label.localeCompare(b.label))
    .map((row, i) => ({ ...row, rank: i + 1 }));
  const top = all.slice(0, 3);
  const own = all.find((row) => row.own);
  if (own && !top.includes(own)) top[2] = own;
  const max = Math.max(1, ...top.map((row) => row.value));
  return top.map((row) => ({
    rank: row.rank,
    label: row.label,
    value: row.value / max,
    text: lead.resolved > 0 ? shareText((row.value * 100) / lead.resolved) : NOT_AVAILABLE,
    own: row.own,
    tip: `Recommended in ${nOfM(row.value, lead.resolved)} resolved ${lead.label} answers.`,
  }));
}

/**
 * Summary's card: the headline's category, the same lead and N of M as its evidence row
 * (categoryRow) and Category Battlecards. Pending or failed reads keep the card's place.
 */
export function aiCategoryCard(key: StoryFigureKey, lead: CategoryLead | null, calls: readonly AiCallRow[], brand: string, state: string | null): StoryCard | null {
  if (!lead && !state) return null;
  const base = {
    key,
    kind: "ai-category" as const,
    title: lead ? `${lead.label} answers` : "AI answers",
    subtitle: "Shopping questions that name no brand",
    rankTitle: "Recommended most",
    open: { spokeId: "competitors", subTab: RADAR_TABS.battlecards },
  };
  if (!lead || state) {
    return { ...base, status: null, big: state ?? NOT_AVAILABLE, share: null, countLead: "", count: "", countUnit: "", tip: null, ranks: [] };
  }
  // A-12: the window's Unbranded Discovery tally, as Category Battlecards' hero reads it (UnreadMark).
  const { answered, unread } = roleTally([...calls], "unbranded_discovery");
  const rival = lead.topRival ? ` AI recommended ${lead.topRival.brand} in ${nOfM(lead.topRival.wins, lead.resolved)}.` : "";
  return {
    ...base,
    category: lead.key,
    status: lead.status === "not_available" ? null : { tone: LEAD_TONE[lead.status], word: LEAD_STATUS_LABELS[lead.status] },
    big: lead.resolved > 0 ? shareText((lead.fenderLeads * 100) / lead.resolved) : NOT_AVAILABLE,
    share: lead.resolved > 0 ? (lead.fenderLeads * 100) / lead.resolved : null,
    countLead: `${brand} recommended in `,
    count: nOfM(lead.fenderLeads, lead.resolved),
    countUnit: " answers",
    tip: `Resolved answers to ${lead.label} shopping questions that name no brand, in the date pill's window.${rival}`,
    ranks: categoryRanks(lead, calls, brand),
    unread: { answered, unread },
  };
}

const share = (lead: CategoryLead | undefined) => (lead && lead.resolved > 0 ? (lead.fenderLeads * 100) / lead.resolved : null);

/**
 * The AI card's trend: the 30 days ending each week, from the window's answers and the 30 days
 * before (the reads Action Items and the Roadmap already use), read the way the big figure is.
 * A week whose 30 days start before the first stored answer is left out; the last point is the
 * window's own figure. The change compares the 30 days before, when that window was read whole.
 */
/**
 * The weekly points of a card's trend: the 30 days ending each of the four weeks before the
 * window's end, read by `value`, then the window's own figure. A week whose 30 days start before
 * the first stored answer is left out, so a client with a short history draws only what exists.
 */
export function weeklyPoints(calls: readonly AiCallRow[], end: string, latest: number, value: (inWindow: AiCallRow[]) => number | null): { points: number[]; ends: string[]; first: string; covered: (start: string) => boolean } {
  const days = calls.map((call) => dayOf(call.created_at)).filter((d): d is string => Boolean(d)).sort();
  const first = days[0] ?? end;
  const covered = (start: string) => first <= addDays(start, COVER_DAYS);
  const points: number[] = [];
  const ends: string[] = [];
  for (let week = 4; week >= 1; week -= 1) {
    const stop = addDays(end, -7 * week);
    const start = addDays(stop, -WINDOW_DAYS);
    if (!covered(start)) continue;
    const inWindow = calls.filter((call) => {
      const d = dayOf(call.created_at);
      return d != null && d > start && d <= stop;
    });
    const v = value(inWindow);
    if (v == null) continue;
    points.push(v);
    ends.push(stop);
  }
  points.push(latest);
  ends.push(end);
  return { points, ends, first, covered };
}

/** The windows' calls once each: the 30 days before, then the window. */
export function windowCalls(current: readonly AiCallRow[], previous: readonly AiCallRow[] | null): AiCallRow[] {
  const seen = new Set<string>();
  return [...(previous ?? []), ...current].filter((call) => (seen.has(call.id) ? false : (seen.add(call.id), true)));
}

export function categoryTrend(input: { category: string; latest: number; end: string; current: readonly AiCallRow[]; previous: readonly AiCallRow[] | null }): StoryTrend {
  const { category, latest, end } = input;
  const calls = windowCalls(input.current, input.previous);
  const { points, ends, first, covered } = weeklyPoints(calls, end, latest, (inWindow) => share(periodCategoryLeads(inWindow).find((lead) => lead.key === category)));
  const previousStart = addDays(end, -2 * WINDOW_DAYS);
  const before = input.previous && input.previous.length && covered(previousStart) ? share(periodCategoryLeads([...input.previous]).find((lead) => lead.key === category)) : null;
  const delta = before == null ? null : latest - before;
  const label = points.length > 1 ? `Weekly, ${dayLabel(ends[0])} to ${dayLabel(end)}` : "";
  const how = "Each point is the 30 days of answers ending that week, read the way the big figure is.";
  const tip =
    delta == null
      ? `${how} No change is shown: answers were first stored on ${dayLabel(first)}, so there is no earlier 30-day window to compare.`
      : `${how} The change compares the 30 days before the window.`;
  return { points, label, delta, since: null, tip };
}

/** The Out of Stock tab's rows the stock card counts (StockLossRow's fields it reads). */
export type StockCardRow = { asin: string; title: string | null; offline_now: boolean | null; current_oos_days: number | null; history_through: string | null };
/** One stretch of out-of-stock days (canvas_listing_offer_state_v2, the Out of Stock tab's episode view). */
export type StockStretch = { asin: string; start_day: string; end_day: string; ongoing: boolean };

/** The newest Keepa day across the rows: the day "today" means on the card. */
export function stockDay(rows: readonly StockCardRow[]): string | null {
  return rows.reduce<string | null>((top, row) => {
    const d = dayOf(row.history_through);
    return d && (!top || d > top) ? d : top;
  }, null);
}

/**
 * Catalog Health's trend: listings with no new offer on each day (Keepa daily, the
 * Out of Stock tab's stretches). A listing Keepa has not read since keeps its last state, as
 * offline_now does, so the last point is the card's "out of stock today" count.
 */
export function stockTrend(stretches: readonly StockStretch[], population: number, end: string, days = 90): StoryTrend & { counts: number[] } {
  const start = addDays(end, -(days - 1));
  const counts: number[] = [];
  const dayList: string[] = [];
  // dayList and the stretch days are ISO days, so text order is date order.
  for (let i = 0; i < days; i += 1) dayList.push(addDays(start, i));
  const byDay = dayList.map(() => new Set<string>());
  for (const s of stretches) {
    const to = s.ongoing ? end : s.end_day;
    for (let i = 0; i < dayList.length; i += 1) if (dayList[i] >= s.start_day && dayList[i] <= to) byDay[i].add(s.asin);
  }
  for (const set of byDay) counts.push(set.size);
  const points = counts.map((n) => (population > 0 ? (n * 100) / population : 0));
  const back = Math.max(0, points.length - 1 - WINDOW_DAYS);
  const delta = points.length > WINDOW_DAYS ? points[points.length - 1] - points[back] : null;
  return {
    points,
    counts,
    label: `Daily, ${dayLabel(start)} to ${dayLabel(end)}`,
    delta,
    since: delta == null ? null : `since ${dayLabel(dayList[back])}`,
    tip: "Each day counts the listings with no new offer from any seller on Amazon that day (Keepa daily). A listing Keepa has not read again keeps its last known state.",
  };
}

/** Rising, Improving or Steady from the change in points (draft words). Higher is worse for stock. */
export function trendStatus(delta: number | null, higherIsWorse: boolean): { tone: NodeStatus; word: string } | null {
  if (delta == null) return null;
  if (Math.abs(delta) < 1) return { tone: "neutral", word: "Steady" };
  const worse = higherIsWorse ? delta > 0 : delta < 0;
  return worse ? { tone: "danger", word: higherIsWorse ? "Rising" : "Falling" } : { tone: "success", word: "Improving" };
}

/** Under 1 point a change reads Steady (Brian Magazu, 10 Dec 2026): never "▼ 0.0 pts". */
export const STEADY_BELOW = 1;

/** Rising, Falling or Steady with no status color: for a share with no good-or-bad rule (draft words). */
export function trendWord(delta: number | null): { tone: NodeStatus; word: string } | null {
  if (delta == null) return null;
  if (Math.abs(delta) < STEADY_BELOW) return { tone: "neutral", word: "Steady" };
  return { tone: "neutral", word: delta > 0 ? "Rising" : "Falling" };
}

/** "▼ 13 pts", "▲ 1 pt"; "Steady" under 1 point. */
export function deltaText(delta: number): string {
  const size = Math.abs(delta);
  if (size < STEADY_BELOW) return "Steady";
  const value = String(Math.round(size));
  return `${delta > 0 ? "▲" : "▼"} ${value} ${value === "1" ? "pt" : "pts"}`;
}

/** The smallest half range a share's trend is drawn on, in points: a flat line stays flat, never a zigzag. */
export const SPARK_MIN_HALF_RANGE = 5;

/**
 * The trend's vertical range: the points' own range, widened to at least ±5 points around their
 * middle and kept inside 0 to 100, so a change of a fraction of a point draws as a flat line.
 */
export function sparkRange(points: readonly number[], half = SPARK_MIN_HALF_RANGE): { lo: number; hi: number } {
  let lo = Math.min(...points);
  let hi = Math.max(...points);
  if (hi - lo < 2 * half) {
    const mid = (lo + hi) / 2;
    lo = mid - half;
    hi = mid + half;
    if (lo < 0) [lo, hi] = [0, hi - lo];
    if (hi > 100) [lo, hi] = [lo - (hi - 100), 100];
  }
  return { lo, hi };
}

/**
 * A spoke card's weekly line (AI Search Visibility, Competitive Radar): the 30 days ending each
 * week, read by the same function as the big figure, the last point the big figure. The change
 * runs from the first point drawn; with one point there is no change.
 */
export function shareTrend(input: { latest: number; end: string; current: readonly AiCallRow[]; previous: readonly AiCallRow[] | null; value: (calls: AiCallRow[]) => number | null; how: string }): StoryTrend {
  const calls = windowCalls(input.current, input.previous);
  const { points, ends, first } = weeklyPoints(calls, input.end, input.latest, input.value);
  const delta = points.length > 1 ? input.latest - points[0] : null;
  return {
    points,
    label: points.length > 1 ? `Weekly, ${dayLabel(ends[0])} to ${dayLabel(input.end)}` : "",
    delta,
    since: delta == null ? null : `since ${dayLabel(ends[0])}`,
    tip:
      points.length > 1
        ? `${input.how} The last point is the window's own figure.`
        : `${input.how} Answers were first stored on ${dayLabel(first)}, so there is no earlier week to draw yet.`,
  };
}

/** Today's out-of-stock listings by how many days in a row they have been out (draft labels). */
const STRETCH_GROUPS = [
  { label: "More than 90 days", has: (days: number) => days > 90 },
  { label: "31 to 90 days", has: (days: number) => days > 30 && days <= 90 },
  { label: "30 days or less", has: (days: number) => days <= 30 },
];

/**
 * Catalog Health's card: the Out of Stock tab's listings out of stock today (offline_now) of all
 * monitored listings (monitoredListingsTotal: the Retail Overview's base, and the story's analysis
 * line's), and how long they have been out. Pending while the rows read.
 */
export function stockCard(read: { rows: readonly StockCardRow[]; population: number | null } | "loading" | "error"): StoryCard {
  const base = {
    key: "retail-out-of-stock-now" as const,
    kind: "out-of-stock" as const,
    title: "Out of stock on Amazon",
    subtitle: "Listings with no new offer from any seller",
    rankTitle: "Days out in a row",
    open: { spokeId: "ecommerce", subTab: "Out of Stock" },
  };
  if (read === "loading") return { ...base, status: null, big: PENDING_FIGURE_WORD, share: null, countLead: "", count: "", countUnit: "", tip: null, ranks: [] };
  if (read === "error" || !read.population) return { ...base, status: null, big: NOT_AVAILABLE, share: null, countLead: "", count: "", countUnit: "", tip: null, ranks: [] };
  const now = read.rows.filter((row) => row.offline_now === true);
  const day = stockDay(read.rows);
  // How long today's out-of-stock listings have been out (current_oos_days), largest group first.
  const groups = STRETCH_GROUPS.map((group) => ({ ...group, count: now.filter((row) => group.has(row.current_oos_days ?? 0)).length }))
    .filter((group) => group.count > 0)
    .sort((a, b) => b.count - a.count);
  const max = Math.max(1, ...groups.map((group) => group.count));
  return {
    ...base,
    status: null,
    big: shareText((now.length * 100) / read.population),
    share: (now.length * 100) / read.population,
    countLead: "",
    count: nOfM(now.length, read.population),
    countUnit: day ? ` listings on ${dayLabel(day)}` : " listings",
    tip: "Listings with no new offer from any seller on their newest Keepa day, of all monitored listings (the Retail Overview's base).",
    ranks: groups.map((group, i) => ({
      rank: i + 1,
      label: group.label,
      value: group.count / max,
      text: formatInt(group.count),
      own: false,
      tip: `${nOfM(group.count, now.length)} listings out of stock today have been out ${group.label.toLowerCase()} in a row.`,
    })),
  };
}
