/**
 * Weekly score save (decision 94, SC-05). For every client, read what Summary → Performance reads, score
 * it with consensusFromLive (the cards' own function), and call public.canvas_score_snapshot_save once
 * per client through psql. Run by .github/workflows/score-snapshots.yml.
 *
 *   node --experimental-strip-types --import ./scripts/register-alias.mjs \
 *     --import ./scripts/register-ts-extensions.mjs scripts/save-score-snapshots.ts \
 *     [--dry-run] [--client fender] [--rebuild 2026-11-23,2026-11-30,2026-12-07]
 *
 * Reads: NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY, signed in as the read-only
 * review-bot (IFAI_REVIEW_EMAIL / IFAI_REVIEW_PASSWORD, PR 273), so row-level security treats the save
 * like an Org User on each client's dashboard. Since the 23 Nov login lockdown a read without a login
 * returns no client data.
 * A client is saved only when every read loaded (missingReads). Otherwise nothing is saved for it, the
 * run fails, and #operations is told (SLACK_OPERATIONS_WEBHOOK_URL).
 * Save: SCORE_SNAPSHOT_DB_URL. Without it the script prints why and ends without saving.
 * --dry-run prints each client's scores and the SQL, and writes nothing.
 *
 * --rebuild (SC-05) re-saves past weeks whose save read only part of its inputs, from what was true
 * that week (lib/fender-canvas/score-snapshot-rebuild.ts). It overwrites saved rows, so Brian Watson
 * runs it: dry run first, then without --dry-run. Spec history needs SCORE_REBUILD_READ_DB_URL, a
 * database login that can read the command schema; the reads use it only for that one query.
 */
import { spawnSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { loadHistoryCatalog, type HistoryReadClient } from "../lib/ai-search/history-queries.ts";
import { clientProfile, listClientKeys, type ClientKey } from "../lib/client/active-client.ts";
import { runWithClient } from "../lib/client/server-client.ts";
import { loadActuationBasis } from "../lib/fender-canvas/actuation-basis-read.ts";
import {
  missingReads,
  scoreSnapshotFromReads,
  snapshotSaveSql,
  weekStartUtc,
  type ScoreSnapshot,
} from "../lib/fender-canvas/score-snapshot.ts";
import { aiRead, loadScoreSnapshotReads } from "../lib/fender-canvas/score-snapshot-reads.ts";
import {
  rebuildSnapshot,
  specRowsAsOfSql,
  windowEndAt,
  type RebuildReads,
  type StoredSnapshotRow,
} from "../lib/fender-canvas/score-snapshot-rebuild.ts";
import { getCanvasSupabase, getPublicCanvasSupabase } from "../lib/supabase/canvas-client.ts";
import { runWithViewerToken } from "../lib/supabase/server-viewer-token.ts";

function argValue(name: string): string | null {
  const index = process.argv.indexOf(name);
  if (index >= 0) return process.argv[index + 1] ?? null;
  const inline = process.argv.find((arg) => arg.startsWith(`${name}=`));
  return inline ? inline.slice(name.length + 1) : null;
}

const dryRun = process.argv.includes("--dry-run");
const dbUrl = process.env.SCORE_SNAPSHOT_DB_URL?.trim() ?? "";
const readDbUrl = process.env.SCORE_REBUILD_READ_DB_URL?.trim() ?? "";
const webhook = process.env.SLACK_OPERATIONS_WEBHOOK_URL?.trim() ?? "";
const runUrl =
  process.env.GITHUB_SERVER_URL && process.env.GITHUB_REPOSITORY && process.env.GITHUB_RUN_ID
    ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`
    : null;
const rebuildWeeks = (argValue("--rebuild") ?? "")
  .split(",")
  .map((week) => week.trim())
  .filter(Boolean);
const onlyClient = argValue("--client");
const clientKeys: ClientKey[] = listClientKeys().filter((key) => !onlyClient || key === onlyClient);

/** Tell #operations that scores were not saved. A failed post is printed; the run fails anyway. */
async function alert(lines: string[]): Promise<void> {
  const text = [
    `:warning: *Weekly score save:* ${rebuildWeeks.length ? "the re-save" : "this week's save"} did not save every client. Nothing partial was saved.`,
    ...lines.map((line) => `• ${line}`),
    runUrl ? `<${runUrl}|Open the run>` : "",
  ]
    .filter(Boolean)
    .join("\n");
  if (dryRun) {
    console.log(`Dry run, so this was not posted to Slack:\n${text}`);
    return;
  }
  if (!webhook) {
    console.log("SLACK_OPERATIONS_WEBHOOK_URL is not set, so #operations was not told.");
    return;
  }
  try {
    const response = await fetch(webhook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    if (!response.ok) console.error(`The Slack alert was not sent: Slack answered ${response.status}.`);
  } catch (error) {
    console.error(`The Slack alert was not sent: ${(error as Error).message}`);
  }
}

async function stop(line: string, exitCode: number): Promise<never> {
  console.log(line);
  if (exitCode !== 0) await alert([line]);
  process.exit(exitCode);
}

if (clientKeys.length === 0) await stop(`Unknown client "${onlyClient}". Known clients: ${listClientKeys().join(", ")}.`, 1);
if (rebuildWeeks.some((week) => !/^\d{4}-\d{2}-\d{2}$/.test(week) || weekStartUtc(new Date(`${week}T12:00:00Z`)) !== week)) {
  await stop(`--rebuild takes Mondays as YYYY-MM-DD, comma-separated. Got: ${rebuildWeeks.join(", ")}`, 1);
}
if (!dryRun && !dbUrl) {
  console.log("SCORE_SNAPSHOT_DB_URL is not set, so no scores were saved this week. Add the repository secret to turn the weekly save on.");
  process.exit(0);
}
if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)) {
  await stop("NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY is not set, so the scores could not be read. No scores were saved.", dryRun ? 0 : 1);
}

const reviewEmail = process.env.IFAI_REVIEW_EMAIL?.trim() ?? "";
const reviewPassword = process.env.IFAI_REVIEW_PASSWORD ?? "";
if (!reviewEmail || !reviewPassword) {
  await stop(
    "IFAI_REVIEW_EMAIL or IFAI_REVIEW_PASSWORD is not set. Since the 23 Nov login lockdown the reads need the review-bot login, so no scores were saved.",
    1,
  );
}
const authClient = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const { data: signIn, error: signInError } = await authClient.auth.signInWithPassword({
  email: reviewEmail,
  password: reviewPassword,
});
const viewerToken = signIn.session?.access_token ?? null;
if (signInError || !viewerToken) {
  await stop(`The review-bot sign-in failed (${signInError?.message ?? "no session"}), so no scores were saved.`, 1);
}

const commit = process.env.GITHUB_SHA ?? null;
const saves: ScoreSnapshot[] = [];
const skipped: string[] = [];

/** Read as the review-bot, inside the client's scope (brand name, schema, required spec fields). */
function asClient<T>(key: ClientKey, fn: () => Promise<T>): Promise<T> {
  return runWithViewerToken(viewerToken, () => runWithClient(key, fn));
}

function scoreLine(snapshot: ScoreSnapshot, brandName: string): string {
  return `${brandName} (${snapshot.clientKey}), week of ${snapshot.weekStart}: consensus ${snapshot.consensus ?? "none"}, foundation ${snapshot.foundation ?? "none"}, commerce ${snapshot.commerce ?? "none"}, actuation ${snapshot.actuation ?? "not included"}.`;
}

function readSpecRowsAsOf(key: ClientKey, at: string): RebuildReads["specRows"] {
  if (!readDbUrl) return null;
  const result = spawnSync("psql", [readDbUrl, "-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-c", specRowsAsOfSql(key, at)], {
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  });
  if (result.error || result.status !== 0) {
    throw new Error(`the spec history read failed: ${result.error?.message ?? result.stderr?.trim() ?? `psql exited ${result.status}`}`);
  }
  return JSON.parse(result.stdout.trim() || "[]");
}

async function weekly(): Promise<void> {
  const weekStart = weekStartUtc(new Date());
  for (const key of clientKeys) {
    const client = clientProfile(key);
    const reads = await asClient(key, () => loadScoreSnapshotReads());
    const missing = missingReads(reads);
    if (missing.length > 0) {
      skipped.push(`${client.brandName}: ${missing.join(", ")} did not load, so nothing was saved for this week.`);
      continue;
    }
    // Read and score inside the client's scope, as on that client's dashboard.
    const snapshot = scoreSnapshotFromReads(client, weekStart, reads, { commit });
    if (!snapshot) {
      skipped.push(`${client.brandName}: the retail read did not load, so there is no score to save.`);
      continue;
    }
    console.log(`${scoreLine(snapshot, client.brandName)} Reads: ${JSON.stringify(snapshot.inputs.reads)}`);
    saves.push(snapshot);
  }
}

async function rebuild(): Promise<void> {
  for (const key of clientKeys) {
    const client = clientProfile(key);
    for (const week of rebuildWeeks) {
      try {
        const result = await asClient(key, async () => {
          const { data, error } = await getPublicCanvasSupabase()
            .from("canvas_score_snapshots")
            .select("client_key,week_start,saved_at,inputs")
            .eq("client_key", client.setAsideKey)
            .eq("week_start", week)
            .maybeSingle();
          if (error) throw new Error(`the saved row did not load: ${error.message}`);
          if (!data) throw new Error("no row was saved that week, so there is nothing to rebuild from");
          const stored = data as StoredSnapshotRow;
          const catalog = await loadHistoryCatalog(getCanvasSupabase() as unknown as HistoryReadClient);
          if (catalog.phase !== "ready") throw new Error(`the AI run list did not load: ${catalog.message}`);
          const windowEnd = windowEndAt(catalog.runs, stored.saved_at);
          if (!windowEnd) throw new Error("no AI run had been published by then");
          const needsSpecs = stored.inputs?.reads?.specPages !== "ready" || stored.inputs?.foundationInputs?.requiredMarketplaceSpecs == null;
          const [ai, actuation] = await Promise.all([aiRead(windowEnd), loadActuationBasis(key)]);
          const reads: RebuildReads = { ...ai, actuation, specRows: needsSpecs ? readSpecRowsAsOf(key, stored.saved_at) : null };
          if (needsSpecs && !reads.specRows) {
            console.log(`${client.brandName} ${week}: SCORE_REBUILD_READ_DB_URL is not set, so the spec inputs cannot be rebuilt.`);
          }
          return { stored, rebuilt: rebuildSnapshot({ client, stored, reads, commit }) };
        });
        if (!result.rebuilt.ok) {
          skipped.push(`${client.brandName} ${week}: ${result.rebuilt.reason}, so it was not re-saved.`);
          continue;
        }
        const { snapshot, kept, rebuilt, checks } = result.rebuilt;
        const was = result.stored;
        console.log(`${scoreLine(snapshot, client.brandName)} Saved ${was.saved_at} as ${JSON.stringify(was.inputs?.reads ?? {})}.`);
        console.log(`  Kept as saved: ${kept.join(", ")}. Rebuilt: ${rebuilt.join(", ") || "nothing"}.`);
        for (const check of checks) console.log(`  Check: ${check}`);
        saves.push(snapshot);
      } catch (error) {
        skipped.push(`${client.brandName} ${week}: ${(error as Error).message}, so it was not re-saved.`);
      }
    }
  }
}

if (rebuildWeeks.length > 0) await rebuild();
else await weekly();

for (const line of skipped) console.log(line);

if (dryRun) {
  console.log(saves.map(snapshotSaveSql).join("\n"));
  if (skipped.length > 0) await alert(skipped);
  process.exit(skipped.length > 0 ? 1 : 0);
}

if (saves.length > 0) {
  const sql = ["\\set ON_ERROR_STOP on", "begin;", ...saves.map(snapshotSaveSql), "commit;"].join("\n");
  const result = spawnSync("psql", [dbUrl, "-X", "-q", "-v", "ON_ERROR_STOP=1"], { input: sql, encoding: "utf8" });
  if (result.error || result.status !== 0) {
    await stop(`The save failed: ${result.error?.message ?? result.stderr?.trim() ?? `psql exited ${result.status}`}`, 1);
  }
  console.log(`Saved ${saves.length} row(s).`);
}

// A client whose scores could not be read fails the run and tells #operations.
if (skipped.length > 0) await alert(skipped);
process.exit(skipped.length > 0 ? 1 : 0);
