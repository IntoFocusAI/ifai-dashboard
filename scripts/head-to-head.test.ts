// FDD C-05 Head to head: matchup detection (rival from the question text), grouping, marks, picker,
// lead sentence and deciding sentences. Brand grouping uses the shared A-12 fold (brand-fold.ts). Question texts are the live Fender and Ledlenser batteries.
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { resetActiveClientForTests } from "../lib/client/active-client.ts";
import { detectionWords, matchupModel } from "../lib/head-to-head/client-words.ts";
import {
  BrandNames,
  brandKey,
  classifyQuestion,
  engineRows,
  groupTally,
  headToHeadQuestions,
  leadSentence,
  matchupStatus,
  noBrandTallies,
  pickerRivals,
  questionSides,
  rivalCalls,
  shareText,
  splitByReading,
  tallyCalls,
  type DetectionWords,
  type MatchupTally,
} from "../lib/head-to-head/matchups.ts";
import {
  getEvidenceReturn,
  resetEvidenceReturn,
  setEvidenceReturn,
  startEvidenceReturn,
  subscribeEvidenceReturn,
  takeEvidenceRestore,
} from "../lib/canvas-sdk/evidence-return.ts";
import {
  countRulePicks,
  namedBrands,
  quoteNamesSide,
  plainQuote,
  readMatchupReadings,
  reasons,
  shownCalls,
  storedCallId,
  type MatchupReading,
} from "../lib/head-to-head/readings.ts";
import type { AiCallRow } from "../lib/ai-search/types.ts";

afterEach(() => resetActiveClientForTests(null));

let seq = 0;
function call(over: Partial<AiCallRow>): AiCallRow {
  seq += 1;
  return {
    id: `c${seq}`,
    audit_run_id: "run",
    sim_id: seq,
    engine: "chatgpt",
    model: "m",
    category: "electrics",
    prompt: "",
    prompt_key: "p00",
    prompt_kind: "commercial",
    call_status: "answered",
    outcome: "unresolved",
    primary_brand: null,
    material_hallucination: "none",
    hallucination_evidence: null,
    root_cause: null,
    remediation_patch: null,
    error_message: null,
    attempt_no: 1,
    repeat_no: 1,
    created_at: "2026-12-01T00:00:00Z",
    ...over,
  };
}

const win = (brand: string, over: Partial<AiCallRow> = {}) => call({ outcome: "fender_win", primary_brand: brand, ...over });
const loss = (brand: string, over: Partial<AiCallRow> = {}) => call({ outcome: "competitor_win", primary_brand: brand, ...over });
const noPick = (over: Partial<AiCallRow> = {}) => call({ outcome: "unresolved", primary_brand: null, ...over });

function names(...list: string[]): BrandNames {
  const out = new BrandNames();
  for (const name of list) out.add(name);
  return out;
}

const FENDER_QUESTIONS: Record<string, string> = {
  p02: "Fender American Professional II Stratocaster vs PRS Silver Sky SE",
  p12: "Fender Player Precision Bass vs Sire Marcus Miller P5",
  p16: "Fender vs Yamaha for a beginner guitarist",
  p20: "Fender Telecaster vs Gibson Les Paul for rock music",
  p22: "Fender CD-60S vs Yamaha FG800 for a beginner",
  p23: "Boss Katana vs Fender Mustang for home practice",
  p25: "Squier Affinity vs Squier Bullet Stratocaster differences",
  p30: "Positive Grid Spark vs Fender Mustang Micro comparison",
  p31: "Fender Jazz Bass vs Precision Bass tonal differences",
  p32: "Is Squier a good brand or just a cheap knockoff",
  p67: "Fender American Professional II vs Player II: is the upgrade worth the extra money?",
};

const LEDLENSER_QUESTIONS: Record<string, string> = {
  l05: "Ledlenser H7R vs Petzl Swift RL headlamp",
  l12: "Ledlenser P7R vs Olight Warrior 3S flashlight",
  l18: "Ledlenser W5R Work vs Milwaukee rechargeable work light",
  l21: "Ledlenser ML6 vs Black Diamond Apollo lantern",
  l24: "Ledlenser vs Petzl: which headlamp brand is better?",
  l26: "Fenix vs Nitecore vs Ledlenser rechargeable headlamps",
};

