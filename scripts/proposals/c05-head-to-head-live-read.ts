/**
 * Worker 35.2, PROPOSAL ONLY (docs/c05-head-to-head-spec.md). Not wired into the app, not a test.
 * Prints, per client, the head-to-head (matchup) questions in the date pill's default window (last
 * 30 days, all engines): who AI names first, by engine, with N of M, and short verbatim sentences
 * from stored answers that name the leader. Read through the app's own read functions.
 *
 * Read-only: it signs in with the X-16 isolation logins (IFAI_ISO_FENDER_EMAIL,
 * IFAI_ISO_LEDLENSER_EMAIL, IFAI_ISO_PASSWORD), each an Org User on one client, and only reads.
 * It never writes to the database and never prints a credential.
 *
 * Run from the repo root:
 *   node --experimental-strip-types --import ./scripts/register-alias.mjs \
 *     --import ./scripts/register-ts-extensions.mjs scripts/proposals/c05-head-to-head-live-read.ts
 */

import { createClient } from "@supabase/supabase-js";
import { answerTextQuery } from "@/lib/ai-search/answer-text";
import { brandMention, brandTermPattern } from "@/lib/ai-search/brand-words";
import { competitorTallies } from "@/lib/ai-search/competitors";
import { radarBubbleLead } from "@/lib/ai-search/radar-bubble";
import { questionRole } from "@/lib/ai-search/question-role";
import { callOutcome, cleanPrompt, engineLabel, isCommercial } from "@/lib/ai-search/run-metrics";
import { loadAiSelection } from "@/lib/ai-search/selection-load";
import type { AiCallRow } from "@/lib/ai-search/types";
import { activeClientKey, getClientSettings, resetActiveClientForTests } from "@/lib/client/active-client";
import { aliasingFetch } from "@/lib/client/column-aliases";
import { leadBrand } from "@/lib/brand-copy";

const CLIENTS = [
  { key: "fender", env: "IFAI_ISO_FENDER" },
  { key: "ledlenser", env: "IFAI_ISO_LEDLENSER" },
] as const;

/** Proposed rule (spec section 1): a comparison word splits the question into sides. */
const COMPARE = /\s+(?:vs\.?|versus|compared (?:to|with)|or)\s+/i;
/** Proposed reason cue (spec section 3): a sentence that gives a reason, not only a name. */
const REASON_CUE =
  /\b(because|due to|for its|thanks to|better|stronger|safer|superior|edge|wins|lean towards|go with|choose|pick|if you want|more \w+|longer|lighter|brighter|tougher)\b/i;
/** Not a reason: table rows, link lists, sentences that praise both sides alike, and prices (R-15). */
const NOT_REASON = /\||\bboth\b|youtube|https?:|neither|[$£€]\s?\d/i;
const ANSWERS_PER_SIDE = 8;

function credentials(prefix: string): { email: string; password: string } | null {
  const email = process.env[`${prefix}_EMAIL`]?.trim();
  const password = process.env[`${prefix}_PASSWORD`] || process.env.IFAI_ISO_PASSWORD;
  return email && password ? { email, password } : null;
}

async function signedInApi(creds: { email: string; password: string }) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL / publishable key not set");
  const neutral = getClientSettings(activeClientKey()).column_naming === "neutral";
  const api = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    ...(neutral ? { global: { fetch: aliasingFetch() } } : {}),
  });
  const { error } = await api.auth.signInWithPassword(creds);
  if (error) throw new Error(`Isolation account sign-in refused: ${error.message}`);
  return api;
}

const pct = (n: number, d: number) => (d > 0 ? `${Math.round((n * 100) / d)}%` : "n/a");

/** Own side: names the client brand (brand_name_terms) or one of its product lines. */
function ownSide(text: string, lineTerms: RegExp | null): boolean {
  return brandMention().test(text) || Boolean(lineTerms?.test(text));
}

type Matchup = { key: string; prompt: string; category: string; rivals: string[]; rows: AiCallRow[] };

/**
 * A matchup: a shopping question that splits on a comparison word into sides, one side names the
 * client brand, and another side names a brand that some stored answer in the window named most
 * (primary_brand) and that is not the client's. Rival names come only from those stored answers.
 */
function matchups(calls: readonly AiCallRow[], lineTerms: RegExp | null): { found: Matchup[]; internal: string[] } {
  const answerBrands = [...new Set(calls.map((r) => r.primary_brand?.trim()).filter((b): b is string => Boolean(b)))].filter(
    (b) => !brandMention().test(b),
  );
  const byKey = new Map<string, AiCallRow[]>();
  for (const row of calls) {
    if (!isCommercial(row) || row.prompt_kind === "probe" || !row.prompt_key) continue;
    byKey.set(row.prompt_key, [...(byKey.get(row.prompt_key) ?? []), row]);
  }
  const found: Matchup[] = [];
  const internal: string[] = [];
  for (const [key, rows] of byKey) {
    const prompt = cleanPrompt(rows[0]!.prompt);
    const head = prompt.split(/[:?]/)[0] ?? prompt;
    const sides = head.split(COMPARE).map((s) => s.trim()).filter(Boolean);
    if (sides.length < 2 || !sides.some((s) => ownSide(s, lineTerms))) continue;
    const otherSides = sides.filter((s) => !ownSide(s, lineTerms));
    const rivals = answerBrands.filter((b) => otherSides.some((s) => brandTermPattern([b])!.test(s)));
    if (rivals.length === 0) {
      internal.push(`${key} ${prompt}`);
      continue;
    }
    found.push({ key, prompt, category: rows[0]!.category ?? "", rivals, rows });
  }
  return { found: found.sort((a, b) => a.key.localeCompare(b.key)), internal };
}

