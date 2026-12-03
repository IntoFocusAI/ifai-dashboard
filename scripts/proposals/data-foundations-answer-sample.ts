/**
 * Worker 35.5, PROPOSAL ONLY (docs/data-foundations-audit.md). Not wired into the app, not a test.
 *
 * Read-only. Signs in with the X-16 isolation logins (IFAI_ISO_FENDER_EMAIL, IFAI_ISO_LEDLENSER_EMAIL,
 * IFAI_ISO_PASSWORD), each an Org User on one client, and only reads. Never writes to the database
 * and never prints a credential.
 *
 * For each client it saves, to an output folder OUTSIDE the repo:
 *   <client>.questions.json   every shopping question in the default window (last 30 days, all
 *                             engines) with its category, role, answers, and outcome counts
 *   <client>.sample.json      a seeded sample of stored shopping answers (answer text included),
 *                             spread over engines and question roles, comparison questions oversampled
 *   <client>.catalog.json     catalog categories (canvas_listing_catalog_category) and Amazon
 *                             categories (canvas_spec_readiness) with listing counts
 *   <client>.brands.json      brands named most in answers (primary_brand) with counts
 * The answers are judged by a person (or an agent) afterwards; this script judges nothing.
 *
 * Run from the repo root:
 *   node --experimental-strip-types --import ./scripts/register-alias.mjs \
 *     --import ./scripts/register-ts-extensions.mjs scripts/proposals/data-foundations-answer-sample.ts <outDir> [perClient]
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { answerTextQuery } from "@/lib/ai-search/answer-text";
import { questionRole } from "@/lib/ai-search/question-role";
import { callOutcome, cleanPrompt, isCommercial } from "@/lib/ai-search/run-metrics";
import { loadAiSelection } from "@/lib/ai-search/selection-load";
import type { AiCallRow } from "@/lib/ai-search/types";
import { activeClientKey, getClientSettings, resetActiveClientForTests } from "@/lib/client/active-client";
import { aliasingFetch } from "@/lib/client/column-aliases";

const CLIENTS = [
  { key: "fender", env: "IFAI_ISO_FENDER" },
  { key: "ledlenser", env: "IFAI_ISO_LEDLENSER" },
] as const;

/** A question that names two sides to choose between. */
const COMPARISON = /\s(?:vs\.?|versus|or)\s/i;

