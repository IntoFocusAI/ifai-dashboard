/**
 * Change alerts, the daily job (docs/change-alerts-spec.md 4.2; decision 254). For every client:
 * read what the dashboard reads, save each watched figure and each listing's dollar lines with the
 * app's own code (lib/alerts/snapshot.ts), then compare with 1 and 7 days before, open, confirm,
 * reverse and expire alerts (lib/alerts/check.ts), and post confirmed and grew notes to #operations
 * (lib/alerts/slack.ts; the hourly database check posts the daily digest).
 * Run by .github/workflows/daily-figures.yml, started by pg_cron at 15:17 UTC.
 *
 *   node --experimental-strip-types --import ./scripts/register-alias.mjs \
 *     --import ./scripts/register-ts-extensions.mjs scripts/save-daily-figures.ts \
 *     [--dry-run] [--client fender] [--rebuild [--days 60]] [--replay 14]
 *
 * Reads: NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY, signed in as the read-only
 * review-bot (IFAI_REVIEW_EMAIL / IFAI_REVIEW_PASSWORD), like the weekly score save (SC-05).
 * Writes: SCORE_SNAPSHOT_DB_URL (the score_snapshot_writer login, EXECUTE on the change alert
 * functions: 20261210211031, Brian Watson). Slack: SLACK_OPERATIONS_WEBHOOK_URL.
 * A client is saved only when every read loads. Otherwise nothing is saved for it, the run fails,
 * and #operations is told.
 *
 * --dry-run    computes everything and prints it; writes nothing and posts nothing.
 * --rebuild    backfill (spec 4.3): line 2 listing rows and figure for each past day from the Buy Box
 *              history at today's rates, and the stock figure from Keepa's daily stretches, marked
 *              rebuilt. Never overwrites a real save. Use --dry-run first.
 * --replay N   dry run only: rebuilds the history in memory and runs the checks hour by hour over
 *              the last N days, printing every alert that would have opened, confirmed or reversed.
 */
import { spawnSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { runChecks, type SavedDay } from "../lib/alerts/check.ts";
import { CHANGE_ALERTS_CLIENT_VISIBLE } from "../lib/alerts/config.ts";
import { readBuyBoxHistory, readLatestSavedDayBefore, readListingReadings, readSavedDay, readStockStretches } from "../lib/alerts/reads.ts";
import { rebuildBuyBoxDay, rebuildStockFigure, replayChecks, timeline, type ReplayEvent, type ReplayPost } from "../lib/alerts/replay.ts";
import { alertFromRow, alertUpsertSql, dailySaveSql, postedTodaySql, postLogSql, recentAlertsSql, type ChangeAlertRow } from "../lib/alerts/rows.ts";
import { addDays, utcDay, type StockPoint } from "../lib/alerts/rules.ts";
import { notesFor, postToSlack, saveFailedText } from "../lib/alerts/slack.ts";
import { estimateSave, ifWithheldByAsin, stockFigure, stockSeries, withheldShareFigure, STOCK_SERIES_DAYS } from "../lib/alerts/snapshot.ts";
import type { ChangeAlert, DailyFigure, DailyListingLine } from "../lib/alerts/types.ts";
import { clientProfile, listClientKeys, type ClientKey } from "../lib/client/active-client.ts";
import { runWithClient } from "../lib/client/server-client.ts";
import { loadClientEstimates, type EstimateReadClient } from "../lib/estimates/live-inputs.ts";
import { formatMoneyShort } from "../lib/fender-canvas/format.ts";
import { monitoredListingsTotal } from "../lib/fender-canvas/monitored-listings.ts";
import { loadPortfolioRetailSnapshot } from "../lib/fender-canvas/portfolio-retail-queries.ts";
import { loadStockLossRows } from "../lib/fender-canvas/stock-loss.ts";
import { stockDay } from "../lib/story/cards.ts";
import { getCanvasSupabase } from "../lib/supabase/canvas-client.ts";
import { runWithViewerToken } from "../lib/supabase/server-viewer-token.ts";

function argValue(name: string): string | null {
  const index = process.argv.indexOf(name);
  if (index >= 0) return process.argv[index + 1] ?? null;
  const inline = process.argv.find((arg) => arg.startsWith(`${name}=`));
  return inline ? inline.slice(name.length + 1) : null;
}

const replayDays = Number(argValue("--replay") ?? 0) || 0;
const rebuild = process.argv.includes("--rebuild");
const dryRun = process.argv.includes("--dry-run") || replayDays > 0;
const rebuildDays = Number(argValue("--days") ?? 60) || 60;
const dbUrl = process.env.SCORE_SNAPSHOT_DB_URL?.trim() ?? "";
const webhook = process.env.SLACK_OPERATIONS_WEBHOOK_URL?.trim() ?? "";
const onlyClient = argValue("--client");
const clientKeys: ClientKey[] = listClientKeys().filter((key) => !onlyClient || key === onlyClient);
const commit = process.env.GITHUB_SHA ?? null;
const shadow = !CHANGE_ALERTS_CLIENT_VISIBLE;
const now = new Date();
const today = utcDay(now);

function psql(sql: string, opts: { tuples?: boolean } = {}): string {
  const args = [dbUrl, "-X", "-q", "-v", "ON_ERROR_STOP=1", ...(opts.tuples ? ["-A", "-t"] : [])];
  const result = spawnSync("psql", args, { input: sql, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  if (result.error || result.status !== 0) throw new Error(result.error?.message ?? result.stderr?.trim() ?? `psql exited ${result.status}`);
  return result.stdout.trim();
}

async function tellOperations(text: string): Promise<boolean> {
  if (dryRun) {
    console.log(`  [Slack, not posted in a dry run] ${text}`);
    return false;
  }
  const sent = await postToSlack(webhook, text);
  if (!sent) console.log(`  [Slack not sent${webhook ? "" : ": SLACK_OPERATIONS_WEBHOOK_URL is not set"}] ${text}`);
  return sent;
}

async function stop(line: string, exitCode: number): Promise<never> {
  console.log(line);
  if (exitCode !== 0) await tellOperations(saveFailedText([line]));
  process.exit(exitCode);
}

if (clientKeys.length === 0) await stop(`Unknown client "${onlyClient}". Known clients: ${listClientKeys().join(", ")}.`, 1);
if (!dryRun && !dbUrl) {
  console.log("SCORE_SNAPSHOT_DB_URL is not set, so no daily figures were saved. Add the repository secret to turn the daily save on.");
  process.exit(0);
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!url || !anon) await stop("NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY is not set, so nothing could be read. Nothing was saved.", dryRun ? 0 : 1);
const email = process.env.IFAI_REVIEW_EMAIL?.trim() ?? "";
const password = process.env.IFAI_REVIEW_PASSWORD ?? "";
if (!email || !password) await stop("IFAI_REVIEW_EMAIL or IFAI_REVIEW_PASSWORD is not set; the reads need the review-bot login. Nothing was saved.", 1);
const auth = createClient(url!, anon!, { auth: { persistSession: false, autoRefreshToken: false } });
const { data: signIn, error: signInError } = await auth.auth.signInWithPassword({ email, password });
const token = signIn.session?.access_token ?? null;
if (signInError || !token) await stop(`The review-bot sign-in failed (${signInError?.message ?? "no session"}). Nothing was saved.`, 1);

const asClient = <T>(key: ClientKey, fn: () => Promise<T>): Promise<T> => runWithViewerToken(token, () => runWithClient(key, fn));
const money = (v: number | null | undefined) => (v == null ? "Not available*" : formatMoneyShort(v));

type ClientReads = {
  figures: DailyFigure[];
  lines: DailyListingLine[];
  readings: Awaited<ReturnType<typeof readListingReadings>>;
  stock: StockPoint[] | null;
  ifWithheld: ReturnType<typeof ifWithheldByAsin>;
  titles: Map<string, string | null>;
};

/** Every read the save needs, for one client. Throws on any failed read. */
async function readClient(key: ClientKey, setAside: string): Promise<ClientReads> {
  const settings = clientProfile(key).settings;
  const [est, readings, snapshot, stockRows] = await Promise.all([
    loadClientEstimates(getCanvasSupabase() as unknown as EstimateReadClient, settings, today, now),
    readListingReadings(),
    loadPortfolioRetailSnapshot(),
    loadStockLossRows(),
  ]);
  if (!stockRows.available) throw new Error("the Out of Stock rows did not load");
  const population = monitoredListingsTotal(snapshot);
  const end = stockDay(stockRows.rows);
  const stock = end && population ? stockSeries(await readStockStretches(end, STOCK_SERIES_DAYS), population, end) : null;
  const ctx = { clientKey: setAside, day: today, commitSha: commit, dataAsOf: now.toISOString() };
  const saved = estimateSave(ctx, est, readings);
  const figures = [...saved.figures];
  const stockFig = stockFigure(ctx, stockRows.rows, population, stock);
  if (stockFig) figures.push(stockFig);
  const counts = snapshot.suppressedListings.detail?.counts;
  const withheld = withheldShareFigure(ctx, counts ? { withheld: counts.withheld, population: counts.population } : null);
  if (withheld) figures.push(withheld);
  return { figures, lines: saved.lines, readings, stock, ifWithheld: ifWithheldByAsin(est), titles: new Map(est.inputs.map((l) => [l.asin, l.title ?? null])) };
}

function describe(a: ChangeAlert): string {
  const what = a.kind === "dollars" ? `${a.direction === "loss" ? "+" : ""}${money(a.delta)} a month` : `${a.delta > 0 ? "+" : ""}${a.delta} points (${a.before}% to ${a.after}%)`;
  const listings = a.listings.length ? ` ${a.listings.length} listing(s): ${a.listings.slice(0, 4).map((l) => `${l.asin} ${money(l.monthly)}`).join(", ")}` : "";
  return `${a.figureKey} ${a.window} ${a.direction} ${what}, status ${a.status}${listings}`;
}

const failed: string[] = [];

async function daily(): Promise<void> {
  for (const key of clientKeys) {
    const profile = clientProfile(key);
    const setAside = profile.setAsideKey;
    console.log(`\n${profile.brandName} (${setAside}), ${today}`);
    let reads: ClientReads;
    let base: SavedDay | null = null;
    let weekAgo: SavedDay | null = null;
    try {
      reads = await asClient(key, () => readClient(key, setAside));
    } catch (error) {
      failed.push(`${profile.brandName}: ${(error as Error).message}, so nothing was saved for ${today}.`);
      continue;
    }
    try {
      const baseDay = await asClient(key, () => readLatestSavedDayBefore(setAside, today));
      base = baseDay ? await asClient(key, () => readSavedDay(setAside, baseDay)) : null;
      weekAgo = await asClient(key, () => readSavedDay(setAside, addDays(today, -7)));
    } catch (error) {
      // Before the migration is applied a dry run reads no earlier saves: no comparison, as on day one.
      if (dryRun) console.log(`  Earlier saves not read (${(error as Error).message}); comparing with nothing.`);
      else {
        failed.push(`${profile.brandName}: ${(error as Error).message}, so nothing was saved for ${today}.`);
        continue;
      }
    }
    for (const f of reads.figures) console.log(`  ${f.figureKey}: ${f.display ?? "Not available*"}${f.n != null ? ` (N ${f.n} of ${f.m})` : ""}`);
    console.log(`  ${reads.lines.length} listing line rows; 1-day base ${base?.day ?? "none"}; 7-day base ${weekAgo?.day ?? "none"}.`);

    const recent: ChangeAlert[] = dbUrl
      ? (JSON.parse(psql(recentAlertsSql(setAside, new Date(now.getTime() - 14 * 86_400_000).toISOString()), { tuples: true }) || "[]") as ChangeAlertRow[]).map(alertFromRow)
      : [];
    const todaySave: SavedDay = { day: today, lines: reads.lines, buyBox: new Map(reads.lines.filter((l) => l.lineId === "buy_box").map((l) => [l.asin, l])), commitSha: commit };
    const postedToday = dbUrl ? Number(psql(postedTodaySql(setAside), { tuples: true }) || 0) : 0;
    const result = runChecks({ clientKey: setAside, now, shadow, readings: reads.readings, base, today: todaySave, weekAgo, stock: reads.stock, runDay: today, recent, postedToday }, "daily");
    // Opening, reversing and not re-read post nothing here: the hourly check's daily digest reports them.
    for (const a of result.opened) console.log(`  opened (no Slack note): ${describe(a)}`);
    for (const a of result.confirmed) console.log(`  confirmed: ${describe(a)}`);
    for (const a of result.reversed) console.log(`  reversed (in the next digest): ${describe(a)}`);
    for (const p of result.posts.filter((n) => n.post === "capped")) console.log(`  past the cap (in the next digest): ${describe(p.alert)}`);
    // The hourly check posts the collector-quiet note (once a day); the daily run only logs it.
    if (result.collector.quiet) console.log(`  collector quiet: ${result.collector.read} of ${result.collector.total} read in 26 hours, so no Buy Box alert opened`);

    if (!dryRun) {
      try {
        psql(["\\set ON_ERROR_STOP on", "begin;", dailySaveSql(setAside, today, reads.figures, reads.lines), ...result.upserts.map(alertUpsertSql), "commit;"].join("\n"));
        console.log(`  Saved ${reads.figures.length} figures, ${reads.lines.length} listing lines, ${result.upserts.length} alert change(s).`);
      } catch (error) {
        failed.push(`${profile.brandName}: the save failed (${(error as Error).message}).`);
        continue;
      }
    }

    for (const note of notesFor(profile.brandName, result.posts)) {
      const sent = await tellOperations(note.text);
      if (!dryRun) psql(postLogSql(setAside, note.kind, note.text, sent, { figureKey: note.alert.figureKey, changeAt: note.alert.changeAt }));
    }
  }
}

/** Backfill and replay share the rebuild: past days from history, at today's rates. */
async function rebuildClient(key: ClientKey): Promise<void> {
  const profile = clientProfile(key);
  const setAside = profile.setAsideKey;
  const days = replayDays > 0 ? replayDays + 8 : rebuildDays;
  const from = addDays(today, -days);
  console.log(`\n${profile.brandName} (${setAside}): ${replayDays > 0 ? `replay of the last ${replayDays} days` : `rebuild from ${from}`}`);
  const { reads, history } = await asClient(key, async () => {
    const r = await readClient(key, setAside);
    const h = await readBuyBoxHistory(profile.settings.buy_box_history_table, new Date(Date.parse(`${from}T00:00:00Z`) - 8 * 86_400_000));
    return { reads: r, history: h };
  });
  const tl = timeline(history);
  const firstHistory = history.reduce<string | null>((min, r) => (!min || r.at < min ? r.at : min), null);
  console.log(`  ${history.length} Buy Box history rows for ${tl.size} listings since ${firstHistory?.slice(0, 10) ?? "none"}; ${reads.ifWithheld.size} listings priced at today's rates.`);
  const saves = new Map<string, SavedDay>();
  const sql: string[] = [];
  const firstDay = firstHistory ? addDays(firstHistory.slice(0, 10), 1) : today;
  const stockByDay = new Map((reads.stock ?? []).map((p) => [p.day, p]));
  for (let day = from; day < today; day = addDays(day, 1)) {
    const figures: DailyFigure[] = [];
    let lines: DailyListingLine[] = [];
    if (day >= firstDay) {
      const rebuilt = rebuildBuyBoxDay(setAside, day, tl, reads.ifWithheld, reads.titles);
      saves.set(day, rebuilt.saved);
      figures.push(...rebuilt.figures);
      lines = rebuilt.lines;
    }
    const point = stockByDay.get(day);
    if (point) figures.push(rebuildStockFigure(setAside, point));
    if (!figures.length) continue;
    if (replayDays === 0) {
      const bb = figures.find((f) => f.figureKey === "line:buy_box");
      console.log(`  ${day}: line 2 ${bb ? `${money(bb.mid)} a year, ${bb.n} of ${bb.m} withheld counted` : "no history"}; out of stock ${point ? `${point.share.toFixed(2)}% (${point.count} of ${point.population})` : "no line"}; ${lines.length} listing rows`);
    }
    sql.push(dailySaveSql(setAside, day, figures, lines, true));
  }
  if (replayDays > 0) {
    const replay = replayChecks({ clientKey: setAside, from: addDays(today, -replayDays), to: now, tl, saves, stock: reads.stock, titles: reads.titles, brand: profile.brandName });
    printReplay(replay.events);
    printPosts(replay.events, replay.posts, replay.oldQuietNotes);
    console.log(`  Collector guard: quiet in ${replay.quietHours} of ${replay.hours} hourly checks (under 90% of listings read in 26 hours).`);
    const final = replay.alerts.filter((a) => a.direction === "loss");
    console.log(`  Loss alerts at the end: ${final.map((a) => `${a.figureKey} ${a.window} ${a.changeAt.slice(0, 16)} ${a.status}`).join("; ") || "none"}`);
    return;
  }
  if (dryRun) {
    console.log(`  Dry run: would write ${sql.length} day(s) with rebuilt = true (a day with a real save is skipped by canvas_daily_save).`);
    return;
  }
  psql(["\\set ON_ERROR_STOP on", "begin;", ...sql, "commit;"].join("\n"));
  console.log(`  Rebuilt ${sql.length} day(s).`);
}

function printReplay(events: ReplayEvent[]): void {
  const shown = events.filter((e) => e.kind !== "expired");
  if (!shown.length) console.log("  No alert would have opened.");
  for (const e of shown) console.log(`  ${e.at.slice(0, 16).replace("T", " ")} ${e.kind}${e.alert ? `: ${describe(e.alert)}` : ` (${e.note})`}`);
}

/** What #operations would have heard: the rule of 10 Dec 2026, against the earlier one (a note per open, confirm, reversal, not re-read). */
function printPosts(events: ReplayEvent[], posts: ReplayPost[], oldQuietNotes: number): void {
  for (const p of posts) console.log(`  [Slack ${p.kind}] ${p.at.slice(0, 16).replace("T", " ")} ${p.text}`);
  const count = (kind: ReplayPost["kind"]) => posts.filter((p) => p.kind === kind).length;
  const loss = (kind: ReplayEvent["kind"]) => events.filter((e) => e.kind === kind && e.alert?.direction === "loss").length;
  console.log(`  Slack under the new rule: ${posts.length} posts (${count("confirmed")} confirmed, ${count("grew")} grew, ${count("digest")} digest; the collector has no note of its own).`);
  console.log(`  Slack under the earlier rule: ${loss("opened") + loss("confirmed") + loss("reversed") + loss("not_reread") + oldQuietNotes} posts (${loss("opened")} opened, ${loss("confirmed")} confirmed, ${loss("reversed")} reversed, ${loss("not_reread")} not re-read, ${oldQuietNotes} collector quiet).`);
}

if (rebuild || replayDays > 0) {
  for (const key of clientKeys) {
    try {
      await rebuildClient(key);
    } catch (error) {
      failed.push(`${clientProfile(key).brandName}: ${(error as Error).message}`);
    }
  }
} else await daily();

for (const line of failed) console.log(line);
if (failed.length > 0) await tellOperations(saveFailedText(failed));
process.exit(failed.length > 0 ? 1 : 0);