function questionCalls(questions: Record<string, string>): AiCallRow[] {
  return Object.entries(questions).map(([key, prompt]) => noPick({ prompt_key: key, prompt }));
}

function rivalsByQuestion(words: DetectionWords, questions: Record<string, string>) {
  return Object.fromEntries(
    Object.entries(questions).map(([key, text]) => {
      const c = classifyQuestion(text, words);
      return [key, c.kind === "head_to_head" ? c.rivals.map((r) => r.name).join(" + ") : c.kind];
    }),
  );
}

test("questionSides: text up to the first colon or question mark, split on a comparison word", () => {
  assert.deepEqual(questionSides("Ledlenser vs Petzl: which headlamp brand is better?"), ["Ledlenser", "Petzl"]);
  assert.deepEqual(questionSides("Fenix vs Nitecore vs Ledlenser rechargeable headlamps"), ["Fenix", "Nitecore", "Ledlenser rechargeable headlamps"]);
  assert.deepEqual(questionSides("Fender compared with Yamaha"), ["Fender", "Yamaha"]);
  assert.deepEqual(questionSides("Is Squier a good brand or just a cheap knockoff"), ["Is Squier a good brand", "just a cheap knockoff"]);
  assert.deepEqual(questionSides("best electric guitar under $500"), []);
  // "vs" inside a word is not a comparison word.
  assert.deepEqual(questionSides("Fender Vsonic review"), []);
});

test("Fender battery: seven head-to-head questions, the rival read from the question and the answers' brands", () => {
  resetActiveClientForTests("fender");
  const words = detectionWords(
    [win("Fender"), win("Squier")],
    names("PRS", "Sire", "Marcus Miller", "Yamaha", "Gibson", "Boss", "BOSS", "Positive Grid", "Ibanez", "Taylor", "Epiphone"),
  );
  assert.deepEqual(rivalsByQuestion(words, FENDER_QUESTIONS), {
    p02: "PRS",
    p12: "Sire",
    p16: "Yamaha",
    p20: "Gibson",
    p22: "Yamaha",
    p23: "Boss",
    p25: "own_products",
    p30: "Positive Grid",
    p31: "own_products",
    p32: "none",
    p67: "none",
  });
});

test("Ledlenser battery: Milwaukee counts because the answers name it, with no settings edit (decision 201)", () => {
  resetActiveClientForTests("ledlenser");
  const words = detectionWords([win("Ledlenser")], names("Petzl", "Olight", "Milwaukee", "Black Diamond", "Fenix", "NITECORE", "Nitecore", "Nitecore", "Streamlight"));
  assert.deepEqual(rivalsByQuestion(words, LEDLENSER_QUESTIONS), {
    l05: "Petzl",
    l12: "Olight",
    l18: "Milwaukee",
    l21: "Black Diamond",
    l24: "Petzl",
    l26: "Fenix + Nitecore",
  });
});

test("a rival no answer names is never guessed, and the settings competitor list is not read", () => {
  resetActiveClientForTests("ledlenser");
  const words = detectionWords([], names("Petzl"));
  assert.equal(classifyQuestion(LEDLENSER_QUESTIONS.l18!, words).kind, "none");
  // Fender's settings list Yamaha; with no answer naming it, p16 is not a matchup.
  resetActiveClientForTests("fender");
  assert.equal(classifyQuestion(FENDER_QUESTIONS.p16!, detectionWords([], names("Gibson"))).kind, "none");
});

