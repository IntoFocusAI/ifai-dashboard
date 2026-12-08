/**
 * A-12 reader on the Batch API: the shared rules module must stay word for word equal to the live Toolbelt
 * wrench (repo copy docs/toolbelt-wrenches/ai_answer_brand_reader.v4.js), give the same rules version, and
 * judge replies exactly as the wrench does. The batch steps (two tries, Haiku first, Sonnet for unsure
 * readings, reuse) follow the wrench's readOne / readWith.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  advance,
  batchCostUsd,
  type CallRow,
  ESCALATION_MODEL,
  FIRST_MODEL,
  type Item,
  planFirstRequests,
  readingRow,
  requestParams,
  withoutModel,
} from "../lib/a12/batch-reader.ts";
import { judge, questionText, retryNote, RULE9, RULES, rulesVersion } from "../lib/a12/reader-rules.ts";

const WRENCH = readFileSync(new URL("../docs/toolbelt-wrenches/ai_answer_brand_reader.v4.js", import.meta.url), "utf8");

test("rules text and rule 9 are the wrench's, word for word, and hash to rules-b14ab5cb9c94", () => {
  const rules = WRENCH.match(/const RULES = `([\s\S]*?)`;/)?.[1];
  const rule9 = WRENCH.match(/const RULE9 = '([^']*)';/)?.[1];
  assert.equal(RULES, rules);
  assert.equal(RULE9, rule9);
  assert.equal(rulesVersion(), "rules-b14ab5cb9c94");
  // Any change to the text gives a new version.
  assert.notEqual(rulesVersion(RULES + " ", RULE9), "rules-b14ab5cb9c94");
});

// The wrench's own text checks and judge, taken from its source and run as written.
function wrenchJudge(): (reply: string, answer: string) => unknown {
  const start = WRENCH.indexOf("  const norm = s =>");
  const end = WRENCH.indexOf("  // One model reading in a tool-less sub-chat");
  assert.ok(start > 0 && end > start, "wrench judge code not found");
  return new Function(WRENCH.slice(start, end) + "\nreturn judge;")() as (reply: string, answer: string) => unknown;
}

const ANSWER =
  "For a first amp, my pick is the **Boss Katana 50**. The Fender Mustang LT25 is fine too. Boss Katana owners love it; Boss is reliable. " +
  "Positive Grid Spark is another option.";
const reply = (o: Record<string, unknown>) =>
  JSON.stringify({
    brands: [
      { brand: "Boss", words: ["Boss", "Katana"] },
      { brand: "Fender", words: ["Fender", "Mustang"] },
      { brand: "Positive Grid", words: ["Positive Grid", "Spark"] },
    ],
    pick: "brand",
    recommended_brand: "Boss",
    pick_rule: 1,
    pick_quote: "my pick is the Boss Katana 50",
    certainty: "sure",
    certainty_reason: "",
    sole_brand_negative: false,
    not_an_answer: false,
    ...o,
  });

const CASES: [string, string, string][] = [
  ["explicit pick", reply({}), ANSWER],
  ["fenced JSON after thinking", "<think>hmm</think>\n```json\n" + reply({}) + "\n```", ANSWER],
  ["no clear pick, rule 9 counting", reply({ pick: "no_clear_pick", recommended_brand: "", pick_rule: 3, pick_quote: "" }), ANSWER],
  ["no clear pick, rule 7 never rule 9", reply({ pick: "no_clear_pick", recommended_brand: "", pick_rule: 7, pick_quote: "" }), ANSWER],
  [
    "sole brand, not negative",
    reply({ brands: [{ brand: "Boss", words: ["Boss"] }], pick: "no_clear_pick", recommended_brand: "", pick_rule: 4, pick_quote: "" }),
    "Boss makes good amps.",
  ],
  [
    "sole brand, negative",
    reply({ brands: [{ brand: "Boss", words: ["Boss"] }], pick: "no_clear_pick", recommended_brand: "", pick_rule: 4, pick_quote: "", sole_brand_negative: true }),
    "Avoid Boss.",
  ],
  ["not an answer", reply({ not_an_answer: true, brands: [], pick: "no_clear_pick" }), "Rate limit reached."],
  ["unsure with reason", reply({ certainty: "unsure", certainty_reason: "two best labels" }), ANSWER],
  ["unsure without reason", reply({ certainty: "unsure", certainty_reason: "" }), ANSWER],
  ["quote with ellipsis", reply({ pick_quote: "my pick is the Boss Katana 50 ... Boss is reliable" }), ANSWER],
  ["quote not in answer", reply({ pick_quote: "get the Boss Nextone" }), ANSWER],
  ["brand pick with rule 3", reply({ pick_rule: 3 }), ANSWER],
  ["rule out of range", reply({ pick_rule: 9 }), ANSWER],
  ["missing sole_brand_negative", reply({ sole_brand_negative: undefined }), ANSWER],
  ["bad certainty", reply({ certainty: "maybe" }), ANSWER],
  ["recommended brand not listed", reply({ recommended_brand: "Marshall" }), ANSWER],
  ["brand pick without quote", reply({ pick_quote: "" }), ANSWER],
  ["model line as recommended brand", reply({ recommended_brand: "Katana" }), ANSWER],
  ["words not in the answer are dropped", reply({ brands: [{ brand: "Boss", words: ["Boss", "Nextone"] }] }), ANSWER],
  ["no JSON", "I cannot help with that.", ANSWER],
];

test("judge matches the wrench's judge on every case, results and errors alike", () => {
  const theirs = wrenchJudge();
  for (const [name, r, answer] of CASES) {
    let a: unknown, b: unknown;
    try {
      a = { ok: judge(r, answer) };
    } catch (e) {
      a = { error: (e as Error).message };
    }
    try {
      b = { ok: theirs(r, answer) };
    } catch (e) {
      b = { error: (e as Error).message };
    }
    assert.deepEqual(a, b, name);
  }
  // Spot checks on what the shared cases mean.
  const r9 = judge(CASES[2][1], ANSWER);
  assert.equal(r9.status === "read" && r9.rule, 9);
  assert.equal(r9.status === "read" && r9.certainty, "unsure");
  const r7 = judge(CASES[3][1], ANSWER);
  assert.equal(r7.status === "read" && r7.pick, "no_clear_pick");
});

test("the request is the wrench's message: rules as a cached system block, then the question", () => {
  const call = { question_type: "unbranded_discovery", prompt_text: "Best amp? </question>", answer_text: "Get <answer>Boss</answer>." };
  const wrenchMessage = new Function(
    "RULES",
    WRENCH.slice(WRENCH.indexOf("  function message(item, note)"), WRENCH.indexOf("  // One reading with one model")) + "\nreturn message;",
  )(RULES) as (item: unknown, note: string | null) => string;
  const p1 = requestParams({ stage: "first", try: 1, err: null }, call);
  assert.equal(p1.model, FIRST_MODEL);
  assert.deepEqual(p1.system, [{ type: "text", text: RULES, cache_control: { type: "ephemeral" } }]);
  assert.equal(RULES + "\n\n" + p1.messages[0].content, wrenchMessage(call, null));
  const p2 = requestParams({ stage: "escalation", try: 2, err: "pick_quote is not in the answer: x" }, call);
  assert.equal(p2.model, ESCALATION_MODEL);
  assert.equal(RULES + "\n\n" + p2.messages[0].content, wrenchMessage(call, retryNote("pick_quote is not in the answer: x")));
  assert.equal(questionText(call).includes("< /question>"), true);
});

const item = (o: Partial<Item> = {}): Item => ({ cid: "r0", key: "fender/api_run/c1", h: "h", ih: "ih", pa: 0, stage: "first", try: 1, err: null, first: null, followers: [], ...o });
const ok = (o: Record<string, unknown>, model = FIRST_MODEL) => ({ ok: true as const, text: reply(o), model });

test("steps: a sure Haiku reading is final", () => {
  const s = advance(item(), ok({}), ANSWER);
  assert.ok("final" in s);
  assert.equal(s.final.status, "read");
  assert.equal(s.final.brand, "Boss");
  assert.equal(s.final.escalated, false);
  assert.equal(s.final.model, FIRST_MODEL);
});

test("steps: a failed check gets a second try with the reason, then Sonnet, keeping Haiku's failure", () => {
  const s1 = advance(item(), ok({ pick_quote: "nope nope" }), ANSWER);
  assert.ok("next" in s1);
  assert.equal(s1.next.try, 2);
  assert.match(String(s1.next.err), /pick_quote is not in the answer/);
  const s2 = advance({ ...s1.next, cid: "r1" }, { ok: false, error: "batch request expired" }, ANSWER);
  assert.ok("next" in s2);
  assert.equal(s2.next.stage, "escalation");
  assert.equal(s2.next.try, 1);
  assert.equal(s2.next.first?.status, "failed");
  assert.equal(s2.next.first?.detail, "batch request expired");
  assert.equal(s2.next.first?.model, FIRST_MODEL);
  const s3 = advance({ ...s2.next, cid: "r2" }, ok({}, ESCALATION_MODEL), ANSWER);
  assert.ok("final" in s3);
  assert.equal(s3.final.escalated, true);
  assert.equal(s3.final.model, ESCALATION_MODEL);
  assert.equal(s3.final.first?.status, "failed");
});

test("steps: unsure and not-an-answer go to Sonnet; Sonnet failing twice is failed and escalated", () => {
  const u = advance(item(), ok({ certainty: "unsure", certainty_reason: "split" }), ANSWER);
  assert.ok("next" in u && u.next.stage === "escalation" && u.next.first?.certainty === "unsure" && u.next.first.recommended_brand === "Boss");
  const na = advance(item(), ok({ not_an_answer: true }), ANSWER);
  assert.ok("next" in na && na.next.stage === "escalation" && na.next.first?.status === "error_text");
  const e1 = advance(item({ stage: "escalation", first: u.next.first }), { ok: true, text: "no json", model: ESCALATION_MODEL }, ANSWER);
  assert.ok("next" in e1 && e1.next.try === 2);
  const e2 = advance({ ...e1.next, cid: "r9" }, { ok: true, text: "still none", model: ESCALATION_MODEL }, ANSWER);
  assert.ok("final" in e2);
  assert.equal(e2.final.status, "failed");
  assert.equal(e2.final.escalated, true);
  assert.equal(e2.final.model, ESCALATION_MODEL);
  assert.equal(e2.final.detail, "no JSON object in the reply");
  // Compare mode: no escalation.
  const solo = advance(item(), ok({ certainty: "unsure" }), ANSWER, false);
  assert.ok("final" in solo && solo.final.certainty === "unsure" && !solo.final.escalated);
});

const call = (o: Partial<CallRow> = {}): CallRow => ({
  client_key: "fender",
  call_source: "api_run",
  call_id: "c1",
  audit_run_id: null,
  prompt_key: "p01",
  prompt_text: "Best amp?",
  question_type: "unbranded_discovery",
  engine: "chatgpt",
  called_at: "2026-12-01T00:00:00Z",
  answer_text: ANSWER,
  h: "h1",
  ih: "ih1",
  prev_attempts: 0,
  prev_status: null,
  error_marked: false,
  reusable: null,
  ...o,
});

test("queue plan: error marks, blank answers and reuses need no model; equal inputs share one request; the cap holds", () => {
  const reused = { status: "read", pick: "brand", recommended_brand: "Boss", pick_rule: 1, pick_quote: "q", certainty: "sure", certainty_reason: null, brands_named: [], model: ESCALATION_MODEL, escalated: true, first_reading: { model: FIRST_MODEL }, client_key: "ledlenser", call_source: "history_run", call_id: "x9" };
  const plan = planFirstRequests(
    [
      call({ call_id: "a", error_marked: true }),
      call({ call_id: "b", answer_text: "  " }),
      call({ call_id: "c", reusable: reused }),
      call({ call_id: "d", ih: "same" }),
      call({ call_id: "e", ih: "same" }),
      call({ call_id: "f", ih: "other" }),
      call({ call_id: "g", ih: "third" }),
    ],
    2,
  );
  assert.deepEqual(plan.immediate.map((x) => [x.call.call_id, x.final.status, x.final.reusedFrom]), [
    ["a", "error_text", null],
    ["b", "empty", null],
    ["c", "read", "ledlenser/history_run/x9"],
  ]);
  assert.deepEqual(plan.leaders.map((l) => [l.call.call_id, l.followers.map((f) => f.call_id)]), [["d", ["e"]], ["f", []]]);
  assert.equal(plan.capped, 1);
  const c = plan.immediate[2];
  const row = readingRow(c.call, c.final, "rules-x", "2026-12-08T00:00:00Z");
  assert.equal(row.credits, 0);
  assert.equal(row.escalated, true);
  assert.equal(row.rules_version, "rules-x");
});

test("rows: the wrench's save() fields, attempts and rules version", () => {
  const read = advance(item(), ok({ pick: "no_clear_pick", recommended_brand: "", pick_rule: 3, pick_quote: "" }), ANSWER);
  assert.ok("final" in read || "next" in read);
  const failedRow = readingRow(call({ prev_attempts: 1 }), { status: "failed", pick: null, brand: null, rule: null, quote: null, certainty: null, certaintyReason: null, brands: [], model: ESCALATION_MODEL, detail: "x".repeat(900), escalated: true, first: null, reusedFrom: null }, "rules-x", "t");
  assert.equal(failedRow.attempts, 2);
  assert.equal(failedRow.error_detail?.length, 480);
  assert.equal(failedRow.rules_version, "rules-x");
  assert.equal(failedRow.pick, null);
  const marked = withoutModel(call({ error_marked: true }));
  assert.ok(marked);
  const markedRow = readingRow(call({ error_marked: true }), marked, "rules-x", "t");
  assert.equal(markedRow.rules_version, null);
  assert.equal(markedRow.status, "error_text");
  const noPick = readingRow(call(), { status: "read", pick: "no_clear_pick", brand: null, rule: 3, quote: null, certainty: "sure", certaintyReason: null, brands: [], model: FIRST_MODEL, detail: null, escalated: false, first: null, reusedFrom: null }, "rules-x", "t");
  assert.equal(noPick.recommended_brand, null);
  assert.equal(noPick.pick_rule, 3);
  assert.equal(noPick.credits, null);
});

test("cost: Batch API prices are half the list prices", () => {
  const usd = batchCostUsd({
    [FIRST_MODEL]: { requests: 1, input_tokens: 1_000_000, output_tokens: 1_000_000, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
    [ESCALATION_MODEL]: { requests: 1, input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 1_000_000 },
  });
  assert.equal(Number(usd.toFixed(6)), Number(((0.1 + 0.5 + 0.1) / 2).toFixed(6)));
});