/** Small seeded random (mulberry32), so the sample can be drawn again. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], rand: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

async function signedInApi(prefix: string) {
  const email = process.env[`${prefix}_EMAIL`]?.trim();
  const password = process.env[`${prefix}_PASSWORD`] || process.env.IFAI_ISO_PASSWORD;
  if (!email || !password) return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL / publishable key not set");
  const neutral = getClientSettings(activeClientKey()).column_naming === "neutral";
  const api = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    ...(neutral ? { global: { fetch: aliasingFetch() } } : {}),
  });
  const { error } = await api.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`Isolation account sign-in refused: ${error.message}`);
  return api;
}

async function readAll(db: unknown, view: string, columns: string): Promise<Record<string, unknown>[]> {
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await (db as { from: (v: string) => { select: (c: string) => { range: (a: number, b: number) => Promise<{ data: unknown; error: { message: string } | null }> } } })
      .from(view)
      .select(columns)
      .range(from, from + 999);
    if (error) return [{ error: error.message }];
    const page = (data as Record<string, unknown>[]) ?? [];
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}

function counts(values: readonly (string | null | undefined)[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const v of values) {
    const k = v?.trim() || "(none)";
    out[k] = (out[k] ?? 0) + 1;
  }
  return Object.fromEntries(Object.entries(out).sort((a, b) => b[1] - a[1]));
}

async function one(key: string, env: string, outDir: string, perClient: number) {
  resetActiveClientForTests(key);
  const settings = getClientSettings(key);
  const api = await signedInApi(env);
  if (!api) {
    console.log(`${key}: login not set; skipped`);
    return;
  }
  try {
    const db = api.schema(settings.data_schema) as never;
    const result = await loadAiSelection(db, { mode: { kind: "month" }, windowEnd: null, engines: "all", enginesReady: true }, { citations: false });
    if (!result.ok || result.selection.read.phase !== "ready") {
      console.log(`${key}: AI selection not ready`);
      return;
    }
    const sel = result.selection;
    const calls = sel.read.snapshot.calls as AiCallRow[];
    const shopping = calls.filter((r) => isCommercial(r) && r.prompt_kind !== "probe");
    const answered = shopping.filter((r) => !["error", "probe", "unsupported"].includes(callOutcome(r)));
    console.log(`${key}: window ${sel.pillLabel}; ${calls.length} calls; ${answered.length} answered shopping calls`);

    // Every question in the window.
    const byKey = new Map<string, AiCallRow[]>();
    for (const r of shopping) byKey.set(r.prompt_key ?? "?", [...(byKey.get(r.prompt_key ?? "?") ?? []), r]);
    const questions = [...byKey.entries()]
      .map(([k, rows]) => ({
        key: k,
        prompt: cleanPrompt(rows[0]!.prompt),
        category: rows[0]!.category,
        role: questionRole(rows[0]!),
        calls: rows.length,
        outcomes: counts(rows.map((r) => callOutcome(r))),
        primary: counts(rows.map((r) => r.primary_brand)),
      }))
      .sort((a, b) => a.key.localeCompare(b.key));
    writeFileSync(`${outDir}/${key}.questions.json`, JSON.stringify(questions, null, 1));
    writeFileSync(`${outDir}/${key}.brands.json`, JSON.stringify(counts(answered.map((r) => r.primary_brand)), null, 1));

    // Sample: comparison questions oversampled (about 35% of the sample), the rest spread over engines.
    const rand = seeded(355);
    const isComparison = (r: AiCallRow) => COMPARISON.test(cleanPrompt(r.prompt));
    const comp = shuffle(answered.filter(isComparison), rand);
    const rest = shuffle(answered.filter((r) => !isComparison(r)), rand);
    const engines = [...new Set(answered.map((r) => (r.engine ?? "").toLowerCase()))].sort();
    const pickSpread = (pool: AiCallRow[], n: number) => {
      const out: AiCallRow[] = [];
      const seenQ = new Map<string, number>();
      for (let pass = 0; out.length < n && pass < 30; pass++) {
        for (const e of engines) {
          const next = pool.find((r) => (r.engine ?? "").toLowerCase() === e && !out.includes(r) && (seenQ.get(`${r.prompt_key}|${e}`) ?? 0) <= pass);
          if (next) {
            out.push(next);
            seenQ.set(`${next.prompt_key}|${e}`, (seenQ.get(`${next.prompt_key}|${e}`) ?? 0) + 1);
          }
          if (out.length >= n) break;
        }
      }
      return out;
    };
    const nComp = Math.min(comp.length, Math.round(perClient * 0.35));
    const sample = [...pickSpread(comp, nComp), ...pickSpread(rest, perClient - nComp)];
    const rows = [];
    for (const r of sample) {
      const { answer } = await answerTextQuery(db, r.id);
      rows.push({
        id: r.id,
        client: key,
        engine: (r.engine ?? "").toLowerCase(),
        prompt_key: r.prompt_key,
        prompt: cleanPrompt(r.prompt),
        category: r.category,
        role: questionRole(r),
        comparison: isComparison(r),
        outcome: callOutcome(r),
        primary_brand: r.primary_brand,
        answer,
      });
    }
    writeFileSync(`${outDir}/${key}.sample.json`, JSON.stringify(rows, null, 1));
    console.log(`${key}: sampled ${rows.length} (${nComp} comparison) over engines ${engines.join(", ")}`);

    // Catalog categories the dashboard loads.
    const catalog = await readAll(db, "canvas_listing_catalog_category", "asin,catalog_category,catalog_group");
    const spec = await readAll(db, "canvas_spec_readiness", "asin,category");
    writeFileSync(
      `${outDir}/${key}.catalog.json`,
      JSON.stringify(
        {
          catalogListings: catalog.length,
          catalogCategory: counts(catalog.map((r) => r.catalog_category as string)),
          catalogGroup: counts(catalog.map((r) => r.catalog_group as string)),
          amazonListings: spec.length,
          amazonCategory: counts(spec.map((r) => r.category as string)),
        },
        null,
        1,
      ),
    );
  } finally {
    await api.auth.signOut();
  }
}

async function main() {
  const outDir = process.argv[2];
  if (!outDir) throw new Error("usage: data-foundations-answer-sample.ts <outDir outside the repo> [perClient]");
  const perClient = Number(process.argv[3] ?? 100);
  mkdirSync(outDir, { recursive: true });
  for (const c of CLIENTS) await one(c.key, c.env, outDir, perClient);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