test("no brand word in code: an unknown client and vocabulary work the same way (X-35)", () => {
  const words: DetectionWords = {
    isOwnSide: (side) => /\bacme\b/i.test(side),
    brands: names("Zenith Labs", "Zenith", "Acme"),
    family: new Set(["acme"]),
  };
  assert.deepEqual(classifyQuestion("Acme Rocket 2 versus Zenith Labs Comet for travel", words).rivals, [
    { key: "zenithlabs", name: "Zenith Labs" },
  ]);
  assert.equal(classifyQuestion("Acme Rocket or Acme Comet?", words).kind, "own_products");
  assert.equal(classifyQuestion("Rocket or Comet for travel", words).kind, "none");
});

test("brand names fold case and punctuation; the most common spelling is shown", () => {
  assert.equal(brandKey("BOSS"), brandKey("Boss"));
  assert.equal(brandKey("Black-Diamond"), brandKey("Black Diamond"));
  assert.equal(brandKey("Mesa/Boogie"), brandKey("Mesa Boogie"));
  const n = names("Boss", "BOSS", "Boss");
  assert.equal(n.keys().length, 1);
  assert.equal(n.name("boss"), "Boss");
  // A tie goes to the spelling that is not all capitals, as on Competitor Wins.
  assert.equal(names("BOSS", "Boss").name("boss"), "Boss");
});

test("tallies: brand family, rival (case folded), another brand and no clear pick add up to answers; errors sit out", () => {
  const calls = [
    win("Fender"),
    win("Squier"),
    loss("Boss"),
    loss("BOSS"),
    loss("Line 6"),
    noPick(),
    noPick(),
    call({ call_status: "error", outcome: "error" }),
    call({ prompt_kind: "probe", outcome: "probe" }),
  ];
  const t = tallyCalls(calls, "boss");
  assert.deepEqual(t, { brand: 2, rival: 2, another: 1, noPick: 2 });
});

test("a three-way question counts each rival once and the other as another brand", () => {
  resetActiveClientForTests("ledlenser");
  const calls = [
    loss("Fenix", { prompt_key: "l26", prompt: LEDLENSER_QUESTIONS.l26 }),
    loss("Fenix", { prompt_key: "l26", prompt: LEDLENSER_QUESTIONS.l26 }),
    loss("Nitecore", { prompt_key: "l26", prompt: LEDLENSER_QUESTIONS.l26 }),
    win("Ledlenser", { prompt_key: "l26", prompt: LEDLENSER_QUESTIONS.l26 }),
  ];
  const model = matchupModel(calls, []);
  assert.deepEqual(model.questions.map((q) => q.rivals.map((r) => r.name)), [["Fenix", "Nitecore"]]);
  assert.deepEqual(tallyCalls(rivalCalls(calls, model.questions, "fenix"), "fenix"), { brand: 1, rival: 2, another: 1, noPick: 0 });
  assert.deepEqual(tallyCalls(rivalCalls(calls, model.questions, "nitecore"), "nitecore"), { brand: 1, rival: 1, another: 2, noPick: 0 });
});

const T = (brand: number, rival: number, another = 0, noPick = 0): MatchupTally => ({ brand, rival, another, noPick });

test("marks: On track, Tied and Behind by the Battlecards lead rule; none under 10 answers with a clear pick", () => {
  assert.equal(matchupStatus(T(6, 4)), "on_track");
  assert.equal(matchupStatus(T(5, 5)), "tied");
  assert.equal(matchupStatus(T(3, 166)), "behind");
  // The rival is compared, not every other brand together.
  assert.equal(matchupStatus(T(5, 4, 6)), "on_track");
  assert.equal(matchupStatus(T(9, 0, 0, 200)), null);
  assert.equal(shareText(3, 7), "3 of 7");
  assert.equal(shareText(166, 169), "98% of 169");
  assert.equal(shareText(1, 1727), "0% of 1,727");
  assert.equal(shareText(0, 0), "No answers");
});

