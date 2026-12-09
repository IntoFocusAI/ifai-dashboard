/**
 * A-12 answer brand reader on Anthropic's Message Batches API (FDD A-12; spec docs/answer-brand-reader.md,
 * "Running on the Batch API"). Run every 30 minutes by .github/workflows/a12-batch-reader.yml. Each run:
 *
 *   (a) collects every batch it submitted that has ended (command.ai_answer_reader_batches);
 *   (b) applies the reader's checks and rule 9 (lib/a12/reader-rules.ts, the wrench's own code);
 *   (c) submits the next step as one follow-up batch: a second try for a reply that failed its checks, and
 *       Sonnet for an unsure / "not an answer" / twice-failed Haiku reading;
 *   (d) upserts the finished readings into command.ai_answer_readings (the only reading table it writes);
 *   (e) submits a new Haiku batch for the due queue (command.ai_answer_reader_queue), leaving out calls that
 *       are already in a batch in flight.
 *
 *   node --experimental-strip-types --import ./scripts/register-alias.mjs \
 *     --import ./scripts/register-ts-extensions.mjs scripts/a12-batch-reader.ts [options]
 *
 * Options:
 *   --days N            queue window in days (default 30, the dashboard's default window; at most 90)
 *   --max-requests N    new readings submitted this run (default 1500); follow-ups of earlier batches are
 *                       always submitted
 *   --rules-refresh     also re-read rows read under another rules version
 *   --client KEY        one client only
 *   --dry-run           write nothing to the database: submit, wait for the batches here, print the readings
 *   --call-ids a,b,c    (with --dry-run) read these calls whatever their state
 *   --regression N      (with --dry-run) read the first N answers of scripts/fixtures/a12-regression.json and
 *                       compare with the v4 readings and the expected verdicts stored there
 *   --out FILE          (with --dry-run) write the readings and the comparison as JSON
 *   --input FILE        (with --dry-run) read the calls from a JSON file of command.ai_answer_reader_queue rows
 *                       instead of the database (then no Supabase key is needed)
 *
 * Env: ANTHROPIC_API_KEY, NEXT_PUBLIC_SUPABASE_URL (or SUPABASE_URL), SUPABASE_SERVICE_ROLE_KEY.
 * Exits non-zero on a real failure (database or API error, a batch whose every request errored); a reading
 * that fails its checks is not a run failure (it is saved as failed and retried, as in the wrench).
 */
import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@supabase/supabase-js";
import { readFileSync, writeFileSync } from "node:fs";
import {
  addUsage,
  advance,
  BATCH_READER_VERSION,
  batchCostUsd,
  type CallRow,
  type Final,
  type Item,
  keyOf,
  planFirstRequests,
  readingRow,
  requestParams,
  type RequestResult,
  type UsageByModel,
} from "../lib/a12/batch-reader.ts";
import { foldReadingBrands, spellingBook, type SpellingBook } from "../lib/a12/brand-spellings.ts";
import { rulesVersion } from "../lib/a12/reader-rules.ts";

// Options -------------------------------------------------------------------------------------------------
const argv = process.argv.slice(2);
const opt = (name: string) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};
const flag = (name: string) => argv.includes(name);
const num = (v: string | undefined, d: number, lo: number, hi: number) => {
  const n = Number(v);
  return Number.isFinite(n) && v !== undefined && v !== "" ? Math.max(lo, Math.min(hi, Math.floor(n))) : d;
};
const dryRun = flag("--dry-run");
const days = num(opt("--days"), 30, 1, 90);
const maxRequests = num(opt("--max-requests"), 1500, 1, 50000);
const rulesRefresh = flag("--rules-refresh");
const clientKey = opt("--client") || null;
const regressionN = num(opt("--regression"), 0, 0, 144);
const outFile = opt("--out");
const inputFile = opt("--input");
let onlyIds: string[] | null = (opt("--call-ids") || "").split(",").map((s) => s.trim()).filter(Boolean);
if (!onlyIds.length) onlyIds = null;

