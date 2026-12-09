import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, test } from "node:test";
import { loadQuestions, questionCategories, saveQuestion, setQuestionActive } from "../lib/ai-search/prompt-editor.ts";
import { resetActiveClientForTests } from "../lib/client/active-client.ts";
import { loadPromptList } from "../lib/prompts/prompt-list.ts";
import { loadQuestionVersions, versionChanges, versionTitle, type QuestionVersion } from "../lib/prompts/question-history.ts";
import { QUESTION_TYPES, questionTypeLabel } from "../lib/prompts/question-types.ts";

/*
 * FDD A-08 (decisions 206, 209), X-35 style: a made-up third client reads, adds, edits and removes
 * questions through the same functions as Fender and Ledlenser, with no code change. The database
 * half of the same check is supabase/tests/client_questions.test.sql (client 'fishingrods').
 */

type Call = { fn: string; body: Record<string, unknown> };
const realFetch = globalThis.fetch;

function stubStore(reply: (fn: string, body: Record<string, unknown>) => unknown): Call[] {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:9";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-key";
  const calls: Call[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    const fn = /\/rest\/v1\/rpc\/([a-z_]+)/.exec(url)?.[1] ?? url;
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
    calls.push({ fn, body });
    return new Response(JSON.stringify(reply(fn, body)), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  return calls;
}

afterEach(() => {
  globalThis.fetch = realFetch;
  resetActiveClientForTests(null);
});

const rodsRow = {
  prompt_key: "r01",
  prompt_text: "What is the best fly rod for a first-time angler?",
  category: "fly_rods",
  question_type: "unbranded_discovery",
  prompt_kind: "commercial",
  probe_mode: null,
  active: true,
  version_no: 1,
  wording_since: "2026-12-07T00:00:00Z",
  created_at: "2026-12-07T00:00:00Z",
  updated_at: "2026-12-07T00:00:00Z",
};

test("a third client reads, adds, edits and removes questions through the same functions, by its own key", async () => {
  const calls = stubStore((fn) => (fn === "client_questions_list" ? [rodsRow] : fn === "client_question_save" ? "r02" : null));

  const rows = await loadQuestions("fishingrods");
  assert.deepEqual(rows, [rodsRow]);
  assert.deepEqual(questionCategories(rows), ["fly_rods"]);
  assert.equal(await saveQuestion("fishingrods", null, "Is a 9 ft 5 wt rod good for trout?", "fly_rods", "shopping_guidance"), "r02");
  await saveQuestion("fishingrods", "r01", rodsRow.prompt_text, "fly_rods", "branded_consideration");
  await setQuestionActive("fishingrods", "r01", false);

  assert.deepEqual(
    calls.map((c) => c.fn),
    ["client_questions_list", "client_question_save", "client_question_save", "client_question_set_active"],
  );
  assert.deepEqual(calls[0].body, { p_client_key: "fishingrods" });
  assert.deepEqual(calls[1].body, {
    p_client_key: "fishingrods",
    p_prompt_key: null,
    p_prompt_text: "Is a 9 ft 5 wt rod good for trout?",
    p_category: "fly_rods",
    p_question_type: "shopping_guidance",
  });
  assert.equal(calls[2].body.p_prompt_key, "r01");
  assert.deepEqual(calls[3].body, { p_client_key: "fishingrods", p_prompt_key: "r01", p_active: false });
});

test("the Prompts list reads the active client's key, whichever client that is", async () => {
  for (const key of ["fender", "ledlenser"]) {
    const calls = stubStore(() => [{ ...rodsRow, prompt_key: `${key[0]}01` }]);
    resetActiveClientForTests(key);
    const list = await loadPromptList();
    assert.equal(list.prompts[0].prompt_key, `${key[0]}01`);
    assert.deepEqual(calls[0].body, { p_client_key: key });
  }
});

test("a refusal from the store reaches staff in its own words", async () => {
  stubStore(() => null);
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ message: "Another question already has this exact wording.", code: "23505" }), {
      status: 409,
      headers: { "content-type": "application/json" },
    })) as typeof fetch;
  await assert.rejects(
    () => saveQuestion("fishingrods", null, rodsRow.prompt_text, "fly_rods", "unbranded_discovery"),
    /Another question already has this exact wording\./,
  );
});