type Tally = { answered: number; resolved: number; brand: number; rival: Map<string, number>; other: Map<string, number>; tie: number };

function tally(rows: readonly AiCallRow[], rivals: readonly string[]): Tally {
  const t: Tally = { answered: 0, resolved: 0, brand: 0, rival: new Map(), other: new Map(), tie: 0 };
  for (const row of rows) {
    const o = callOutcome(row);
    if (o === "error" || o === "probe" || o === "unsupported") continue;
    t.answered += 1;
    if (o === "unresolved") {
      t.tie += 1;
      continue;
    }
    t.resolved += 1;
    if (o === "fender_win" || o === "fender_win_disqualified") t.brand += 1;
    else {
      const b = row.primary_brand?.trim() || "Brand not recorded";
      const bucket = rivals.some((r) => r.toLowerCase() === b.toLowerCase()) ? t.rival : t.other;
      bucket.set(b, (bucket.get(b) ?? 0) + 1);
    }
  }
  return t;
}

function line(label: string, t: Tally, rivals: readonly string[]): string {
  const rv = rivals.map((r) => `${r} ${t.rival.get(r) ?? 0} (${pct(t.rival.get(r) ?? 0, t.resolved)})`).join(", ");
  const other = [...t.other.entries()].sort((a, b) => b[1] - a[1]).map(([b, n]) => `${b} ${n}`).join(", ");
  return `  ${label.padEnd(14)} brand ${t.brand} (${pct(t.brand, t.resolved)}) | ${rv} | other ${other || "0"} | no clear leader ${t.tie} | resolved ${t.resolved} of answered ${t.answered}`;
}

