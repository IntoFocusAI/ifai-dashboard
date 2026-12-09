// FDD A-12: brand spellings that differ only by case, punctuation, spacing or "&"/"and" count as one brand.
import assert from "node:assert/strict";
import { test } from "node:test";
import { brandFoldKey, brandSpellings, foldPrimaryBrands, sameBrand } from "../lib/ai-search/brand-fold.ts";
import { categoryBattles, competitorTallies } from "../lib/ai-search/competitors.ts";
import { headlineCompetitorWins } from "../lib/ai-search/question-role.ts";
import { applyExplorerFilter, DEFAULT_FILTER } from "../lib/ai-search/explorer-filter.ts";
import { foldReadingBrands, savedSpelling, spellingBook } from "../lib/a12/brand-spellings.ts";
import type { AiCallRow } from "../lib/ai-search/types.ts";

function loss(id: number, brand: string, category = "pedals"): AiCallRow {
  return {
    id: `c${id}`,
    audit_run_id: "11111111-2222-4333-8444-555555555555",
    sim_id: id,
    engine: "chatgpt",
    model: "gpt",
    category,
    prompt: "best overdrive pedal",
    prompt_key: "p01",
    prompt_kind: "commercial",
    question_type: "unbranded_discovery",
    call_status: "answered",
    outcome: "competitor_win",
    primary_brand: brand,
    material_hallucination: "none",
    hallucination_evidence: null,
    root_cause: null,
    remediation_patch: null,
    error_message: null,
    attempt_no: 1,
    repeat_no: 1,
    created_at: "2026-12-01T10:00:00.000Z",
  };
}

test("the fold key folds case, punctuation, spacing, accents and & / and", () => {
  for (const [a, b] of [
    ["Boss", "BOSS"],
    ["Mesa/Boogie", "Mesa Boogie"],
    ["Graph Tech", "GraphTech"],
    ["Graph-Tech", "graphtech"],
    ["D'Angelico", "D’Angelico"],
    ["Black+Decker", "Black & Decker"],
    ["Black & Decker", "Black and Decker"],
    ["L.R. Baggs", "LR Baggs"],
    ["Würth Optik", "WURTH optik"],
  ]) {
    assert.equal(brandFoldKey(a), brandFoldKey(b), `${a} = ${b}`);
  }
  assert.notEqual(brandFoldKey("PRS"), brandFoldKey("Paul Reed Smith"), "aliases are not spellings");
  assert.notEqual(brandFoldKey("인디에이"), brandFoldKey("喜光全光譜"), "names with no Latin letters never merge");
  assert.equal(brandFoldKey("AND"), "and", "a name that is only the word and keeps it");
});

test("the display name is the most common spelling; ties go to the one not in capitals", () => {
  const shown = brandSpellings([...Array(152).fill("Boss"), ...Array(8).fill("BOSS")]);
  assert.equal(shown.get("BOSS"), "Boss");
  assert.equal(brandSpellings(["VARTA", "VARTA", "Varta"]).get("Varta"), "VARTA", "count wins over case");
  assert.equal(brandSpellings(["NUX", "Nux"]).get("NUX"), "Nux", "a tie goes to the spelling not in capitals");
  assert.equal(brandSpellings(["GraphTech", "Graph Tech"]).get("GraphTech"), "Graph Tech", "then code-point order");
});

test("Boss 152 and BOSS 8 are one rival with 160 wins", () => {
  const rows = [
    ...Array.from({ length: 152 }, (_, i) => loss(i + 1, "Boss")),
    ...Array.from({ length: 8 }, (_, i) => loss(200 + i, "BOSS", "amps")),
    loss(300, "Yamaha"),
  ];
  const tallies = competitorTallies(rows);
  assert.deepEqual(tallies.map((t) => [t.brand, t.wins]), [["Boss", 160], ["Yamaha", 1]]);
  assert.deepEqual(headlineCompetitorWins(rows), [{ brand: "Boss", wins: 160 }, { brand: "Yamaha", wins: 1 }]);
  const amps = categoryBattles(rows).find((c) => c.category === "amps");
  assert.deepEqual(amps?.leaders, [{ brand: "Boss", wins: 8 }], "a category shows the run's spelling, not its own");
  assert.equal(foldPrimaryBrands(rows)[152].primary_brand, "Boss");
  assert.equal(rows[152].primary_brand, "BOSS", "the source rows are not changed");
});

test("filtering on a brand finds every spelling", () => {
  assert.ok(sameBrand("BOSS", "Boss"));
  assert.ok(!sameBrand("Boss", null));
  const rows = [loss(1, "Boss"), loss(2, "BOSS"), loss(3, "Yamaha")];
  assert.deepEqual(applyExplorerFilter(rows, { ...DEFAULT_FILTER, brand: "Boss" }).map((r) => r.id), ["c1", "c2"]);
});

test("the batch reader saves the client's most common spelling, never across the brand family line", () => {
  const book = spellingBook([
    { client_key: "fender", spelling: "Boss", n: "2275", in_family: false },
    { client_key: "fender", spelling: "BOSS", n: "314", in_family: false },
    { client_key: "fender", spelling: "Fender", n: 14196, in_family: true },
    { client_key: "ledlenser", spelling: "Ledlenser", n: 6481, in_family: true },
    { client_key: "ledlenser", spelling: "LED Lenser", n: 19, in_family: true },
    { client_key: "ledlenser", spelling: "LedLenser Pro", n: 900, in_family: false },
  ]);
  assert.equal(savedSpelling(book, "fender", "BOSS"), "Boss");
  assert.equal(savedSpelling(book, "fender", "boss"), "Boss", "a spelling not seen yet still folds");
  assert.equal(savedSpelling(book, "fender", "Yamaha"), "Yamaha", "a new brand saves as written");
  assert.equal(savedSpelling(book, "acme", "BOSS"), "BOSS", "a client with no readings saves as written");
  assert.equal(savedSpelling(book, "ledlenser", "LED Lenser"), "Ledlenser", "family spellings fold to the family's most common");

  const row = foldReadingBrands(
    {
      client_key: "fender",
      recommended_brand: "BOSS",
      brands_named: [
        { brand: "BOSS", mentions: 2, words: ["BOSS", "DS-1"] },
        { brand: "Boss", mentions: 1, words: ["Boss"] },
        { brand: "Fender", mentions: 1, words: ["Fender"] },
      ],
    },
    book,
  );
  assert.equal(row.recommended_brand, "Boss");
  assert.deepEqual(row.brands_named, [
    { brand: "Boss", mentions: 3, words: ["BOSS", "DS-1", "Boss"] },
    { brand: "Fender", mentions: 1, words: ["Fender"] },
  ]);
});