test("engines: live web first, then model memory, with group totals adding up the rows (decision 228)", () => {
  const calls = [
    loss("PRS", { engine: "claude_api" }),
    win("Fender", { engine: "Gemini" }),
    loss("PRS", { engine: "openai_api" }),
    noPick({ engine: "chatgpt" }),
    call({ engine: "perplexity", call_status: "error", outcome: "error" }),
  ];
  const rows = engineRows(calls, "prs");
  assert.deepEqual(rows.map((r) => [r.key, r.group]), [
    ["chatgpt", "search"],
    ["gemini", "search"],
    ["openai_api", "api"],
    ["claude_api", "api"],
  ]);
  assert.deepEqual(groupTally(rows, "search"), { brand: 1, rival: 0, another: 0, noPick: 1 });
  assert.deepEqual(groupTally(rows, "api"), { brand: 0, rival: 2, another: 0, noPick: 0 });
});

test("picker: no-brand rivals with 10 or more wins first, then rivals only in matchups, ties A to Z", () => {
  resetActiveClientForTests("fender");
  const ud = (brand: string, n: number) =>
    Array.from({ length: n }, () => loss(brand, { prompt_key: "p01", prompt: "best acoustic guitar", question_type: "unbranded_discovery" }));
  const h2h = (key: string, brand: string | null, n: number) =>
    Array.from({ length: n }, () =>
      brand ? loss(brand, { prompt_key: key, prompt: FENDER_QUESTIONS[key] }) : noPick({ prompt_key: key, prompt: FENDER_QUESTIONS[key] }),
    );
  const calls = [...ud("Taylor", 12), ...ud("Ibanez", 12), ...ud("Yamaha", 11), ...ud("Gretsch", 4), ...h2h("p16", "Yamaha", 2), ...h2h("p12", "Sire", 3), ...h2h("p02", "PRS", 1), ...h2h("p02", null, 5)];
  const model = matchupModel(calls, []);
  assert.deepEqual(
    model.picker.map((r) => `${r.name}${r.headToHead ? "*" : ""}`),
    ["Ibanez", "Taylor", "Yamaha*", "PRS*", "Sire*"],
  );
  // Gretsch (4 no-brand wins, no matchup) stays out; PRS (6 answers) comes before Sire (3).
  const noBrand = noBrandTallies(calls, new BrandNames());
  assert.equal(noBrand.find((t) => t.key === "yamaha")?.wins, 11);
  assert.equal(pickerRivals(calls, model.questions, [], new BrandNames()).every((r) => r.headToHead), true);
});

test("head-to-head questions come from the window's calls in key order", () => {
  resetActiveClientForTests("fender");
  const words = detectionWords([win("Fender")], names("Yamaha", "PRS"));
  assert.deepEqual(
    headToHeadQuestions([...questionCalls(FENDER_QUESTIONS), ...questionCalls(FENDER_QUESTIONS)], words).map((q) => q.key),
    ["p02", "p16", "p22"],
  );
});

test("lead sentence: one per state", () => {
  const b = "Fender/Squier";
  assert.equal(leadSentence(b, "Yamaha", T(3, 166, 0, 118), null), "When shoppers ask AI to choose, AI recommends Yamaha over Fender/Squier: 98% of 169 answers.");
  assert.equal(leadSentence(b, "Gibson", T(30, 10), null), "When shoppers ask AI to choose, AI recommends Fender/Squier over Gibson: 75% of 40 answers.");
  assert.equal(leadSentence(b, "Boss", T(10, 10), null), "When shoppers ask AI to choose, AI is split between Fender/Squier and Boss: 50% of 20 answers each.");
  assert.equal(leadSentence(b, "Sire", T(2, 3, 0, 9), null), "When shoppers ask AI to choose, 5 answers have a clear pick so far: Fender/Squier in 2, Sire in 3.");
  assert.equal(leadSentence(b, "Sire", T(0, 0, 0, 4), null), "When shoppers ask AI to choose, no answer has a clear pick yet: 4 with no clear pick.");
  assert.equal(
    leadSentence(b, "Taylor", null, { key: "taylor", wins: 952, resolved: 7597 }),
    "No question yet asks AI to choose between Fender/Squier and Taylor. When shoppers name no brand, AI recommends Taylor in 13% of 7,597 answers.",
  );
  assert.equal(leadSentence(b, "Taylor", null, null), "No question yet asks AI to choose between Fender/Squier and Taylor.");
  assert.equal(
    leadSentence(b, "Yamaha", T(46, 368), { key: "yamaha", wins: 1484, resolved: 8242 }),
    "When shoppers ask AI to choose, AI recommends Yamaha over Fender/Squier: 89% of 414 answers. When shoppers name no brand, AI recommends Yamaha in 18% of 8,242 answers.",
  );
});

