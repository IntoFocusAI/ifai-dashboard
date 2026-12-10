/**
 * The #operations note (docs/change-alerts-spec.md section 6). Internal only: nothing here is ever
 * sent to a client, and no note mentions fees, retainers or prices. Draft wording; Brian Magazu
 * owns it. Gains never post. The daily job posts through SLACK_OPERATIONS_WEBHOOK_URL; the hourly
 * database check posts the same notes through the Vault secret operations_slack_webhook.
 */

import { formatInt, formatMoneyShort } from "@/lib/fender-canvas/format";
import { CHANGE_ALERT_RULES, slackBudget, BUY_BOX_FIGURE, STOCK_FIGURE, type CollectorHealth } from "./rules";
import type { AlertListing, ChangeAlert } from "./types";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const HOUR_MS = 3_600_000;

export const SHADOW_LINE = "Shadow: the client does not see this yet.";

export function dayWords(at: string): string {
  const d = new Date(at.length === 10 ? `${at}T00:00:00Z` : at);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

export function timeWords(at: string): string {
  return `${new Date(at).toISOString().slice(11, 16)} UTC`;
}

const money = (monthly: number | null | undefined) => (monthly == null ? "Not available*" : formatMoneyShort(monthly));
const plural = (n: number, one: string, many: string) => `${formatInt(n)} ${n === 1 ? one : many}`;

function listingWords(listings: readonly AlertListing[], max = 5): string {
  const shown = listings.slice(0, max).map((l, i) => `${l.asin}${l.title ? ` ${l.title}` : ""} (${money(l.monthly)}${i === 0 ? " a month, analyst estimate" : ""})`);
  const rest = listings.length - shown.length;
  return `${shown.join(", ")}${rest > 0 ? `, and ${plural(rest, "more listing", "more listings")}` : ""}.`;
}

function withShadow(a: Pick<ChangeAlert, "shadow">, text: string): string {
  return a.shadow ? `${text} ${SHADOW_LINE}` : text;
}

/** "Change alert, Fender: 2 listings went to Buy Box withheld at 16:01 UTC on 10 Dec. ..." */
export function openedText(a: ChangeAlert, brand: string, link: string, seenBefore: readonly string[] = []): string {
  const head = `Change alert, ${brand}:`;
  let body: string;
  if (a.figureKey === BUY_BOX_FIGURE && a.window === "1d") {
    const first = a.listings.reduce((t, l) => (l.since && l.since < t ? l.since : t), a.changeAt);
    const joins = new Date(Date.parse(first) + CHANGE_ALERT_RULES.confirmHours * HOUR_MS).toISOString();
    body =
      `${plural(a.listings.length, "listing", "listings")} went to Buy Box withheld at ${timeWords(first)} on ${dayWords(first)}, ${money(a.delta)} a month in all (analyst estimate). ` +
      `${listingWords(a.listings)} Confirming: joins the totals at ${timeWords(joins)} on ${dayWords(joins)} if it holds.`;
  } else if (a.figureKey === BUY_BOX_FIGURE) {
    body = `${plural(a.listings.length, "listing", "listings")} went to Buy Box withheld over the 7 days since ${dayWords(a.baseDay ?? a.changeAt)} and held for ${CHANGE_ALERT_RULES.confirmHours} hours, ${money(a.delta)} a month in all (analyst estimate). ${listingWords(a.listings)} Confirmed.`;
  } else if (a.figureKey === STOCK_FIGURE) {
    const n = a.notes as { day?: string; beforeCount?: number; afterCount?: number; population?: number };
    body =
      `out of stock on Amazon rose from ${a.before}% to ${a.after}% of monitored listings (${formatInt(n.beforeCount ?? 0)} to ${formatInt(n.afterCount ?? 0)} of ${formatInt(n.population ?? 0)}) ` +
      `from ${dayWords(a.baseDay ?? "")} to ${dayWords(n.day ?? a.changeAt)}. Confirming: confirmed if the next complete Keepa day still shows it.`;
  } else {
    body = `listing changes moved Phase 1 by ${money(a.delta)} a month (analyst estimate) since ${dayWords(a.baseDay ?? a.changeAt)}, across ${plural(a.listings.length, "listing", "listings")}. ${listingWords(a.listings)} Confirming: confirmed if the next save still shows it.`;
  }
  const seen = seenBefore.length ? ` Seen before: ${seenBefore.join("; ")}.` : "";
  return withShadow(a, `${head} ${body}${seen} Open the listings: ${link}`);
}

export function confirmedText(a: ChangeAlert, brand: string): string {
  const what = a.figureKey === STOCK_FIGURE ? `out of stock on Amazon at ${a.after}%` : `${money(a.delta)} a month (analyst estimate) on ${plural(a.listings.length, "listing", "listings")}`;
  return withShadow(a, `Confirmed, ${brand}: the change from ${dayWords(a.changeAt)} held, ${what}.`);
}

export function reversedText(a: ChangeAlert, brand: string, now: Date): string {
  const hours = Math.max(0, Math.round((now.getTime() - Date.parse(a.changeAt)) / HOUR_MS));
  return `Reversed, ${brand}: the change from ${timeWords(a.changeAt)} on ${dayWords(a.changeAt)} undid itself after ${plural(hours, "hour", "hours")}. Nothing showed to the client.`;
}

export function notRereadText(a: ChangeAlert, brand: string): string {
  const waiting = Array.isArray(a.notes.notReread) ? (a.notes.notReread as string[]) : [];
  return `Not re-read, ${brand}: ${plural(waiting.length, "listing", "listings")} in the change from ${dayWords(a.changeAt)} (${waiting.slice(0, 5).join(", ")}) ${waiting.length === 1 ? "has" : "have"} not been read again in ${CHANGE_ALERT_RULES.notRereadHours} hours, so the change stays confirming.`;
}

export function collectorQuietText(brand: string, h: CollectorHealth): string {
  const pct = h.share == null ? "none" : `${Math.round(h.share * 100)}%`;
  return `Collector quiet, ${brand}: ${pct} of listings (${formatInt(h.read)} of ${formatInt(h.total)}) were read in the last ${CHANGE_ALERT_RULES.collectorFreshHours} hours, so no new Buy Box alert opens until readings resume.`;
}

export function digestText(brand: string, extra: readonly ChangeAlert[]): string {
  return `${brand}: ${plural(extra.length, "more change", "more changes")} today (${extra.map((a) => `${a.figureKey} ${money(a.kind === "dollars" ? a.delta : null)}`).join(", ")}). See the staff view.`;
}

export function saveFailedText(lines: readonly string[]): string {
  return [`Daily figures: the save did not save every client. Nothing partial was saved.`, ...lines.map((l) => `• ${l}`)].join("\n");
}

/**
 * The notes one check produces, capped (spec section 6): only losses; at most 5 new alerts per client
 * per UTC day get their own note, the rest one digest line. Confirmed, reversed and not re-read
 * follow-ups always post.
 */
export type SlackNote = { kind: "opened" | "digest" | "confirmed" | "reversed" | "not_reread"; text: string; alert: ChangeAlert | null };

export function notesFor(
  brand: string,
  link: string,
  result: { opened: ChangeAlert[]; confirmed: ChangeAlert[]; reversed: ChangeAlert[]; notReread: ChangeAlert[] },
  postedToday: number,
  now: Date,
  seenBefore: (a: ChangeAlert) => string[] = () => [],
): SlackNote[] {
  const loss = (a: ChangeAlert) => a.direction === "loss";
  const losses = result.opened.filter(loss).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  const budget = slackBudget(postedToday, losses.length);
  const notes: SlackNote[] = losses.slice(0, budget.own).map((a) => ({ kind: "opened", text: openedText(a, brand, link, seenBefore(a)), alert: a }));
  if (budget.digest > 0) notes.push({ kind: "digest", text: digestText(brand, losses.slice(budget.own)), alert: null });
  notes.push(...result.confirmed.filter(loss).map((a) => ({ kind: "confirmed" as const, text: confirmedText(a, brand), alert: a })));
  notes.push(...result.reversed.filter(loss).map((a) => ({ kind: "reversed" as const, text: reversedText(a, brand, now), alert: a })));
  notes.push(...result.notReread.filter(loss).map((a) => ({ kind: "not_reread" as const, text: notRereadText(a, brand), alert: a })));
  return notes;
}

/** Posts one note. Returns false when it was not sent; the caller logs it and carries on. */
export async function postToSlack(webhook: string, text: string, fetcher: typeof fetch = fetch): Promise<boolean> {
  if (!webhook) return false;
  try {
    const response = await fetcher(webhook, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) });
    return response.ok;
  } catch {
    return false;
  }
}
