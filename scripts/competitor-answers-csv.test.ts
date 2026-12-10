// node --experimental-strip-types --import ./scripts/unit-test-env.mjs --import ./scripts/register-alias.mjs --import ./scripts/register-ts-extensions.mjs --test scripts/competitor-answers-csv.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { COMPETITOR_ANSWERS_HEADER, competitorAnswersCsv } from "../lib/export/competitor-answers-csv.ts";
import type { AiCallRow } from "../lib/ai-search/types.ts";

function call(id: string, over: Partial<AiCallRow> = {}): AiCallRow {
  return {
    id,
    audit_run_id: "run-1",
    sim_id: Number(id.replace(/\D/g, "")) || 1,
    engine: "chatgpt",
    model: "gpt-5",
    category: "shopping",
    prompt: "Which one, should I buy?",
    prompt_key: null,
    prompt_kind: "unbranded_discovery",
    call_status: "answered",
    outcome: "competitor_win",
    primary_brand: "Rival",
    material_hallucination: null,
    hallucination_evidence: null,
    root_cause: null,
    remediation_patch: null,
    error_message: null,
    attempt_no: 1,
    repeat_no: 1,
    created_at: "2026-12-01T10:00:00Z",
    ...over,
  } as AiCallRow;
}

test("one row per answer in the filter, under the four provenance rows and the header", () => {
  const rows = [call("a1"), call("a2"), call("a3")];
  const text = competitorAnswersCsv({ rows, total: 5, pagesBySim: new Map(), filter: "Last 30 days. Engines: All. Rival: Rival." });
  const lines = text.trim().split("\n");
  assert.match(lines[0]!, /^Filter,/);
  assert.match(lines[3]!, /^Population,.*3 of 5 answers a competitor led/);
  assert.equal(lines[4], COMPETITOR_ANSWERS_HEADER.join(","));
  assert.equal(lines.length - 5, rows.length);
});

test("cited pages are semicolon-joined URLs and the question is quoted", () => {
  const pages = new Map([
    [
      "a1",
      [
        { rawUrl: "https://example.com/a", title: "A", domain: "example.com" },
        { rawUrl: "https://example.org/b", title: "B", domain: "example.org" },
      ] as never,
    ],
  ]);
  const text = competitorAnswersCsv({ rows: [call("a1")], total: 1, pagesBySim: pages, filter: "f" });
  const row = text.trim().split("\n")[5]!;
  assert.ok(row.endsWith("https://example.com/a; https://example.org/b"));
  assert.ok(row.includes('"Which one, should I buy?"'));
  assert.ok(row.startsWith("2026-12-01,"));
});
