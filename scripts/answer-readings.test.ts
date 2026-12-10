// FDD A-12: wins and rivals from what each answer recommends, with the coverage gate and its fallback.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyAnswerReadings,
  noPickPart,
  resetWinBasis,
  UNREAD_LABEL,
  unreadTip,
  runCoverage,
  windowBasis,
  winBasis,
  winVerb,
  withAnswerReadings,
  type OutcomeRow,
  type ReadingsClient,
} from "../lib/ai-search/answer-readings.ts";
import { brandAliasBook } from "../lib/ai-search/brand-aliases.ts";
import { competitorTallies } from "../lib/ai-search/competitors.ts";
import { questionRole, roleTally } from "../lib/ai-search/question-role.ts";
import { rowOutcomeLabel, tallyCommercial } from "../lib/ai-search/run-metrics.ts";
import { leadBrand } from "../lib/brand-copy.ts";
import type { AiCallRow, AiSearchSnapshot } from "../lib/ai-search/types.ts";

const RUN = "11111111-2222-4333-8444-555555555555";

function call(id: string, over: Partial<AiCallRow> = {}): AiCallRow {
  return {
    id,
    audit_run_id: RUN,
    sim_id: Number(id.replace(/\D/g, "")) || 1,
    engine: "chatgpt",
    model: "gpt",
    category: "electric",
    prompt: "best electric guitar under $500",
    prompt_key: "p01",
    prompt_kind: "commercial",
    call_status: "answered",
    outcome: "fender_win",
    primary_brand: "Fender",
    material_hallucination: "none",
    hallucination_evidence: null,
    root_cause: null,
    remediation_patch: null,
    error_message: null,
    attempt_no: 1,
    repeat_no: 1,
    created_at: "2026-12-01T10:00:00.000Z",
    ...over,
  };
}

function reading(call_id: string, outcome: OutcomeRow["outcome"], brand: string | null, status = "read"): OutcomeRow {
  return { call_id, prompt_key: "p01", question_type: "unbranded_discovery", status, recommended_brand: brand, pick_rule: 1, certainty: "sure", outcome };
}

function snapshot(calls: AiCallRow[]): AiSearchSnapshot {
  return {
    run: {
      audit_run_id: RUN,
      run_state: "completed",
      collector_version: null,
      prompt_set_hash: null,
      expected_calls: calls.length,
      attempted_calls: calls.length,
      answered_calls: calls.length,
      error_calls: 0,
      started_at: null,
      completed_at: null,
      published_at: null,
      missing_calls: 0,
    },
    calls,
    probes: [],
    citations: [],
  };
}

const TYPES = new Map([
  ["p01", "unbranded_discovery"],
  ["p02", "branded_consideration"],
  ["p03", "shopping_guidance"],
]);

// Stored as "Fender named most" four times; the answers recommend Fender, Yamaha, nobody, and Milwaukee
// (a rival the hand-typed list cannot hold).
const CALLS = [
  call("c1"),
  call("c2"),
  call("c3"),
  call("c4", { prompt_key: "p02", prompt: "Fender vs Gibson for blues" }),
  call("c5", { prompt_key: "p03", prompt: "how much should I spend on a first guitar" }),
];
const READINGS = new Map<string, OutcomeRow>([
  ["c1", reading("c1", "win", "Squier")],
  ["c2", reading("c2", "loss", "Yamaha")],
  ["c3", reading("c3", "no_clear_pick", null)],
  ["c4", { ...reading("c4", "loss", "Milwaukee"), prompt_key: "p02", question_type: "branded_consideration" }],
]);

