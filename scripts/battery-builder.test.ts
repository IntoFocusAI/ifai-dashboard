import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { generateQuestions, MAX_COMBINATIONS, reviewQuestions, type BuilderVariable } from "../lib/battery-builder/generate.ts";
import { presetFor, presetsFor } from "../lib/battery-builder/presets.ts";
import { headToHeadQuestion, suggestType } from "../lib/battery-builder/suggest-type.ts";
import { article, DEFAULT_FRAME, renderPrompt } from "../lib/battery-builder/render.ts";

const product = { item: "electric guitar", personaNoun: "player" };
const vars: BuilderVariable[] = [
  { name: "style", label: "Question style", slot: "frame", template: "{value}", values: [DEFAULT_FRAME, "Which brand makes the best {request}?"] },
  { name: "player", label: "Player", slot: "persona", template: "{value}", values: ["beginner", "intermediate"] },
  { name: "budget", label: "Budget", slot: "constraint", template: "{value}", values: ["under $500", "under $1,000"] },
  { name: "priority", label: "Top priority", slot: "clause", template: "cares most about {value}", values: ["resale value"] },
  { name: "upgrade", label: "Upgrade", slot: "context", template: "{value}", values: ["I'm upgrading from a Squier."] },
];

test("details land in their place in one natural sentence", () => {
  assert.equal(
    renderPrompt(product, vars, { player: "intermediate", budget: "under $1,000" }),
    "What is the best electric guitar under $1,000 for an intermediate player?",
  );
  assert.equal(
    renderPrompt(product, vars, { style: "Which brand makes the best {request}?", player: "beginner", priority: "resale value", upgrade: "I'm upgrading from a Squier." }),
    "Which brand makes the best electric guitar for a beginner player who cares most about resale value? I'm upgrading from a Squier.",
  );
  assert.equal(renderPrompt({ item: "guitar amp", personaNoun: "" }, vars, {}), "What is the best guitar amp?");
  assert.equal(article("intermediate"), "an");
  assert.equal(article("one-piece neck"), "a");
});

test("one detail at a time: a starting question, then one question per value that differs from it", () => {
  const set = generateQuestions(product, vars, { mode: "one_at_a_time", baseline: { player: "intermediate", budget: "under $1,000" }, tested: ["player", "budget"] });
  assert.deepEqual(
    set.questions.map((q) => `${q.kind}|${q.change}`),
    ["start|start", "test|Player = beginner", "test|Budget = under $500"],
  );
  for (const q of set.questions.slice(1)) {
    const differs = Object.keys({ ...q.attributes, ...set.questions[0].attributes }).filter((k) => q.attributes[k] !== set.questions[0].attributes[k]);
    assert.equal(differs.length, 1, q.text);
  }
  assert.deepEqual(set.notes, []);
});

test("every combination is the full grid, capped", () => {
  const set = generateQuestions(product, vars, { mode: "combination", baseline: {}, tested: ["player", "budget"] });
  assert.equal(set.questions.filter((q) => q.kind === "combination").length, 4);
  const many: BuilderVariable[] = ["a", "b", "c"].map((name) => ({
    name,
    label: name,
    slot: "constraint",
    template: "{value}",
    values: Array.from({ length: 8 }, (_, i) => `${name}${i}`),
  }));
  const capped = generateQuestions(product, many, { mode: "combination", baseline: {}, tested: ["a", "b", "c"] });
  assert.ok(capped.questions.length <= MAX_COMBINATIONS + 1);
  assert.equal(capped.notes.length, 1);
  assert.deepEqual(generateQuestions(product, vars, { mode: "one_at_a_time", baseline: {}, tested: [] }).notes, ["Pick at least one detail to vary."]);
});

test("review names the existing prompt with the same wording and starts each question on a type from the brand's words", () => {
  const set = generateQuestions(product, vars, { mode: "one_at_a_time", baseline: { budget: "under $1,000" }, tested: ["upgrade"] });
  const reviewed = reviewQuestions(
    set.questions,
    [{ prompt_key: "p38", prompt_text: "what is the best  electric guitar under $1,000 for a player?", active: true }],
    { brands: ["fender"], productLines: ["squier"] },
  );
  assert.equal(reviewed[0].duplicateOf, "p38");
  assert.equal(reviewed[0].type, "unbranded_discovery");
  assert.equal(reviewed[1].duplicateOf, null);
  assert.equal(reviewed[1].type, "brand_associated_discovery");
  assert.equal(reviewQuestions(set.questions, [])[1].type, "unbranded_discovery", "no brand words: nothing reads as branded");
});

test("the starting type comes from the client's own words; a head-to-head states the shopper's need (decision 209)", () => {
  const words = { brands: ["Acme"], productLines: ["Trailblazer"] };
  assert.equal(suggestType("Is Acme a good brand for tents?", words), "branded_consideration");
  assert.equal(suggestType("Is the Trailblazer 2 a good tent?", words), "brand_associated_discovery");
  assert.equal(suggestType("How much should I spend on a tent?", words), "shopping_guidance");
  assert.equal(suggestType("What is the best tent for a first-time shopper?", words), "unbranded_discovery");
  assert.equal(suggestType("Is acmeplus any good?", words), "unbranded_discovery", "whole words only");
  assert.equal(headToHeadQuestion("Acme Trailblazer 2", "Rival Dome 3", "for a beginner on a $300 budget."), "Acme Trailblazer 2 vs Rival Dome 3 for a beginner on a $300 budget");
  assert.equal(headToHeadQuestion("Acme Trailblazer 2", "Rival Dome 3", " "), null, "no need, no question");
});

