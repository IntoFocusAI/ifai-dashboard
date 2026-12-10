/**
 * The #operations notes (docs/change-alerts-spec.md section 6). Internal only: nothing here is ever
 * sent to a client, and no note mentions fees, retainers or prices. Draft wording; Brian Magazu
 * owns it. Gains never post.
 *
 * When #operations hears (Brian Magazu, 10 Dec 2026):
 *   - "Confirmed" when a loss has held for 24 hours (at most 5 confirmed or grew notes per client a day);
 *   - "Grew" when a confirmed change is $5K a month or more above its last note;
 *   - one "Daily digest" per client at 16:07 UTC, only when there is something to say: changes still
 *     confirming, reversed in the last 24 hours, listings not re-read, changes past the cap, and how
 *     the longest collector outage, only when 3 or more hourly checks in a row were quiet (no note of its own).
 * A change that opens posts nothing. The daily job posts confirmed and grew notes through
 * SLACK_OPERATIONS_WEBHOOK_URL; the hourly database check posts all three kinds through the Vault
 * secret operations_slack_webhook, with the same wording (supabase/tests/change_alerts.test.sql).
 */

import { formatInt, formatMoneyShort } from "@/lib/fender-canvas/format";
import { CHANGE_ALERT_RULES, BUY_BOX_FIGURE, STOCK_FIGURE, type Announcement, type CollectorHealth } from "./rules";
import type { ChangeAlert } from "./types";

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

function withShadow(shadow: boolean, text: string): string {
  return shadow ? `${text} ${SHADOW_LINE}` : text;
}

export function confirmedText(a: ChangeAlert, brand: string): string {
  const what = a.figureKey === STOCK_FIGURE ? `out of stock on Amazon at ${a.after}%` : `${money(a.delta)} a month (analyst estimate) on ${plural(a.listings.length, "listing", "listings")}`;
  return withShadow(a.shadow, `Confirmed, ${brand}: the change from ${dayWords(a.changeAt)} held, ${what}.`);
}

/** "Grew, Fender: Buy Box withheld is now $16.0K a month (analyst estimate) on 1 listing, up $6.00K a month since the note on 10 Dec." */
export function grewText(a: ChangeAlert, brand: string, last: { delta: number; at: string | null }): string {
  const label = a.figureKey === BUY_BOX_FIGURE ? "Buy Box withheld" : "Phase 1";
  const since = last.at ? `the note on ${dayWords(last.at)}` : "the last note";
  return withShadow(
    a.shadow,
    `Grew, ${brand}: ${label} is now ${money(a.delta)} a month (analyst estimate) on ${plural(a.listings.length, "listing", "listings")}, up ${money(a.delta - last.delta)} a month since ${since}.`,
  );
}

const changes = (n: number) => plural(n, "change", "changes");
const dollarsInAll = (alerts: readonly ChangeAlert[]) => {
  const dollars = alerts.filter((a) => a.kind === "dollars");
  return dollars.length ? `, ${money(dollars.reduce((s, a) => s + a.delta, 0))} a month in all (analyst estimate)` : "";
};

/** Quiet collector checks in the last 24 hours: the longest run in a row, and the latest check's count. */
export type QuietChecks = { longestRun: number; latest: Pick<CollectorHealth, "read" | "total"> };

/** The longest run of quiet hourly checks in a row (check times in ms; two are in a row when at most collectorRunGapMinutes apart). */
export function longestQuietRun(times: readonly number[]): number {
  const sorted = [...times].sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  sorted.forEach((t, i) => {
    run = i > 0 && t - sorted[i - 1]! <= CHANGE_ALERT_RULES.collectorRunGapMinutes * 60_000 ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
}

/**
 * The daily digest for one client (the SQL canvas_change_alerts_digest writes the same text). Losses
 * only. Null when there is nothing to say: then nothing posts.
 */
export function digestFor(brand: string, alerts: readonly ChangeAlert[], now: Date, quiet: QuietChecks | null, shadow: boolean): string | null {
  const t = now.getTime();
  const losses = alerts.filter((a) => a.direction === "loss");
  const parts: string[] = [];
  const confirming = losses.filter((a) => a.status === "confirming");
  if (confirming.length) {
    const oldest = Math.min(...confirming.map((a) => Date.parse(a.changeAt)));
    const hours = Math.round((t - oldest) / HOUR_MS);
    parts.push(`${changes(confirming.length)} still confirming${dollarsInAll(confirming)}, the oldest opened ${hours === 0 ? "in the last hour" : `${plural(hours, "hour", "hours")} ago`}.`);
  }
  const reversed = losses.filter((a) => a.status === "reversed" && a.endedAt && Date.parse(a.endedAt) > t - 24 * HOUR_MS).sort((x, y) => x.changeAt.localeCompare(y.changeAt));
  if (reversed.length) {
    parts.push(`${changes(reversed.length)} reversed in the last 24 hours before showing to the client (opened ${reversed.map((a) => `${dayWords(a.changeAt)} ${timeWords(a.changeAt)}`).join(", ")}).`);
  }
  const notReread = confirming.reduce((n, a) => n + (Array.isArray(a.notes.notReread) ? a.notes.notReread.length : 0), 0);
  if (notReread > 0) {
    parts.push(`${plural(notReread, "listing", "listings")} in a confirming change ${notReread === 1 ? "has" : "have"} not been read again in ${CHANGE_ALERT_RULES.notRereadHours} hours.`);
  }
  const capped = losses.filter((a) => typeof a.notes.cappedAt === "string" && Date.parse(a.notes.cappedAt) > t - 24 * HOUR_MS);
  if (capped.length) {
    parts.push(`${changes(capped.length)} confirmed past the cap of ${CHANGE_ALERT_RULES.slackMaxNewPerClientDay} notes a day${dollarsInAll(capped)}. See the staff view.`);
  }
  if (quiet && quiet.longestRun >= CHANGE_ALERT_RULES.collectorQuietRunChecks) {
    parts.push(
      `The collector was quiet for ${plural(quiet.longestRun, "hour", "hours")} in a row in the last 24 hours, so no new Buy Box alert could open then (latest: ${formatInt(quiet.latest.read)} of ${formatInt(quiet.latest.total)} listings read in ${CHANGE_ALERT_RULES.collectorFreshHours} hours).`,
    );
  }
  return parts.length ? withShadow(shadow, `Daily digest, ${brand}: ${parts.join(" ")}`) : null;
}

export function saveFailedText(lines: readonly string[]): string {
  return [`Daily figures: the save did not save every client. Nothing partial was saved.`, ...lines.map((l) => `• ${l}`)].join("\n");
}

/** One note to post: a confirmed or grew note for one alert. */
export type SlackNote = { kind: "confirmed" | "grew"; text: string; alert: ChangeAlert };

/** The notes one check posts: its confirmed and grew announcements. Capped ones wait for the digest. */
export function notesFor(brand: string, posts: readonly Announcement[]): SlackNote[] {
  const notes: SlackNote[] = [];
  for (const p of posts) {
    if (p.post === "confirmed") notes.push({ kind: "confirmed", text: confirmedText(p.alert, brand), alert: p.alert });
    else if (p.post === "grew" && p.last) notes.push({ kind: "grew", text: grewText(p.alert, brand, p.last), alert: p.alert });
  }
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
