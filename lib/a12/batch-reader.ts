/**
 * A-12 answer brand reader on the Message Batches API: the per-answer steps, kept apart from the I/O so they
 * can be tested. Same steps as the Toolbelt wrench ai_answer_brand_reader v4 (readOne / readWith / save):
 *
 *   first model (Haiku), try 1 -> check fails -> try 2 with the reason
 *   a reading that is unsure, "not an answer", or failed twice -> escalation model (Sonnet), try 1 (and 2)
 *   the escalation reading is final; the first model's own reading is kept in first_reading
 *
 * In the wrench the two tries and the escalation happen inside one pass; here each step is one batch round.
 * Spec: docs/answer-brand-reader.md.
 */
import { judge, needsEscalation, questionText, retryNote, RULES, type BrandNamed } from "./reader-rules";

export const FIRST_MODEL = "claude-haiku-5-5";
export const ESCALATION_MODEL = "claude-sonnet-5-5";
/** Written to reader_version so rows read here can be told from the wrench's ("v4"). Same rules version. */
export const BATCH_READER_VERSION = "v4-batch";

/**
 * Anthropic list prices per million tokens (Claude API reference, 3 Nov 2026; check the pricing page when they
 * change). The Batch API charges half of every token price. Cache writes (5-minute) are 1.25 times input.
 */
export const PRICES: Record<string, { input: number; output: number; cacheWrite: number; cacheRead: number }> = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheWrite: 0.125, cacheRead: 0.01 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 },
};
export const BATCH_DISCOUNT = 0.5;

export type Usage = { input_tokens: number; output_tokens: number; cache_creation_input_tokens: number; cache_read_input_tokens: number };
export type UsageByModel = Record<string, Usage & { requests: number }>;

export function addUsage(acc: UsageByModel, model: string, u: Partial<Usage> | null | undefined): void {
  const m = (acc[model] ??= { requests: 0, input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 });
  m.requests += 1;
  m.input_tokens += Number(u?.input_tokens ?? 0);
  m.output_tokens += Number(u?.output_tokens ?? 0);
  m.cache_creation_input_tokens += Number(u?.cache_creation_input_tokens ?? 0);
  m.cache_read_input_tokens += Number(u?.cache_read_input_tokens ?? 0);
}

/** Cost in US dollars at Batch API prices. A model with no price row counts at Sonnet's (the higher) price. */
export function batchCostUsd(usage: UsageByModel): number {
  let usd = 0;
  for (const [model, u] of Object.entries(usage)) {
    const p = PRICES[model] ?? PRICES[ESCALATION_MODEL];
    usd +=
      (u.input_tokens * p.input + u.output_tokens * p.output + u.cache_creation_input_tokens * p.cacheWrite + u.cache_read_input_tokens * p.cacheRead) /
      1e6;
  }
  return usd * BATCH_DISCOUNT;
}

/** A row of command.ai_answer_reader_queue. */
export type CallRow = {
  client_key: string;
  call_source: string;
  call_id: string;
  audit_run_id: string | null;
  prompt_key: string | null;
  prompt_text: string | null;
  question_type: string | null;
  engine: string | null;
  called_at: string | null;
  answer_text: string | null;
  h: string;
  ih: string;
  prev_attempts: number;
  prev_status: string | null;
  error_marked: boolean;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  reusable: any | null;
};

export const keyOf = (r: { client_key: string; call_source: string; call_id: string }) => `${r.client_key}/${r.call_source}/${r.call_id}`;

/** The first model's own reading, as the wrench keeps it in first_reading (credits: Toolbelt only, null here). */
export type FirstReading = {
  model: string;
  status: string;
  pick: string | null;
  recommended_brand: string | null;
  pick_rule: number | null;
  certainty: string | null;
  certainty_reason: string | null;
  pick_quote: string | null;
  detail: string | null;
  credits: number | null;
};

/** A call that shares its input with the item's call: it gets the item's reading (reused) when that is read. */
export type Follower = { key: string; h: string; ih: string; pa: number };