test("a fully read run switches: wins, losses and rivals come from what the answer recommends", () => {
  const out = applyAnswerReadings(snapshot(CALLS), READINGS, TYPES);
  assert.deepEqual(out.answerReadings, { basis: "readings", counted: 4, covered: 4 });
  const [c1, c2, c3, c4, c5] = out.calls;
  assert.equal(c1.outcome, "fender_win");
  assert.equal(c1.primary_brand, "Squier", "a brand-family pick is a win, stored as written");
  assert.equal(c2.outcome, "competitor_win");
  assert.equal(c2.primary_brand, "Yamaha");
  assert.equal(c3.outcome, "unresolved");
  assert.equal(c3.primary_brand, null);
  assert.equal(c4.primary_brand, "Milwaukee");
  assert.equal(c5.outcome, "not_scored", "shopping guidance never counts as a win or a loss");

  // The stored question type decides the rate, not the wording rules.
  assert.equal(questionRole(c4), "branded_consideration");
  assert.equal(questionRole(c5), "shopping_guidance");

  const unbranded = roleTally(out.calls, "unbranded_discovery");
  assert.equal(unbranded.fenderWins, 1);
  assert.equal(unbranded.competitorWins, 1);
  assert.equal(unbranded.unresolved, 1, "no clear pick is its own group");
  assert.equal(unbranded.resolved, 2);

  // Rivals are any brand the readings name, not a hand-typed list.
  assert.deepEqual(
    competitorTallies(out.calls).map((r) => r.brand),
    ["Yamaha"],
  );
  assert.equal(tallyCommercial(out.calls).competitorWins, 2);

  assert.equal(rowOutcomeLabel(c2), "Yamaha recommended");
  assert.equal(rowOutcomeLabel(c3), "No clear pick");
});

test("a run with a counted answer still unread counts its read answers and leaves the unread one out (9 Dec 2026)", () => {
  const partial = new Map(READINGS);
  partial.delete("c2");
  const out = applyAnswerReadings(snapshot(CALLS), partial, TYPES);
  assert.deepEqual(out.answerReadings, { basis: "partial", counted: 4, covered: 3 });
  const [c1, c2] = out.calls;
  assert.equal(c1.outcome, "fender_win", "a read answer counts what it recommends");
  assert.equal(c2.outcome, "unread", "never the stored brand named most");
  assert.equal(c2.primary_brand, null);
  assert.equal(rowOutcomeLabel(c2), UNREAD_LABEL);
  const unbranded = roleTally(out.calls, "unbranded_discovery");
  assert.equal(unbranded.fenderWins, 1);
  assert.equal(unbranded.competitorWins, 0, "the stored named-most loss is not counted");
  assert.equal(unbranded.unresolved, 1);
  assert.equal(unbranded.resolved, 1);
  assert.equal(unbranded.unread, 1);
  assert.equal(unbranded.answered, 3, "the unread answer is still an answered call");
  assert.deepEqual(competitorTallies(out.calls), [], "no rival from an unread answer");
  assert.match(unreadTip(unbranded.answered - unbranded.unread, unbranded.unread), /^2 of 3 answers read\. 1 answers/);
});

test("a run with no readings at all (before 9 Nov) counts no win, loss or no clear pick", () => {
  const out = applyAnswerReadings(snapshot(CALLS), new Map(), TYPES);
  assert.equal(out.answerReadings?.basis, "partial");
  const tally = tallyCommercial(out.calls);
  assert.equal(tally.resolved, 0);
  assert.equal(tally.unresolved, 0);
  assert.equal(tally.unread, 4);
  assert.equal(out.calls[4].outcome, "not_scored", "shopping guidance is still never a win");
});

test("a failed reading does not cover its call; error text and empty answers do", () => {
  const failed = new Map(READINGS);
  failed.set("c3", { ...reading("c3", null, null, "failed") });
  assert.deepEqual(runCoverage(CALLS, failed, TYPES), { counted: 4, covered: 3 });

  const notAnswer = new Map(READINGS);
  notAnswer.set("c3", reading("c3", "not_an_answer", null, "error_text"));
  const out = applyAnswerReadings(snapshot(CALLS), notAnswer, TYPES);
  assert.equal(out.answerReadings?.basis, "readings");
  assert.equal(out.calls[2].call_status, "error", "not an answer counts as an error call, never an answer");
  assert.equal(tallyCommercial(out.calls).errors, 1);
});

