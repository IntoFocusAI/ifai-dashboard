import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { promptDisplayText } from "../lib/prompts/prompt-list.ts";
import { promptRows } from "../lib/export/prompts-export.ts";
import type { EditablePrompt } from "../lib/ai-search/prompt-editor.ts";

/*
 * Worker 27.10, decision 89: every client has the Prompts screen. A-08 (decisions 206, 209): every
 * client's list comes from the one question store, with each question's type; staff edit in the bubble.
 */

const read = (path: string) => readFileSync(path, "utf8");
const MIGRATION = "supabase/migrations/20261116230000_ledlenser_canvas_ai_prompts.sql";

const row = (over: Partial<EditablePrompt>): EditablePrompt => ({
  prompt_key: "q01",
  prompt_text: "What is the best tent for a first-time shopper?",
  category: "tents",
  question_type: "unbranded_discovery",
  prompt_kind: "commercial",
  active: true,
  created_at: null,
  updated_at: null,
  ...over,
});

test("the header has a Prompts button for every client; Build prompts is not tied to a client", () => {
  const spec = read("lib/fender-canvas/build-canvas-spec.tsx");
  assert.match(spec, /promptsEditor: \(close\) => <PromptsEditor onClose=\{close\} \/>,/);
  assert.doesNotMatch(spec, /promptsEditor: activeClient\(\)/);
  assert.doesNotMatch(spec, /promptBuilderHref: activeClient\(\)/);
});

test("every client's list is read one way, from the question store, by client key (A-08)", () => {
  const lib = read("lib/prompts/prompt-list.ts");
  assert.match(lib, /loadQuestions\(activeClientKey\(\)\)/);
  assert.doesNotMatch(lib, /promptsEditable|canvas_ai_prompts|fmic_ai_prompts|ledlenser|fender/i);
  const editor = read("lib/ai-search/prompt-editor.ts");
  assert.match(editor, /\.rpc\("client_questions_list", \{ p_client_key: client \}\)/);
  assert.match(editor, /\.rpc\("client_question_save", \{/);
  assert.match(editor, /\.rpc\("client_question_set_active", \{/);
  assert.doesNotMatch(editor, /fmic_|ledlenser|\.from\(/);
  const exporter = read("lib/export/prompts-export.ts");
  assert.match(exporter, /await loadPromptList\(\)/);
});

test("the Prompts bubble shows every question's type; only IntoFocus staff get Edit (decision 209)", () => {
  const editor = read("components/v3/prompts/PromptsEditor.tsx");
  assert.match(editor, /const staff = useStaffViewer\(\);/);
  assert.match(editor, /data-question-type=\{p\.question_type \?\? ""\}/);
  assert.match(editor, /\{questionTypeLabel\(p\.question_type\)\}/);
  assert.match(editor, /\{staff && editing !== p\.prompt_key \? \(/);
  assert.match(editor, /\{staff && editing === p\.prompt_key \? \(\s*<QuestionEditPanel/);
  assert.doesNotMatch(editor, /battery-builder|data-pe-builder-link/);
  assert.doesNotMatch(editor, /\stitle=/);
  assert.match(editor, /<PromptSearchBar/);
  const panel = read("components/v3/prompts/QuestionEditPanel.tsx");
  assert.match(panel, /saveQuestion\(client, prompt\.prompt_key, text, category, type as QuestionType\)/);
  assert.match(panel, /<QuestionHistory/);
  for (const file of ["PromptsEditor", "QuestionEditPanel", "QuestionHistory", "TypeSelect", "PromptSearch"]) {
    assert.ok(read(`components/v3/prompts/${file}.tsx`).split("\n").length <= 400, `${file}.tsx stays at or under 400 lines`);
  }
});

test("a store row becomes the same CSV row for every client, with its type", () => {
  const rows = promptRows([
    row({ prompt_key: "l30", prompt_text: "Brightest headlamp for night running", category: "headlamps", question_type: "brand_associated_discovery" }),
    row({ prompt_key: "x01", category: "rods", question_type: null, active: false }),
  ]);
  assert.deepEqual(rows[0].cells, ["l30", "headlamps", "Brand-associated", "Shopping", "Brightest headlamp for night running", "Asked"]);
  assert.equal(rows[1].cells[2], "Type not set");
});

test("the Ledlenser view migration is additive, read-only, granted like the other canvas views, and says how to undo", () => {
  const sql = read(MIGRATION);
  const statements = sql
    .split("\n")
    .filter((line) => !line.startsWith("--"))
    .join("\n");
  assert.match(statements, /CREATE VIEW ledlenser\.canvas_ai_prompts WITH \(security_invoker = false\) AS/);
  assert.match(statements, /FROM ledlenser\.ai_prompts p;/);
  assert.match(statements, /REVOKE ALL ON TABLE ledlenser\.canvas_ai_prompts FROM PUBLIC, anon, authenticated;/);
  assert.match(statements, /GRANT SELECT ON TABLE ledlenser\.canvas_ai_prompts TO anon, authenticated;/);
  assert.doesNotMatch(statements, /CREATE OR REPLACE|ALTER |DROP |INSERT |UPDATE |DELETE |FUNCTION/i);
  assert.match(sql, /-- How to undo\n--   DROP VIEW IF EXISTS ledlenser\.canvas_ai_prompts;/);
  assert.match(sql, /Status: APPLIED to production 16 Nov 2026 by PM27 \(Brian Magazu approved\)/);
});

test("rotating fact-check slots read in plain words in the list and the CSV, for both clients", () => {
  const plain = (letter: string) => `Rotating catalog fact check, slot ${letter}: a different catalog product each run`;
  assert.equal(promptDisplayText("Rotating catalog fact check slot A: question per run in command.fmic_ai_probe_plan"), plain("A"));
  assert.equal(promptDisplayText("Rotating catalog fact check slot C: question per run in ledlenser.ai_probe_plan"), plain("C"));
  assert.equal(promptDisplayText("What is the scale length of a Fender Jaguar"), "What is the scale length of a Fender Jaguar");
  const csv = promptRows([
    row({
      prompt_key: "p36",
      prompt_text: "Rotating catalog fact check slot B: question per run in command.fmic_ai_probe_plan",
      category: "hallucinations",
      question_type: "product_fact",
      prompt_kind: "probe",
    }),
  ])[0];
  assert.equal(csv.cells[4], plain("B"));
  const editor = read("components/v3/prompts/PromptsEditor.tsx");
  assert.equal(editor.match(/<p className="pe-text">\{promptDisplayText\(p\.prompt_text\)\}<\/p>/g)?.length, 1);
  assert.match(read("components/v3/prompts/PromptSearch.tsx"), /promptDisplayText\(p\.prompt_text\)/);
});