/** One request in a batch: which call, which step, and what the next step needs. Stored in the batch row. */
export type Item = {
  cid: string;
  key: string;
  h: string;
  ih: string;
  /** attempts already on the call's row when it was queued */
  pa: number;
  stage: "first" | "escalation";
  try: 1 | 2;
  /** why the previous try failed its checks (sent back on try 2) */
  err: string | null;
  /** the first model's reading, on escalation items */
  first: FirstReading | null;
  followers: Follower[];
};

/** A finished reading for one call, before it becomes a table row. */
export type Final = {
  status: "read" | "error_text" | "empty" | "failed";
  pick: string | null;
  brand: string | null;
  rule: number | null;
  quote: string | null;
  certainty: string | null;
  certaintyReason: string | null;
  brands: BrandNamed[];
  model: string | null;
  detail: string | null;
  escalated: boolean;
  first: FirstReading | null;
  reusedFrom: string | null;
};

/** What a batch request came back with. */
export type RequestResult = { ok: true; text: string; model: string } | { ok: false; error: string };

type Reading = Omit<Final, "escalated" | "first" | "reusedFrom">;

const failed = (model: string, detail: string): Reading => ({
  status: "failed",
  pick: null,
  brand: null,
  rule: null,
  quote: null,
  certainty: null,
  certaintyReason: null,
  brands: [],
  model,
  detail,
});

function readingOf(res: RequestResult, answer: string): { reading: Reading } | { error: string } {
  if (!res.ok) return { error: res.error };
  try {
    const j = judge(res.text, answer);
    if (j.status === "error_text")
      return { reading: { status: "error_text", pick: null, brand: null, rule: null, quote: null, certainty: null, certaintyReason: null, brands: [], model: res.model, detail: null } };
    return {
      reading: {
        status: "read",
        pick: j.pick,
        brand: j.brand,
        rule: j.rule,
        quote: j.quote,
        certainty: j.certainty,
        certaintyReason: j.certaintyReason,
        brands: j.brands,
        model: res.model,
        detail: null,
      },
    };
  } catch (e) {
    return { error: String((e as Error)?.message || e).slice(0, 300) };
  }
}

const firstOf = (r: Reading): FirstReading => ({
  model: r.model as string,
  status: r.status,
  pick: r.pick || null,
  recommended_brand: r.brand || null,
  pick_rule: r.rule || null,
  certainty: r.certainty || null,
  certainty_reason: r.certaintyReason || null,
  pick_quote: r.quote || null,
  detail: r.detail || null,
  credits: null,
});

/**
 * The next step for one item once its request is back: either a final reading, or the next request (try 2,
 * or the escalation model). `escalate` false reads with the first model only (the wrench's compare mode).
 */
export function advance(item: Item, res: RequestResult, answer: string, escalate = true): { final: Final } | { next: Omit<Item, "cid"> } {
  const got = readingOf(res, answer);
  const model = item.stage === "first" ? FIRST_MODEL : ESCALATION_MODEL;
  if ("error" in got && item.try === 1) {
    return { next: { ...item, try: 2, err: got.error } };
  }
  const reading: Reading = "reading" in got ? got.reading : failed(res.ok ? res.model : model, got.error || "not attempted");
  if (item.stage === "first") {
    if (escalate && needsEscalation(reading)) {
      return { next: { ...item, stage: "escalation", try: 1, err: null, first: firstOf(reading) } };
    }
    return { final: { ...reading, escalated: false, first: null, reusedFrom: null } };
  }
  return { final: { ...reading, escalated: true, first: item.first, reusedFrom: null } };
}

