// node --experimental-strip-types --import ./scripts/register-alias.mjs --import ./scripts/register-ts-extensions.mjs --test scripts/citation-pie-totals.test.ts
// Citation Ecosystem's pies and tables count the same cited links. (Split from hub-slots-and-pies.test.ts
// when the X-22 hover cards were removed; the story column replaced them, decision 226.)
import assert from "node:assert/strict";
import { test } from "node:test";
import { citationEvidence } from "../lib/ai-search/citations.ts";
import { citationPies } from "../lib/ai-search/citation-pies.ts";
import type { AiCallRow, AiCitationRow } from "../lib/ai-search/types.ts";

function call(patch: Partial<AiCallRow>): AiCallRow {
  return {
    id: "row",
    audit_run_id: "run",
    sim_id: 1,
    engine: "chatgpt",
    model: null,
    category: "beginner",
    prompt: "Best guitar under $300",
    prompt_key: "p",
    prompt_kind: "commercial",
    call_status: "answered",
    outcome: "fender_win",
    primary_brand: "Fender/Squier",
    material_hallucination: "not_evaluated",
    hallucination_evidence: null,
    root_cause: null,
    remediation_patch: null,
    error_message: null,
    attempt_no: 1,
    repeat_no: 1,
    created_at: "2026-10-18T12:00:00.000Z",
    ...patch,
  };
}

test("citation pies use the same totals as the tables", () => {
  const calls = [
    call({ id: "u1", sim_id: 1 }),
    call({ id: "u2", sim_id: 2, outcome: "competitor_win" }),
    call({ id: "b1", sim_id: 3, prompt: "Is the Fender Stratocaster a good guitar" }),
    call({ id: "b2", sim_id: 4, prompt: "Is a Squier a good bass" }),
  ];
  const citations: AiCitationRow[] = [
    {
      audit_run_id: "run",
      sim_id: 1,
      simulation_id: "u1",
      prompt_key: "p",
      prompt_kind: "commercial",
      category: "beginner",
      engine: "chatgpt",
      position: 1,
      url: "https://www.fender.com/guitars",
      domain: "fender.com",
      title: "Fender",
    },
    {
      audit_run_id: "run",
      sim_id: 1,
      simulation_id: "u1",
      prompt_key: "p",
      prompt_kind: "commercial",
      category: "beginner",
      engine: "chatgpt",
      position: 2,
      url: "https://www.sweetwater.com/guitars",
      domain: "sweetwater.com",
      title: "Sweetwater",
    },
  ];
  const read = citationEvidence(calls, citations, "commercial");
  const pies = citationPies(read);
  assert.ok(pies);
  assert.equal(pies.some((pie) => (pie.id as string) === "answers"), false);
  const classes = pies.find((pie) => pie.id === "classes");
  const owned = pies.find((pie) => pie.id === "owned");
  assert.equal(classes?.total, read.rows.length);
  assert.equal(owned?.total, read.rows.length);
  assert.equal(
    classes?.slices.reduce((sum, slice) => sum + slice.count, 0),
    read.rows.length,
  );
  assert.equal(
    owned?.slices.reduce((sum, slice) => sum + slice.count, 0),
    read.rows.length,
  );
  assert.equal(owned?.slices.find((slice) => slice.key === "owned")?.count, 1);
});