const BATCH_CHUNK = 4000; // requests per batch (rules + answer is about 8 KB a request; the API takes 256 MB)
const PAGE = 500; // queue rows per database call (each call stays well under the 8-second statement limit)
const RV = rulesVersion();
const runUrl =
  process.env.GITHUB_SERVER_URL && process.env.GITHUB_RUN_ID
    ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`
    : null;

const sbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!process.env.ANTHROPIC_API_KEY) fail("ANTHROPIC_API_KEY is not set.");
const offline = dryRun && !!inputFile;
if (!offline && (!sbUrl || !sbKey)) fail("NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not set.");

const anthropic = new Anthropic();
const sb = offline ? null : createClient(sbUrl as string, sbKey as string, { auth: { persistSession: false, autoRefreshToken: false } });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const command = (sb ? sb.schema("command") : null) as any;
const inputRows: CallRow[] | null = offline ? JSON.parse(readFileSync(inputFile as string, "utf8")) : null;

let realFailures = 0;
function fail(msg: string): never {
  console.error("::error::" + msg);
  process.exit(1);
}
function problem(msg: string) {
  realFailures++;
  console.error("::error::" + msg);
}
const log = (...a: unknown[]) => console.log(...a);

// Database ------------------------------------------------------------------------------------------------
async function queuePage(args: Record<string, unknown>): Promise<CallRow[]> {
  if (inputRows) {
    // Offline dry run: the listed calls from the input file (one page).
    const ids = (args.p_call_ids as string[] | undefined) ?? inputRows.map((r) => r.call_id);
    return Number(args.p_offset || 0) ? [] : inputRows.filter((r) => ids.includes(r.call_id));
  }
  const { data, error } = await command.rpc("ai_answer_reader_queue", { p_rules_version: RV, ...args });
  if (error) throw new Error("queue read failed: " + error.message);
  return (data || []) as CallRow[];
}

/** The due queue, page by page, until `want` rows that need a model call are found or it runs out. */
async function dueQueue(skip: string[], want: number): Promise<CallRow[]> {
  const rows: CallRow[] = [];
  const inputs = new Set<string>();
  for (let offset = 0; ; offset += PAGE) {
    const page = await queuePage({
      p_days: days,
      p_client_keys: clientKey ? [clientKey] : null,
      p_rules_refresh: rulesRefresh,
      p_skip: skip.length ? skip : null,
      p_limit: PAGE,
      p_offset: offset,
    });
    rows.push(...page);
    for (const r of page) if (!r.error_marked && String(r.answer_text || "").trim() && !r.reusable) inputs.add(r.ih);
    if (page.length < PAGE || inputs.size > want) return rows;
  }
}

/** Current rows for listed calls (any state), for collecting a batch. */
async function callsByKey(keys: string[]): Promise<Map<string, CallRow>> {
  const out = new Map<string, CallRow>();
  const ids = [...new Set(keys.map((k) => k.split("/").slice(2).join("/")))];
  for (let i = 0; i < ids.length; i += PAGE) {
    const chunk = ids.slice(i, i + PAGE);
    for (let offset = 0; ; offset += PAGE) {
      const page = await queuePage({ p_call_ids: chunk, p_force: true, p_reuse: false, p_limit: PAGE, p_offset: offset, p_days: 90 });
      for (const r of page) out.set(keyOf(r), r);
      if (page.length < PAGE) break;
    }
  }
  return out;
}

/**
 * Each client's brand spellings and how often the readings use them (command.ai_answer_brand_spellings), so a
 * reading saves "Boss" rather than "BOSS" (and "PRS" rather than "Paul Reed Smith"). Read once per run; if the read fails, readings save as written.
 */
let spellings: SpellingBook | null = null;
async function loadSpellings(): Promise<SpellingBook> {
  if (spellings) return spellings;
  const { data, error } = await command.rpc("ai_answer_brand_spellings", { p_client_keys: clientKey ? [clientKey] : null });
  if (error) {
    console.log("::warning::brand spellings read failed, readings save as written: " + error.message);
    spellings = new Map();
  } else {
    // Staff brand merge rules (command.brand_alias_rules); without them the automatic merges still apply.
    const rules = await command.from("brand_alias_rules").select("client_key,rule,brand,alias");
    if (rules.error) console.log("::warning::brand merge rules read failed: " + rules.error.message);
    spellings = spellingBook(data || [], rules.data || []);
  }
  return spellings;
}

async function upsertReadings(rows: ReturnType<typeof readingRow>[]): Promise<number> {
  if (dryRun || !rows.length) return 0;
  const book = await loadSpellings();
  let n = 0;
  for (let i = 0; i < rows.length; i += 200) {
    const chunk = rows.slice(i, i + 200).map((row) => foldReadingBrands(row, book));
    const { error } = await command.from("ai_answer_readings").upsert(chunk, { onConflict: "client_key,call_source,call_id" });
    if (error) {
      problem("saving readings failed: " + error.message);
      continue;
    }
    n += chunk.length;
  }
  return n;
}

type BatchRow = {
  id?: number;
  anthropic_batch_id: string;
  kind: "first" | "followup";
  status: string;
  items: Item[];
  parent_batch_ids: string[];
  submitted_at?: string;
};

// In a dry run the batch log lives here instead of the table.
const memoryBatches: BatchRow[] = [];

async function openBatches(): Promise<BatchRow[]> {
  if (dryRun) return memoryBatches.filter((b) => b.status === "submitted");
  const { data, error } = await command
    .from("ai_answer_reader_batches")
    .select("id, anthropic_batch_id, kind, status, items, parent_batch_ids, submitted_at")
    .eq("status", "submitted")
    .order("submitted_at");
  if (error) throw new Error("reading the batch log failed: " + error.message);
  return (data || []) as BatchRow[];
}

async function followupExists(parentId: string): Promise<boolean> {
  if (dryRun) return memoryBatches.some((b) => b.parent_batch_ids.includes(parentId));
  const { data, error } = await command.from("ai_answer_reader_batches").select("anthropic_batch_id").contains("parent_batch_ids", [parentId]).limit(1);
  if (error) throw new Error("reading the batch log failed: " + error.message);
  return !!data?.length;
}

async function markCollected(b: BatchRow, endedAt: string | null, usage: UsageByModel, note: string | null) {
  b.status = "collected";
  if (dryRun) return;
  const { error } = await command
    .from("ai_answer_reader_batches")
    .update({ status: "collected", ended_at: endedAt, collected_at: new Date().toISOString(), usage, cost_usd: Number(batchCostUsd(usage).toFixed(6)), note })
    .eq("anthropic_batch_id", b.anthropic_batch_id);
  if (error) problem(`marking batch ${b.anthropic_batch_id} collected failed: ${error.message}`);
}

// Submitting ----------------------------------------------------------------------------------------------
type Pending = { item: Omit<Item, "cid">; call: CallRow };

/** Submit requests in batches of BATCH_CHUNK and log each one. Returns the batch ids. */
async function submit(kind: "first" | "followup", pending: Pending[], parents: string[]): Promise<string[]> {
  const ids: string[] = [];
  for (let i = 0; i < pending.length; i += BATCH_CHUNK) {
    const chunk = pending.slice(i, i + BATCH_CHUNK);
    const items: Item[] = chunk.map((p, j) => ({ ...p.item, cid: `r${j}` }));
    const requests = chunk.map((p, j) => ({ custom_id: `r${j}`, params: requestParams(p.item, p.call) }));
    const batch = await anthropic.messages.batches.create({ requests } as Parameters<typeof anthropic.messages.batches.create>[0]);
    ids.push(batch.id);
    const clients = [...new Set(chunk.map((p) => p.call.client_key))].sort();
    const byStage = items.reduce<Record<string, number>>((a, it) => ((a[`${it.stage}${it.try === 2 ? " (try 2)" : ""}`] = (a[`${it.stage}${it.try === 2 ? " (try 2)" : ""}`] || 0) + 1), a), {});
    log(`submitted ${kind} batch ${batch.id}: ${items.length} requests ${JSON.stringify(byStage)}`);
    const row: BatchRow = { anthropic_batch_id: batch.id, kind, status: "submitted", items, parent_batch_ids: parents };
    if (dryRun) {
      memoryBatches.push(row);
      continue;
    }
    const { error } = await command.from("ai_answer_reader_batches").insert({
      anthropic_batch_id: batch.id,
      kind,
      rules_version: RV,
      reader_version: BATCH_READER_VERSION,
      client_keys: clients,
      request_count: items.length,
      items,
      parent_batch_ids: parents,
      run_url: runUrl,
    });
    if (error) {
      // The batch runs but nothing would collect it: cancel it so it is not paid for twice.
      await anthropic.messages.batches.cancel(batch.id).catch(() => undefined);
      throw new Error(`logging batch ${batch.id} failed (batch cancelled): ${error.message}`);
    }
  }
  return ids;
}

// Collecting ----------------------------------------------------------------------------------------------
type Summary = { read: number; error_text: number; empty: number; failed: number; reused: number; escalated: number; unsure: number; rule9: number; brandPicks: number };
const summary: Summary = { read: 0, error_text: 0, empty: 0, failed: 0, reused: 0, escalated: 0, unsure: 0, rule9: 0, brandPicks: 0 };
const finalsForReport: { call: CallRow; final: Final }[] = [];
const runUsage: UsageByModel = {};

function count(f: Final) {
  summary[f.status]++;
  if (f.reusedFrom) summary.reused++;
  if (f.escalated && !f.reusedFrom) summary.escalated++;
  if (f.certainty === "unsure") summary.unsure++;
  if (f.rule === 9) summary.rule9++;
  if (f.pick === "brand") summary.brandPicks++;
}

/** Collect one ended batch: finished readings to save, next steps to submit. */
async function collect(b: BatchRow, followups: Pending[], toSave: ReturnType<typeof readingRow>[]): Promise<UsageByModel> {
  const results = new Map<string, RequestResult>();
  const usage: UsageByModel = {};
  let errored = 0;
  for await (const r of await anthropic.messages.batches.results(b.anthropic_batch_id)) {
    if (r.result.type === "succeeded") {
      const m = r.result.message;
      addUsage(usage, m.model, m.usage as never);
      addUsage(runUsage, m.model, m.usage as never);
      const text = m.content.map((c) => (c.type === "text" ? c.text : "")).join("");
      results.set(r.custom_id, { ok: true, text, model: m.model });
    } else {
      errored++;
      const why =
        r.result.type === "errored"
          ? `batch request errored: ${(r.result.error as { error?: { type?: string; message?: string } })?.error?.type || "error"} ${(r.result.error as { error?: { message?: string } })?.error?.message || ""}`.trim()
          : `batch request ${r.result.type}`;
      results.set(r.custom_id, { ok: false, error: why.slice(0, 300) });
    }
  }
  if (errored && errored === b.items.length) {
    const firstErr = [...results.values()].find((r) => !r.ok) as { error: string } | undefined;
    problem(`every request in batch ${b.anthropic_batch_id} came back without a reply (${firstErr?.error ?? "no detail"})`);
  }

  const keys = b.items.flatMap((it) => [it.key, ...it.followers.map((f) => f.key)]);
  const calls = await callsByKey(keys);
  const already = await followupExists(b.anthropic_batch_id);
  const nowIso = new Date().toISOString();
  let dropped = 0;
  for (const it of b.items) {
    const call = calls.get(it.key);
    // The answer changed (or the call is gone) since it was queued: nothing is saved; the queue reads it again.
    if (!call || call.h !== it.h) {
      dropped++;
      continue;
    }
    // The call row as it was queued (attempts then), with today's text.
    const queued: CallRow = { ...call, prev_attempts: it.pa, error_marked: false };
    const res = results.get(it.cid) ?? { ok: false as const, error: "batch request missing from the results" };
    const step = advance(it, res, String(call.answer_text || ""));
    if ("next" in step) {
      if (!already) followups.push({ item: step.next, call: queued });
      continue;
    }
    const f = step.final;
    count(f);
    toSave.push(readingRow(queued, f, RV, nowIso));
    finalsForReport.push({ call: queued, final: f });
    // Calls with the same input get the same reading when it is read; otherwise they are read on their own
    // next run (as the wrench does).
    if (f.status === "read") {
      for (const fo of it.followers) {
        const fc = calls.get(fo.key);
        if (!fc || fc.h !== fo.h || fc.ih !== fo.ih) continue;
        const rf: Final = { ...f, reusedFrom: it.key };
        count(rf);
        const frow: CallRow = { ...fc, prev_attempts: fo.pa, error_marked: false };
        toSave.push(readingRow(frow, rf, RV, nowIso));
        finalsForReport.push({ call: frow, final: rf });
      }
    }
  }
  if (dropped) log(`batch ${b.anthropic_batch_id}: ${dropped} answers changed since queued; they go back to the queue`);
  if (already) log(`batch ${b.anthropic_batch_id}: its follow-ups were already submitted by an earlier run`);
  return usage;
}

async function collectEnded(): Promise<void> {
  const open = await openBatches();
  const followups: Pending[] = [];
  const toSave: ReturnType<typeof readingRow>[] = [];
  const done: { b: BatchRow; endedAt: string | null; usage: UsageByModel }[] = [];
  for (const b of open) {
    const st = await anthropic.messages.batches.retrieve(b.anthropic_batch_id);
    if (st.processing_status !== "ended") {
      log(`batch ${b.anthropic_batch_id} (${b.kind}): ${st.processing_status}, ${JSON.stringify(st.request_counts)}`);
      continue;
    }
    const usage = await collect(b, followups, toSave);
    log(`collected ${b.kind} batch ${b.anthropic_batch_id}: ${b.items.length} requests, usage ${JSON.stringify(usage)}, cost $${batchCostUsd(usage).toFixed(4)}`);
    done.push({ b, endedAt: st.ended_at ?? null, usage });
  }
  const saved = await upsertReadings(toSave);
  if (toSave.length) log(`readings finished: ${toSave.length}${dryRun ? " (dry run, not saved)" : `, saved ${saved}`}`);
  if (followups.length) await submit("followup", followups, done.map((d) => d.b.anthropic_batch_id));
  for (const d of done) await markCollected(d.b, d.endedAt, d.usage, null);
}

// Main ----------------------------------------------------------------------------------------------------
async function main() {
  log(`A-12 batch reader: rules ${RV}, reader ${BATCH_READER_VERSION}, window ${days} days, cap ${maxRequests} new readings${dryRun ? ", DRY RUN (no database writes)" : ""}`);
  if (dryRun) return dryRunMain();

  await collectEnded();
  // Calls in a batch still in flight (follow-ups just submitted included) are not queued again.
  const skip = new Set<string>();
  for (const b of await openBatches()) for (const it of b.items) {
    skip.add(it.key);
    for (const f of it.followers) skip.add(f.key);
  }

  // While more calls are in flight than one run may start, start none: the next runs collect them first. This
  // also bounds spend and keeps the skip list (compared with every due call) short.
  if (skip.size >= maxRequests) {
    log(`${skip.size} calls in flight (cap ${maxRequests}): no new readings this run`);
    report();
    return;
  }
  const due = await dueQueue([...skip], maxRequests);
  const plan = planFirstRequests(due, maxRequests);
  const nowIso = new Date().toISOString();
  const immediateRows = plan.immediate.map(({ call, final }) => {
    count(final);
    return readingRow(call, final, RV, nowIso);
  });
  const saved = await upsertReadings(immediateRows);
  if (immediateRows.length) log(`no model call needed: ${immediateRows.length} (engine errors, blank answers, reused readings), saved ${saved}`);
  const pending: Pending[] = plan.leaders.map(({ call, followers }) => ({
    call,
    item: {
      key: keyOf(call),
      h: call.h,
      ih: call.ih,
      pa: Number(call.prev_attempts || 0),
      stage: "first",
      try: 1,
      err: null,
      first: null,
      followers: followers.map((f) => ({ key: keyOf(f), h: f.h, ih: f.ih, pa: Number(f.prev_attempts || 0) })),
    },
  }));
  if (pending.length) await submit("first", pending, []);
  log(
    `due this run: ${due.length} calls (${pending.length} new requests, ${pending.reduce((a, p) => a + p.item.followers.length, 0)} sharing an input, ${plan.capped} over the cap of ${maxRequests}${plan.capped ? "; the rest waits for the next run" : ""}); in flight before: ${skip.size}`,
  );
  report();
}

/** Dry run: read listed calls (or the regression sample) end to end here, write nothing. */
async function dryRunMain() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let regression: any[] = [];
  if (regressionN) {
    const fx = JSON.parse(readFileSync(new URL("./fixtures/a12-regression.json", import.meta.url), "utf8"));
    regression = fx.answers.slice(0, regressionN);
    onlyIds = regression.map((a) => a.call_id);
  }
  if (!onlyIds && inputRows) onlyIds = inputRows.map((r) => r.call_id);
  if (!onlyIds) fail("a dry run needs --call-ids, --regression N or --input FILE");
  const rows: CallRow[] = [];
  for (let i = 0; i < onlyIds.length; i += PAGE) {
    rows.push(...(await queuePage({ p_call_ids: onlyIds.slice(i, i + PAGE), p_force: true, p_reuse: false, p_limit: PAGE, p_days: 90, p_client_keys: clientKey ? [clientKey] : null })));
  }
  log(`dry run: ${rows.length} of ${onlyIds.length} calls found`);
  const plan = planFirstRequests(rows, rows.length);
  for (const { call, final } of plan.immediate) {
    count(final);
    finalsForReport.push({ call, final });
  }
  await submit(
    "first",
    plan.leaders.map(({ call, followers }) => ({
      call,
      item: { key: keyOf(call), h: call.h, ih: call.ih, pa: 0, stage: "first", try: 1, err: null, first: null, followers: followers.map((f) => ({ key: keyOf(f), h: f.h, ih: f.ih, pa: 0 })) },
    })),
    [],
  );
  const t0 = Date.now();
  while (memoryBatches.some((b) => b.status === "submitted")) {
    await new Promise((r) => setTimeout(r, 30_000));
    await collectEnded();
    if (Date.now() - t0 > 3 * 3600_000) fail("dry run: batches did not end within 3 hours");
  }
  log(`dry run: all batches ended after ${Math.round((Date.now() - t0) / 1000)} s`);
  report();

  const readings = finalsForReport.map(({ call, final }) => ({
    client_key: call.client_key,
    call_id: call.call_id,
    question_type: call.question_type,
    status: final.status,
    pick: final.pick,
    brand: final.pick === "brand" ? final.brand : null,
    rule: final.rule,
    certainty: final.certainty,
    certainty_reason: final.certaintyReason,
    model: final.model,
    escalated: final.escalated,
    first: final.first,
    reused_from: final.reusedFrom,
    detail: final.detail,
  }));
  let comparison: unknown = null;
  if (regression.length) {
    const norm = (s: unknown) => String(s ?? "").trim().toLowerCase();
    const same = (a: { pick?: string | null; brand?: string | null } | undefined, b: { pick?: string | null; brand?: string | null } | undefined) =>
      !!a && !!b && a.pick === b.pick && (a.pick !== "brand" || norm(a.brand) === norm(b.brand));
    const rows2 = regression.map((a) => {
      const r = readings.find((x) => x.call_id === a.call_id);
      return {
        call_id: a.call_id,
        batch: r ? { pick: r.pick, brand: r.brand, rule: r.rule, certainty: r.certainty, escalated: r.escalated, status: r.status } : null,
        v4: a.haiku_then_sonnet_v4 ? { pick: a.haiku_then_sonnet_v4.pick, brand: a.haiku_then_sonnet_v4.brand, rule: a.haiku_then_sonnet_v4.rule, certainty: a.haiku_then_sonnet_v4.certainty, escalated: a.haiku_then_sonnet_v4.escalated } : null,
        expected: a.expected,
        agrees_v4: r ? same(r, a.haiku_then_sonnet_v4) : false,
        agrees_expected: r ? same(r, a.expected) : false,
        v4_agrees_expected: same(a.haiku_then_sonnet_v4, a.expected),
      };
    });
    const n = rows2.length;
    const c = (f: (x: (typeof rows2)[number]) => boolean) => rows2.filter(f).length;
    const unsureBatch = c((x) => x.batch?.certainty === "unsure");
    comparison = {
      answers: n,
      agrees_with_v4: c((x) => x.agrees_v4),
      agrees_with_expected: c((x) => x.agrees_expected),
      v4_agrees_with_expected: c((x) => x.v4_agrees_expected),
      escalated_batch: c((x) => !!x.batch?.escalated),
      escalated_v4: c((x) => !!x.v4?.escalated),
      unsure_batch: unsureBatch,
      unsure_v4: c((x) => x.v4?.certainty === "unsure"),
      right_if_unsure_go_to_expert_batch: c((x) => x.agrees_expected || x.batch?.certainty === "unsure"),
      disagreements_with_v4: rows2.filter((x) => !x.agrees_v4),
    };
    log("comparison: " + JSON.stringify(comparison, null, 1));
  }
  if (outFile) writeFileSync(outFile, JSON.stringify({ rulesVersion: RV, summary, usage: runUsage, costUsd: batchCostUsd(runUsage), readings, comparison }, null, 1));
}

function report() {
  const cost = batchCostUsd(runUsage);
  const modelReadings = finalsForReport.filter((x) => !x.final.reusedFrom && x.final.model).length;
  log(`readings finished this run: ${JSON.stringify(summary)}`);
  log(`tokens collected this run: ${JSON.stringify(runUsage)}`);
  log(`cost collected this run: $${cost.toFixed(4)}${modelReadings ? `, $${(cost / modelReadings).toFixed(6)} per model reading finished (${modelReadings})` : ""}`);
}

main()
  .then(() => {
    if (realFailures) {
      console.error(`${realFailures} failure(s) this run.`);
      process.exit(1);
    }
  })
  .catch((e) => fail(String((e as Error)?.stack || e)));