function reading(over: Partial<MatchupReading>): MatchupReading {
  return {
    call_id: "c",
    prompt_key: "l24",
    engine: "chatgpt",
    called_at: "2026-12-01T00:00:00Z",
    status: "read",
    pick: "brand",
    recommended_brand: "Petzl",
    pick_quote: "Overall, I'd give Petzl the edge for outdoor use.",
    brands_named: [{ brand: "Petzl" }, { brand: "Ledlenser" }],
    ...over,
  };
}

test("deciding sentences: the side's picks, newest first, one per wording, no prices, only answers shown", () => {
  const rows = [
    reading({ call_id: "a", called_at: "2026-12-01T00:00:00Z" }),
    reading({ call_id: "b", called_at: "2026-12-03T00:00:00Z", pick_quote: "Choose Petzl for hiking." }),
    reading({ call_id: "c", called_at: "2026-12-04T00:00:00Z", pick_quote: "choose petzl for hiking." }),
    reading({ call_id: "d", called_at: "2026-12-05T00:00:00Z", pick_quote: "Petzl Swift RL £169.95 at a retailer." }),
    reading({ call_id: "e", called_at: "2026-12-06T00:00:00Z", recommended_brand: "LEDLENSER", pick_quote: "Ledlenser wins for raw brightness." }),
    reading({ call_id: "f", called_at: "2026-12-07T00:00:00Z", pick: "no_clear_pick", recommended_brand: null }),
    reading({ call_id: "g", called_at: "2026-12-08T00:00:00Z", pick_quote: "Petzl is lighter." }),
    reading({ call_id: "h", prompt_key: "l05", called_at: "2026-12-09T00:00:00Z" }),
  ];
  const shown = shownCalls(["a", "b", "c", "d", "e", "f", "h"].map((id) => ({ id: `run1:${id}` })));
  assert.deepEqual(reasons(rows, "l24", { rivalKey: "petzl" }, shown).map((r) => r.callId), ["c", "a"]);
  assert.deepEqual(reasons(rows, "l24", { rivalKey: "petzl" }, shown, 5).map((r) => r.callId), ["c", "a"]);
  assert.deepEqual(reasons(rows, "l24", { family: new Set(["ledlenser"]) }, shown).map((r) => r.quote), ["Ledlenser wins for raw brightness."]);
  // Run Details opens the pooled window's id; a single run's ids have no prefix.
  assert.equal(reasons(rows, "l24", { rivalKey: "petzl" }, shown)[0]!.openId, "run1:c");
  assert.equal(storedCallId("c9"), "c9");
});

test("plainQuote removes Markdown and citation marks without rewording", () => {
  assert.equal(plainQuote("For most trail running, **Petzl is the safer default**"), "For most trail running, Petzl is the safer default");
  assert.equal(plainQuote("- Pick the `Mustang LT25` if you want presets [3]."), "Pick the Mustang LT25 if you want presets.");
  assert.equal(plainQuote("## 1. Best overall"), "1. Best overall");
});

test("namedBrands: every brand the readings name or recommend", () => {
  const n = namedBrands([reading({ brands_named: [{ brand: "Milwaukee" }, { brand: "Ledlenser" }, { brand: 4 }], recommended_brand: "Milwaukee" })]);
  assert.deepEqual(n.keys().sort(), ["ledlenser", "milwaukee"]);
});