test("presets are the same for every client: one per category, with no client or vertical wording (A-08, X-35)", () => {
  const presets = presetsFor(["work_lights", "headlamps", "headlamps", "electrics"]);
  assert.deepEqual(
    presets.map((p) => [p.category, p.label, p.item]),
    [
      ["electrics", "Electrics", "electrics"],
      ["headlamps", "Headlamps", "headlamps"],
      ["work_lights", "Work lights", "work lights"],
    ],
  );
  const source = readFileSync("lib/battery-builder/presets.ts", "utf8");
  assert.doesNotMatch(source, /fender|squier|guitar|amp\b|ledlenser|flashlight|headlamp|lumen/i);
  for (const preset of presets) {
    const set = generateQuestions({ item: preset.item, personaNoun: preset.personaNoun }, preset.variables, {
      mode: "one_at_a_time",
      baseline: preset.baseline,
      tested: preset.tested,
    });
    assert.ok(set.questions.length > 5, preset.label);
    for (const v of preset.variables) {
      if (preset.baseline[v.name]) assert.ok(v.values.includes(preset.baseline[v.name]), `${preset.label}: ${v.name}`);
    }
  }
  assert.equal(
    renderPrompt({ item: presetFor("camping_tent").item, personaNoun: "shopper" }, presetFor("camping_tent").variables, { experience: "first-time", budget: "under $250" }),
    "What is the best camping tent under $250 for a first-time shopper?",
  );
});

test("the page saves each question with the type staff set, into the active client's store; the client Prompts list has no link to it", () => {
  const page = readFileSync("components/v3/battery-builder/BatteryBuilder.tsx", "utf8");
  assert.match(page, /saveQuestion\(client\.key, null, q\.text, preset\.category, typeOf\(q\)\)/);
  assert.match(page, /disabled=\{saving \|\| !store\.loaded \|\| chosen\.length === 0 \|\| overLimit\}/);
  assert.doesNotMatch(page, /promptsEditable|FENDER|fender|ledlenser/i);
  const list = readFileSync("components/v3/battery-builder/QuestionList.tsx", "utf8");
  assert.match(list, /<TypeSelect className="bb-q-type" value=\{typeOf\(q\)\}/);
  const manual = readFileSync("components/v3/battery-builder/ManualQuestion.tsx", "utf8");
  assert.match(manual, /useState<QuestionType \| "">\(""\)/, "a typed question has no type until staff pick one");
  assert.match(manual, /disabled=\{disabled \|\| busy \|\| type === "" \|\| text\.trim\(\)\.length < 10\}/);
  for (const file of ["BatteryBuilder", "QuestionList", "ManualQuestion", "CategoryPicker", "AdvancedSettings", "DetailRow"]) {
    const text = readFileSync(`components/v3/battery-builder/${file}.tsx`, "utf8");
    assert.ok(text.split("\n").length <= 400, `${file}.tsx stays at or under 400 lines`);
    assert.doesNotMatch(text, /guitar|Pickups/i, `${file}.tsx has no guitar wording`);
  }
  const editor = readFileSync("components/v3/prompts/PromptsEditor.tsx", "utf8");
  assert.doesNotMatch(editor, /battery-builder|Build prompts from shopper details/);
});

test("Build prompts is for IntoFocus staff only: the header asks the staff check, the page checks the session (decision 99)", () => {
  const spec = readFileSync("lib/fender-canvas/build-canvas-spec.tsx", "utf8");
  assert.match(spec, /promptBuilderHref: `\$\{DASHBOARD_PATH\}\/battery-builder`,/);
  const shell = readFileSync("lib/canvas-sdk/CanvasShellHeader.tsx", "utf8");
  assert.match(shell, /import \{ useStaffViewer \} from "@\/components\/staff\/useStaffViewer";/);
  assert.match(shell, /\{spec\.promptBuilderHref && staff \?/);
  assert.match(shell, /<span>Build prompts<\/span>/);
  const route = readFileSync("app/(canvas)/dashboard/battery-builder/page.tsx", "utf8");
  assert.match(route, /if \(!session\?\.isIntoFocusAdmin\) \{/);
  assert.match(route, /<StaffOnlyNotice client=\{client\} title="Build prompts" \/>/);
  assert.ok(route.indexOf("StaffOnlyNotice client") < route.indexOf("<BatteryBuilder "), "the builder renders only after the check");
  // The Client switcher's brand list is read only after the staff check, as the dashboard gate builds it.
  assert.ok(route.indexOf("StaffOnlyNotice client") < route.indexOf("loadClientAccess(session)"), "the brand list is read only after the check");
  assert.match(route, /<BatteryBuilder switcherClients=\{switcherClients\} \/>/);
  assert.match(readFileSync("components/v3/battery-builder/BatteryBuilder.tsx", "utf8"), /<ClientSwitcher clients=\{switcherClients\} \/>/);
  assert.doesNotMatch(route, /PRESETS/);
  assert.match(readFileSync("components/staff/StaffOnlyNotice.tsx", "utf8"), /This page is for IntoFocus staff\./);
});

test("The build version badge shows for IntoFocus staff only (X-26)", () => {
  const shell = readFileSync("lib/canvas-sdk/CanvasShellHeader.tsx", "utf8");
  assert.match(shell, /\{spec\.brand\.badge && staff \?/);
  assert.match(shell, /spec\.promptBuilderHref \|\| spec\.brand\.badge/);
  assert.match(readFileSync("lib/fender-canvas/build-canvas-spec.tsx", "utf8"), /badge: DOCUMENTATION_VERSION,/);
});
