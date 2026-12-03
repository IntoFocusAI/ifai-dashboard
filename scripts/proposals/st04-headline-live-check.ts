/**
 * Worker 35.1, PROPOSAL ONLY (docs/st04-headline-spec.md). Not wired into the app, not a test.
 * Prints the inputs the ST-04 headline templates need, per client, from live data, through the
 * app's own read functions: the date pill's default window (last 30 days, all engines), the
 * Category Battlecards lead rule, the summary rates, and the analyst estimates.
 *
 * Read-only: it signs in with the X-16 isolation logins (IFAI_ISO_FENDER_EMAIL,
 * IFAI_ISO_LEDLENSER_EMAIL, IFAI_ISO_PASSWORD), each an Org User on one client, and only reads.
 * It never writes to the database and never prints a credential.
 *
 * Run from the repo root:
 *   node --experimental-strip-types --import ./scripts/register-alias.mjs \
 *     --import ./scripts/register-ts-extensions.mjs scripts/proposals/st04-headline-live-check.ts
 */

import { createClient } from "@supabase/supabase-js";
import { periodCategoryLeads, strongestCategoryStanding, weakestCategoryStanding } from "@/lib/ai-search/category-standing";
import { loadAiSelection } from "@/lib/ai-search/selection-load";
import { loadAiSearchRead } from "@/lib/ai-search/queries";
import { summarizeRun } from "@/lib/ai-search/summary";
import { MIN_COMPARABLE_RESOLVED } from "@/lib/ai-search/run-metrics";
import { activeClientKey, getClientSettings, resetActiveClientForTests } from "@/lib/client/active-client";
import { aliasingFetch } from "@/lib/client/column-aliases";
import { leadBrand } from "@/lib/brand-copy";
import { loadClientEstimates } from "@/lib/estimates/live-inputs";
import { withAiEstimates } from "@/lib/estimates/ai-gap-read";

const CLIENTS = [
  { key: "fender", env: "IFAI_ISO_FENDER" },
  { key: "ledlenser", env: "IFAI_ISO_LEDLENSER" },
] as const;

/** The same sign-in the X-16 isolation tests use (e2e/isolation-accounts.ts), without its env loader. */
function credentials(prefix: string): { email: string; password: string } | null {
  const email = process.env[`${prefix}_EMAIL`]?.trim();
  const password = process.env[`${prefix}_PASSWORD`] || process.env.IFAI_ISO_PASSWORD;
  return email && password ? { email, password } : null;
}

async function signedInApi(creds: { email: string; password: string }) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL / publishable key not set");
  // A brand whose views use brand-neutral column names gets them translated, as getCanvasSupabase does.
  const neutral = getClientSettings(activeClientKey()).column_naming === "neutral";
  const api = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    ...(neutral ? { global: { fetch: aliasingFetch() } } : {}),
  });
  const { error } = await api.auth.signInWithPassword(creds);
  if (error) throw new Error(`Isolation account sign-in refused: ${error.message}`);
  return { api };
}

const pct = (n: number, d: number) => (d > 0 ? `${((n * 100) / d).toFixed(1)}%` : "n/a");