/** The Messages API params for one item: the rules first as a cached system block, then the question. */
export function requestParams(item: Pick<Item, "stage" | "try" | "err">, call: Pick<CallRow, "question_type" | "prompt_text" | "answer_text">) {
  const model = item.stage === "first" ? FIRST_MODEL : ESCALATION_MODEL;
  return {
    model,
    max_tokens: 16000,
    // Effort set to each model's own default, written out so a default change does not change the reader.
    output_config: { effort: model === FIRST_MODEL ? ("medium" as const) : ("high" as const) },
    system: [{ type: "text" as const, text: RULES, cache_control: { type: "ephemeral" as const } }],
    messages: [{ role: "user" as const, content: questionText(call, item.try === 2 && item.err ? retryNote(item.err) : null) }],
  };
}

/** The reading for a call with no model call: an A-13 engine error mark, a blank answer, or a reuse. */
export function withoutModel(call: CallRow): Final | null {
  const base = { pick: null, brand: null, rule: null, quote: null, certainty: null, certaintyReason: null, brands: [], model: null, escalated: false, first: null, reusedFrom: null };
  if (call.error_marked) return { ...base, status: "error_text", detail: "engine error (A-13 mark)" };
  if (!String(call.answer_text || "").trim()) return { ...base, status: "empty", detail: null };
  const p = call.reusable;
  if (p && p.status === "read") {
    return {
      status: "read",
      pick: p.pick,
      brand: p.recommended_brand,
      rule: p.pick_rule,
      quote: p.pick_quote,
      certainty: p.certainty,
      certaintyReason: p.certainty_reason,
      brands: p.brands_named || [],
      model: p.model,
      detail: null,
      escalated: !!p.escalated,
      first: p.first_reading || null,
      reusedFrom: `${p.client_key}/${p.call_source}/${p.call_id}`,
    };
  }
  return null;
}

/** The command.ai_answer_readings row for a call and its reading (the wrench's save(), as an object). */
export function readingRow(call: CallRow, f: Final, rulesVersion: string, nowIso: string) {
  const read = f.status === "read";
  const modelRead = read || f.status === "failed" || (f.status === "error_text" && !call.error_marked);
  return {
    client_key: call.client_key,
    call_source: call.call_source,
    call_id: call.call_id,
    audit_run_id: call.audit_run_id || null,
    prompt_key: call.prompt_key,
    engine: call.engine,
    called_at: call.called_at,
    answer_hash: call.h,
    status: f.status,
    pick: read ? f.pick : null,
    recommended_brand: read && f.pick === "brand" ? f.brand : null,
    pick_rule: read && f.rule ? Number(f.rule) : null,
    pick_quote: read ? f.quote : null,
    certainty: read ? f.certainty : null,
    certainty_reason: read ? f.certaintyReason : null,
    brands_named: f.brands || [],
    model: f.model,
    reader_version: BATCH_READER_VERSION,
    attempts: f.status === "failed" ? Number(call.prev_attempts || 0) + 1 : 1,
    error_detail: f.detail ? String(f.detail).slice(0, 480) : null,
    // credits are Toolbelt credits; a reused row is 0 as in the wrench, a Batch API reading has none (its cost
    // is logged per batch in command.ai_answer_reader_batches).
    credits: f.reusedFrom ? 0 : null,
    rules_version: modelRead ? rulesVersion : null,
    input_hash: call.ih,
    escalated: !!f.escalated,
    first_reading: f.first,
    reused_from: f.reusedFrom,
    read_at: nowIso,
  };
}

/** Group due calls: one request per distinct input; the other calls with that input follow it. */
export function planFirstRequests(calls: CallRow[], maxRequests: number) {
  const immediate: { call: CallRow; final: Final }[] = [];
  const leaders = new Map<string, { call: CallRow; followers: CallRow[] }>();
  let capped = 0;
  for (const call of calls) {
    const f = withoutModel(call);
    if (f) {
      immediate.push({ call, final: f });
      continue;
    }
    const lead = leaders.get(call.ih);
    if (lead) {
      lead.followers.push(call);
      continue;
    }
    if (leaders.size >= maxRequests) {
      capped++;
      continue;
    }
    leaders.set(call.ih, { call, followers: [] });
  }
  return { immediate, leaders: [...leaders.values()], capped };
}