/** Sentences of a stored answer, markdown marks removed; the words are kept as written. */
function sentences(answer: string): string[] {
  return answer
    .replace(/\[(\d+)\]/g, "")
    .replace(/\*\*|__|`|#+\s/g, "")
    .split(/\n+|(?<=[.!?])\s+/)
    .map((s) => s.replace(/^[\s>*\-•\d.)]+/, "").trim())
    .filter((s) => s.length >= 40 && s.length <= 220);
}

async function reasons(api: unknown, rows: readonly AiCallRow[], leader: RegExp, other: RegExp): Promise<string[]> {
  const latest = [...rows].sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? "")).slice(0, ANSWERS_PER_SIDE);
  const picked: string[] = [];
  for (const row of latest) {
    const { answer } = await answerTextQuery(api as never, row.id);
    if (!answer) continue;
    // The leader is named in the sentence, before the other side when both are named.
    const first = (s: string) => {
      const a = s.search(leader);
      const b = s.search(other);
      return a >= 0 && (b < 0 || a < b);
    };
    const hit = sentences(answer).find((s) => first(s) && REASON_CUE.test(s) && !NOT_REASON.test(s) && !picked.some((p) => p.endsWith(s)));
    if (hit) picked.push(`[${engineLabel(row.engine)}] ${hit}`);
    if (picked.length >= 2) break;
  }
  return picked;
}

async function one(key: string, env: string) {
  const creds = credentials(env);
  if (!creds) {
    console.log(`\n## ${key}: ${env}_EMAIL or password not set; skipped`);
    return;
  }
  resetActiveClientForTests(key);
  const settings = getClientSettings(key);
  const api = await signedInApi(creds);
  try {
    const db = api.schema(settings.data_schema) as never;
    const result = await loadAiSelection(db, { mode: { kind: "month" }, windowEnd: null, engines: "all", enginesReady: true }, { citations: false });
    if (!result.ok) {
      console.log(`\n## ${key}: AI selection failed: ${result.message}`);
      return;
    }
    const sel = result.selection;
    console.log(`\n## ${key} (${leadBrand()}): window ${sel.pillLabel}; ${sel.runCount} battery runs; newest ${sel.newestRunAt}`);
    if (sel.read.phase !== "ready") {
      console.log(`AI read phase: ${sel.read.phase}`);
      return;
    }
    const calls = sel.read.snapshot.calls;
    const questionKeys = new Set(calls.filter((r) => r.prompt_key).map((r) => r.prompt_key));
    const engines = [...new Set(calls.map((r) => (r.engine ?? "").toLowerCase()))].sort();
    console.log(`questions in window: ${questionKeys.size}; engines: ${engines.map(engineLabel).join(", ")}`);
    const lineTerms = brandTermPattern(settings.product_line_terms ?? []);
    const { found, internal } = matchups(calls, lineTerms);
    console.log(`matchup questions: ${found.length}; comparisons of the brand's own products (left out): ${internal.length}`);
    for (const q of internal) {
      const rows = calls.filter((r) => r.prompt_key === q.split(" ")[0]);
      console.log(`  internal: ${q}\n${line("All engines", tally(rows, []), [])}`);
    }
    for (const m of found) {
      console.log(`\n### ${m.key} [${m.category}] role=${questionRole(m.rows[0]!)} "${m.prompt}"  rivals: ${m.rivals.join(", ")}`);
      console.log(line("All engines", tally(m.rows, m.rivals), m.rivals));
      for (const e of engines) {
        const rows = m.rows.filter((r) => (r.engine ?? "").toLowerCase() === e);
        if (rows.length) console.log(line(engineLabel(e), tally(rows, m.rivals), m.rivals));
      }
      const brandRows = m.rows.filter((r) => ["fender_win", "fender_win_disqualified"].includes(callOutcome(r)));
      const rivalRows = m.rows.filter((r) => callOutcome(r) === "competitor_win" && m.rivals.includes(r.primary_brand?.trim() ?? ""));
      const rivalWords = brandTermPattern(m.rivals)!;
      const brandWords = lineTerms ? new RegExp(`${brandMention().source}|${lineTerms.source}`, "i") : brandMention();
      for (const s of await reasons(api.schema(settings.data_schema), rivalRows, rivalWords, brandWords)) console.log(`  rival reason: ${s}`);
      for (const s of await reasons(api.schema(settings.data_schema), brandRows, brandWords, rivalWords)) console.log(`  brand reason: ${s}`);
    }
    // Rivals by answers: the Competitor Wins tally (unbranded resolved answers), with its engine split.
    const tallies = competitorTallies(calls).slice(0, 8);
    console.log(`\nrivals named first in unbranded answers (top 8, of ${tallies[0]?.resolved ?? 0} resolved):`);
    for (const t of tallies) {
      const eng = t.byEngine.map((e) => `${engineLabel(e.engine)} ${e.wins}/${e.resolved}`).join(", ");
      const cat = t.byCategory.slice(0, 3).map((c) => `${c.category} ${c.wins}/${c.resolved}`).join(", ");
      console.log(`  ${t.brand} ${t.wins} (${pct(t.wins, t.resolved)}) | top categories ${cat} | ${eng}`);
    }
    // Rival product names for the proposed question set: only names the stored answers use.
    for (const t of tallies.slice(0, 3)) {
      const rows = calls
        .filter((r) => questionRole(r) === "unbranded_discovery" && callOutcome(r) === "competitor_win" && r.primary_brand?.trim() === t.brand)
        .sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""))
        .slice(0, 15);
      const names = new Map<string, number>();
      const re = new RegExp(`\\b${t.brand}\\s+([A-Z0-9][\\w-]*(?:\\s+[A-Z0-9][\\w-]*)?)`, "g");
      for (const row of rows) {
        const { answer } = await answerTextQuery(api.schema(settings.data_schema) as never, row.id);
        for (const m of answer?.matchAll(re) ?? []) names.set(m[1]!, (names.get(m[1]!) ?? 0) + 1);
      }
      const top = [...names.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
      console.log(`  ${t.brand} products named in ${rows.length} answers it led: ${top.map(([n, c]) => `${n} ${c}`).join(", ")}`);
    }
    const repeats = new Map<string, Set<number>>();
    const runs = new Map<string, Set<string>>();
    for (const r of calls) {
      const e = (r.engine ?? "").toLowerCase();
      repeats.set(e, (repeats.get(e) ?? new Set()).add(r.repeat_no ?? 0));
      runs.set(e, (runs.get(e) ?? new Set()).add(r.audit_run_id));
    }
    console.log(`runs and repeat numbers per engine: ${[...runs.keys()].map((e) => `${engineLabel(e)} runs ${runs.get(e)!.size} repeats {${[...repeats.get(e)!].sort().join(",")}}`).join("; ")}`);
    const hero = radarBubbleLead(calls);
    console.log(`bubble hero today: ${hero?.topRival ? `${hero.topRival.brand} leads ${hero.label}: ${hero.topRival.wins} of ${hero.resolved}` : "none"}`);
    const perEngineQ = new Map<string, Set<string>>();
    for (const r of calls) {
      const e = (r.engine ?? "").toLowerCase();
      perEngineQ.set(e, (perEngineQ.get(e) ?? new Set()).add(`${r.audit_run_id}|${r.prompt_key}|${r.repeat_no}`));
    }
    console.log(`calls per engine in window: ${[...perEngineQ.entries()].map(([e, s]) => `${engineLabel(e)} ${s.size}`).join(", ")}`);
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