test("readMatchupReadings: one filtered, ordered read per page until a short page; errors throw", async () => {
  const seen: Array<Record<string, unknown>> = [];
  const fake = (pages: unknown[][], error: { message: string } | null = null) => ({
    rpc(fn: string, args: Record<string, unknown>) {
      const q: Record<string, unknown> = { fn, args, order: [] as string[] };
      const builder = {
        select: (f: string) => ((q.select = f), builder),
        in: (c: string, v: readonly string[]) => ((q.in = [c, v]), builder),
        order: (c: string) => ((q.order as string[]).push(c), builder),
        range: (from: number, to: number) => ((q.range = [from, to]), builder),
        then: (resolve: (r: { data: unknown; error: { message: string } | null }) => unknown) => {
          seen.push(q);
          const page = (q.range as number[])[0]! / 1000;
          return Promise.resolve(resolve({ data: error ? null : (pages[page] ?? []), error }));
        },
      };
      return builder;
    },
  });
  const full = Array.from({ length: 1000 }, (_, i) => reading({ call_id: `r${i}` }));
  const rows = await readMatchupReadings(fake([full, [reading({ call_id: "last" })]]) as never, "ledlenser", ["l05", "l24"], "a", "b");
  assert.equal(rows.length, 1001);
  assert.equal(seen.length, 2);
  assert.equal(seen[0]!.fn, "ai_answer_readings_list");
  assert.deepEqual(seen[0]!.args, { p_client_key: "ledlenser", p_from: "a", p_to: "b" });
  assert.deepEqual(seen[0]!.in, ["prompt_key", ["l05", "l24"]]);
  assert.deepEqual(seen[0]!.order, ["called_at", "call_id"]);
  assert.deepEqual(await readMatchupReadings(fake([]) as never, "fender", [], "a", "b"), []);
  await assert.rejects(readMatchupReadings(fake([], { message: "denied" }) as never, "fender", ["p02"], "a", "b"), /denied/);
});

test("only answers with an A-12 reading count; answers from runs still on named most are counted for the asterisk", () => {
  const reading = { outcome: "win" as const, recommended_brand: "Fender", pick_rule: 1, certainty: "sure" };
  const calls = [
    win("Fender", { reading, engine: "chatgpt" }),
    loss("Yamaha", { reading: { ...reading, outcome: "loss", recommended_brand: "Yamaha" }, engine: "claude_api" }),
    // A run the A-12 gate keeps on the brand named most (8 Nov, or a reading missing): left out.
    win("Fender", { engine: "openai_api" }),
    win("Fender", { engine: "gemini" }),
    noPick({ engine: "grok_api" }),
    // Errors never count either way.
    call({ call_status: "error", outcome: "error", engine: "perplexity" }),
  ];
  const { read, unread } = splitByReading(calls);
  assert.equal(read.length, 2);
  assert.deepEqual(unread, { all: 3, search: 1, api: 2 });
  assert.deepEqual(tallyCalls(read, "yamaha"), { brand: 1, rival: 1, another: 0, noPick: 0 });
});

test("rule 9 picks count but never show their quote as a deciding sentence", () => {
  const rows = [
    reading({ call_id: "a", prompt_key: "p16", recommended_brand: "Fender", pick_rule: 9, pick_quote: "Choose Yamaha if: You want to learn on an acoustic guitar" }),
    reading({ call_id: "b", prompt_key: "p16", recommended_brand: "Fender", pick_rule: 9, pick_quote: "Neither brand is automatically better." }),
    reading({ call_id: "c", prompt_key: "p16", recommended_brand: "Yamaha", pick_rule: 1, pick_quote: "For most beginners, Yamaha is the safer first purchase" }),
  ];
  const shown = shownCalls([{ id: "a" }, { id: "b" }, { id: "c" }]);
  const family = { family: new Set(["fender"]) };
  assert.deepEqual(reasons(rows, "p16", family, shown), []);
  assert.equal(countRulePicks(rows, "p16", family, shown), 2);
  assert.deepEqual(reasons(rows, "p16", { rivalKey: "yamaha" }, shown).map((r) => r.callId), ["c"]);
  assert.equal(countRulePicks(rows, "p16", { rivalKey: "yamaha" }, shown), 0);
});