async function one(key: string, env: string) {
  const creds = credentials(env);
  if (!creds) {
    console.log(`\n## ${key}: ${env}_EMAIL or password not set; skipped`);
    return;
  }
  resetActiveClientForTests(key);
  const settings = getClientSettings(key);
  const { api } = await signedInApi(creds);
  try {
    const db = api.schema(settings.data_schema) as never;
    const started = Date.now();
    const result = await loadAiSelection(
      db,
      { mode: { kind: "month" }, windowEnd: null, engines: "all", enginesReady: true },
      { citations: true },
    );
    console.log(`\n## ${key} (${leadBrand()})  read in ${((Date.now() - started) / 1000).toFixed(0)} s`);
    if (!result.ok) {
      const raw = api.schema(settings.data_schema);
      const run = await raw.from("canvas_ai_current_run").select("audit_run_id,published_at,completed_at");
      const runs = await raw.from("canvas_ai_history_runs").select("*").limit(3);
      console.log(`AI selection failed: ${result.message}`);
      console.log(`canvas_ai_current_run: ${run.error ? run.error.message : JSON.stringify(run.data)}`);
      console.log(`canvas_ai_history_runs: ${runs.error ? runs.error.message : `${(runs.data ?? []).length} rows`}`);
      const direct = await loadAiSearchRead(db);
      console.log(`loadAiSearchRead: ${direct.phase}${direct.phase === "error" ? `: ${direct.message}` : ""}`);
      return;
    }
    const sel = result.selection;
    console.log(`window: ${sel.pillLabel}; battery runs ${sel.runCount}; newest ${sel.newestRunAt}`);
    if (sel.read.phase !== "ready") {
      console.log(`AI read phase: ${sel.read.phase}`);
      return;
    }
    const snap = sel.read.snapshot;
    const summary = summarizeRun(snap);
    const u = summary.roles.unbranded;
    const b = summary.roles.branded;
    console.log(`unbranded named first: ${u.fenderWins} of ${u.resolved} (${pct(u.fenderWins, u.resolved)})`);
    console.log(`branded named first: ${b.fenderWins} of ${b.resolved} (${pct(b.fenderWins, b.resolved)})`);
    console.log(`top rival overall: ${summary.topCompetitor ? `${summary.topCompetitor.brand} ${summary.topCompetitor.wins} of ${summary.topCompetitor.resolved}` : "none"}`);

    const leads = periodCategoryLeads(snap.calls);
    console.log(`\ncategories (floor ${MIN_COMPARABLE_RESOLVED} resolved):`);
    console.log("key | label | status | brand first | rival | rival first | resolved | asked | margin pts (rival - brand)");
    for (const l of leads) {
      const rw = l.topRival?.wins ?? 0;
      const m = l.resolved > 0 ? (((rw - l.fenderLeads) * 100) / l.resolved).toFixed(1) : "n/a";
      console.log(
        `${l.key} | ${l.label} | ${l.status} | ${l.fenderLeads} (${pct(l.fenderLeads, l.resolved)}) | ${l.topRival?.brand ?? "-"} | ${rw} (${pct(rw, l.resolved)}) | ${l.resolved} | ${l.asked} | ${m}`,
      );
    }
    const weak = weakestCategoryStanding(leads);
    const strong = strongestCategoryStanding(leads);
    console.log(`\nweakest: ${weak.standing ? `${weak.standing.lead.label} vs ${weak.standing.lead.topRival?.brand} ${weak.standing.marginPts.toFixed(1)} pts` : weak.missing}`);
    console.log(`strongest: ${strong.standing ? `${strong.standing.lead.label} ${strong.standing.marginPts.toFixed(1)} pts` : strong.missing}`);

    const est = await loadClientEstimates(db, settings as never);
    const joined = withAiEstimates({ phase: "ready", estimates: est }, sel.read);
    const lines = joined?.phase === "ready" ? joined.estimates.lines : est.lines;
    console.log(`\nestimates (data as of ${est.dataAsOf}; ${est.listingCount} listings): id | status | yearly low/mid/high | monthly mid | listings priced`);
    const fmtD = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
    const ph = est.phase1;
    console.log(
      `phase_1: ${ph.status} ${ph.range ? `${fmtD(ph.range.low)} / ${fmtD(ph.range.mid)} / ${fmtD(ph.range.high)}; monthly mid ${fmtD(ph.range.mid / 12)} (${fmtD(ph.range.low / 12)} to ${fmtD(ph.range.high / 12)})` : "-"}`,
    );
    const ai = joined?.phase === "ready" ? joined.estimates.ai : undefined;
    if (ai && ai.phase === "ready") {
      for (const [name, line] of Object.entries(ai)) {
        const r = (line as { range?: { low: number; mid: number; high: number } | null })?.range;
        if (r) console.log(`AI line ${name}: yearly ${fmtD(r.low)} / ${fmtD(r.mid)} / ${fmtD(r.high)}; monthly mid ${fmtD(r.mid / 12)}`);
      }
    } else console.log(`AI lines: ${ai?.phase ?? "not joined"}`);
    const byListing = [...est.byListing.values()];
    for (const line of lines) {
      const n = byListing.filter((e) => (e.lines[line.lineId]?.mid ?? 0) > 0).length;
      console.log(`  ${line.lineId}: listings with dollars ${n}`);
    }
    for (const line of lines) {
      const r = line.range;
      const fmt = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
      console.log(
        `${line.lineId} | ${line.status}${line.asterisk ? "*" : ""} | ${r ? `${fmt(r.low)} / ${fmt(r.mid)} / ${fmt(r.high)}` : "-"} | ${r ? fmt(r.mid / 12) : "-"} | ${line.listings?.length ?? 0} | inTotal=${line.countsInTotal}`,
      );
    }
  } finally {
    await api.auth.signOut();
  }
}

async function main() {
  for (const c of CLIENTS) await one(c.key, c.env);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