test("no question types (store not readable) means no switch", () => {
  const out = applyAnswerReadings(snapshot(CALLS), READINGS, new Map());
  assert.equal(out.answerReadings?.basis, "named_most");
  assert.deepEqual(out.calls, CALLS);
});

function fakeClient(pages: OutcomeRow[][], fail = false): ReadingsClient & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    rpc(fn: string) {
      calls.push(fn);
      const result = (data: unknown) => Promise.resolve({ data, error: fail ? { message: "denied" } : null });
      if (fn === "client_questions_list") {
        return Object.assign(result([...TYPES].map(([prompt_key, question_type]) => ({ prompt_key, question_type }))), {});
      }
      return Object.assign(result(pages[0] ?? []), {
        range: (from: number) => result(pages[Math.floor(from / 1000)] ?? []),
      });
    },
  };
}

test("the loader reads the run's readings and switches it; the words follow", async () => {
  resetWinBasis();
  assert.equal(winVerb(), "named most");
  const out = await withAnswerReadings(snapshot(CALLS), { client: fakeClient([[...READINGS.values()]]), clientKey: "test-client" });
  assert.equal(out.answerReadings?.basis, "readings");
  assert.equal(out.calls[1].primary_brand, "Yamaha");
  assert.equal(winBasis("test-client"), "readings");
  assert.equal(noPickPart.length, 2);
});

test("a failed read keeps the stored figure and never throws", async () => {
  resetWinBasis();
  const out = await withAnswerReadings(snapshot(CALLS), { client: fakeClient([], true), clientKey: "test-client" });
  assert.equal(out.answerReadings?.basis, "named_most");
  assert.deepEqual(out.calls, CALLS);
  const none = await withAnswerReadings(snapshot(CALLS), { client: null, clientKey: "test-client" });
  assert.equal(none.answerReadings?.basis, "named_most");
});

test("a window with read and unread runs is mixed, and is marked with an asterisk", () => {
  const read = applyAnswerReadings(snapshot(CALLS), READINGS, TYPES);
  const unread = applyAnswerReadings(snapshot(CALLS), new Map(), TYPES);
  const failed = applyAnswerReadings(snapshot(CALLS), READINGS, new Map());
  assert.equal(windowBasis([read, read]), "readings");
  assert.equal(windowBasis([failed]), "named_most");
  assert.equal(windowBasis([unread]), "mixed", "an unread run is left out, not counted by named most");
  assert.equal(windowBasis([read, unread]), "mixed");
});

test("a loss counts under the rival it is an alias or sub-brand of; wins and outcomes never change", () => {
  const rivals = brandAliasBook(
    [["PRS", 4311], ["Paul Reed Smith", 7], ["ESP", 723], ["ESP LTD", 231], ["Yamaha", 8499]],
    [{ client_key: null, rule: "family", brand: "ESP", alias: "ESP LTD" }],
    { families: true, keepOut: new Set(["fender", "squier"]) },
  );
  const calls = [call("c1"), call("c2"), call("c3"), call("c4")];
  const readings = new Map<string, OutcomeRow>([
    ["c1", reading("c1", "win", "Squier")],
    ["c2", reading("c2", "loss", "Paul Reed Smith")],
    ["c3", reading("c3", "loss", "ESP LTD")],
    ["c4", reading("c4", "loss", "Yamaha")],
  ]);
  const plain = applyAnswerReadings(snapshot(calls), readings, TYPES);
  const merged = applyAnswerReadings(snapshot(calls), readings, TYPES, rivals);
  assert.deepEqual(merged.calls.map((c) => c.outcome), plain.calls.map((c) => c.outcome), "no outcome changes");
  assert.deepEqual(merged.calls.map((c) => c.primary_brand), ["Squier", "PRS", "ESP", "Yamaha"]);
  assert.equal(merged.calls[1].reading?.recommended_brand, "Paul Reed Smith", "the reading keeps the answer's name");
});