test("history compares each version with the one before it, wording with wording and type with type", async () => {
  const v = (n: number, over: Partial<QuestionVersion>): QuestionVersion => ({
    prompt_key: "r01",
    version_no: n,
    action: "edit",
    changed: [],
    prompt_text: rodsRow.prompt_text,
    category: "fly_rods",
    question_type: "unbranded_discovery",
    active: true,
    edited_at: "2026-12-07T00:00:00Z",
    edited_by_name: "Staff",
    ...over,
  });
  stubStore(() => [v(1, { action: "add" }), v(3, { changed: ["wording"], prompt_text: "Best fly rod for a beginner on a $200 budget?" }), v(2, { changed: ["type"], question_type: "shopping_guidance" })]);
  const versions = await loadQuestionVersions("fishingrods", "r01");
  assert.deepEqual(versions.map((x) => x.version_no), [3, 2, 1], "newest first");
  assert.deepEqual(versionChanges(versions[1], versions[2]), [{ field: "Type", before: "Unbranded shopping", after: "Shopping guidance" }]);
  assert.deepEqual(versionChanges(versions[0], versions[1]).map((c) => c.field), ["Wording", "Type"]);
  assert.equal(versionTitle(versions[0]), "Version 3 · Edited: wording");
  assert.equal(versionTitle(versions[2]), "Version 1 · Added");
});

test("the five types match the store's check, and every one has a plain label", () => {
  const sql = readFileSync("supabase/migrations/20261207164408_client_questions.sql", "utf8");
  for (const type of QUESTION_TYPES) {
    assert.match(sql, new RegExp(`'${type}'`), type);
    assert.notEqual(questionTypeLabel(type), "Type not set");
  }
  assert.deepEqual(QUESTION_TYPES.map(questionTypeLabel), [
    "Unbranded shopping",
    "Branded consideration",
    "Brand-associated",
    "Shopping guidance",
    "Product fact",
  ]);
});

test("no A-08 file branches on a client's name (X-35)", () => {
  const files = [
    "lib/ai-search/prompt-editor.ts",
    "lib/prompts/prompt-list.ts",
    "lib/prompts/question-history.ts",
    "lib/prompts/question-types.ts",
    "lib/battery-builder/presets.ts",
    "lib/battery-builder/suggest-type.ts",
    "lib/battery-builder/generate.ts",
    "components/v3/battery-builder/BatteryBuilder.tsx",
    "components/v3/battery-builder/useQuestionStore.ts",
    "components/v3/battery-builder/ManualQuestion.tsx",
    "components/v3/battery-builder/CategoryPicker.tsx",
    "components/v3/battery-builder/QuestionList.tsx",
    "components/v3/prompts/PromptsEditor.tsx",
    "components/v3/prompts/QuestionEditPanel.tsx",
    "components/v3/prompts/QuestionHistory.tsx",
    "components/v3/prompts/TypeSelect.tsx",
    "app/(canvas)/dashboard/battery-builder/page.tsx",
  ];
  for (const file of files) {
    const text = readFileSync(file, "utf8")
      .split("\n")
      .filter((line) => !/^\s*(\*|\/\/|\/\*)/.test(line))
      .join("\n");
    assert.doesNotMatch(text, /["'`](fender|ledlenser|durvet|fishingrods)["'`]|fmic_|ledlenser\./i, file);
  }
});

test("prompts_editable is gone from every client's settings: editing no longer depends on the client", () => {
  for (const file of ["data/clients/fender.json", "data/clients/ledlenser.json", "e2e/fixtures/clients/durvet.json", "lib/client/settings-schema.ts"]) {
    assert.doesNotMatch(readFileSync(file, "utf8"), /prompts_editable/, file);
  }
});