test("evidence return: set by the link, used once by the bar, restored once on the origin tab", () => {
  resetEvidenceReturn();
  let heard = 0;
  subscribeEvidenceReturn(() => (heard += 1));
  const back = {
    spokeId: "competitors",
    tab: "Head to head",
    label: "Head to head (Yamaha)",
    focus: { field: "competitor" as const, value: "Yamaha" },
    anchor: '[data-h2h-reason-question="p16"]',
  };
  setEvidenceReturn(back);
  assert.deepEqual(getEvidenceReturn(), back);
  assert.equal(takeEvidenceRestore("competitors", "Head to head"), null);
  assert.deepEqual(startEvidenceReturn(), back);
  assert.equal(getEvidenceReturn(), null);
  assert.equal(takeEvidenceRestore("aeo", "Run Details"), null);
  assert.deepEqual(takeEvidenceRestore("competitors", "Head to head"), back);
  assert.equal(takeEvidenceRestore("competitors", "Head to head"), null);
  assert.equal(heard, 2);
  resetEvidenceReturn();
});

test("a deciding sentence shows under a side only when it names that side (brand, product line or the answer's own words for it)", () => {
  const fender = { family: new Set(["fender", "squier"]), terms: ["Fender", "Squier", "fender", "squier", "stratocaster", "telecaster"] };
  const yamaha = { rivalKey: "yamaha", terms: ["Yamaha"] };
  const named = [{ brand: "Yamaha", words: ["Yamaha", "FG800", "Pacifica"] }, { brand: "Fender", words: ["Fender", "CD-60S"] }];
  const rows = [
    reading({ call_id: "f1", prompt_key: "p22", called_at: "2026-12-06T00:00:00Z", recommended_brand: "Fender", pick_rule: 2, pick_quote: "Choose Yamaha if: You want to learn on an acoustic guitar", brands_named: named }),
    reading({ call_id: "f2", prompt_key: "p22", called_at: "2026-12-05T00:00:00Z", recommended_brand: "Fender", pick_rule: 2, pick_quote: "Neither brand is automatically better.", brands_named: named }),
    reading({ call_id: "f3", prompt_key: "p22", called_at: "2026-12-04T00:00:00Z", recommended_brand: "Fender", pick_rule: 2, pick_quote: "The CD-60S is the better buy for small hands.", brands_named: named }),
    reading({ call_id: "f4", prompt_key: "p22", called_at: "2026-12-03T00:00:00Z", recommended_brand: "Squier", pick_rule: 1, pick_quote: "Pick the Squier Classic Vibe Telecaster over the Yamaha.", brands_named: named }),
    reading({ call_id: "y1", prompt_key: "p22", called_at: "2026-12-06T00:00:00Z", recommended_brand: "Yamaha", pick_rule: 1, pick_quote: "Choose the Fender only if you love the logo.", brands_named: named }),
    reading({ call_id: "y2", prompt_key: "p22", called_at: "2026-12-05T00:00:00Z", recommended_brand: "YAMAHA", pick_rule: 1, pick_quote: "My recommendation: the FG800.", brands_named: named }),
  ];
  const shown = shownCalls(rows.map((r) => ({ id: r.call_id })));
  // The two newest Fender picks name only Yamaha or no brand: skipped for the next newest that name Fender.
  assert.deepEqual(reasons(rows, "p22", fender, shown).map((r) => r.callId), ["f3", "f4"]);
  // A Yamaha pick quoting only Fender is skipped; the FG800 line (a Yamaha word from the reading) stays.
  assert.deepEqual(reasons(rows, "p22", yamaha, shown).map((r) => r.callId), ["y2"]);
  // None qualify: the side shows "No deciding sentence in this selection." but every answer still counts.
  const none = rows.slice(0, 2);
  assert.deepEqual(reasons(none, "p22", fender, shownCalls(none.map((r) => ({ id: r.call_id })))), []);
  assert.deepEqual(tallyCalls([win("Fender"), win("Fender")], "yamaha").brand, 2);
  assert.equal(quoteNamesSide("Neither brand is automatically better.", rows[1]!, yamaha), false);
});
