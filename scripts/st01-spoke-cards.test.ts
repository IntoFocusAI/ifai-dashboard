// ST-01 This Week cards for AI Readiness, AI Search Visibility and Competitive Radar (Worker 38.38;
// Brian Magazu, 10 Dec 2026: option A for all three, option B kept as a second candidate).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { AiCallRow, AiCitationRow, AiSearchRead } from "../lib/ai-search/types.ts";
import { citationEvidence } from "../lib/ai-search/citations.ts";
import { summarizeRun } from "../lib/ai-search/summary.ts";
import type { AmazonFieldList, AmazonRequiredField } from "../lib/findability/amazon-field-lists.ts";
import type { ListingRequiredFields, RequiredFieldSummary } from "../lib/findability/required-field-coverage.ts";
import { deltaText, shareTrend, sparkRange, trendStatus, trendWord } from "../lib/story/cards.ts";
import { guideShare, missingGroups, pickCard, radarCandidates, readinessCandidates, rivalShare, searchCandidates } from "../lib/story/spoke-cards.ts";
import { PENDING_FIGURE_WORD } from "../lib/pending-figure.ts";
import type { StoryCard } from "../lib/story/types.ts";

let next = 0;
function call(category: string, outcome: "fender_win" | "competitor_win", brand: string, day = "2026-11-20", engine = "chatgpt"): AiCallRow {
  next += 1;
  return {
    id: `s${next}`,
    audit_run_id: "run-a",
    sim_id: next,
    engine,
    model: "m",
    category,
    prompt: `best ${category} for the money`,
    prompt_key: `k${next}`,
    prompt_kind: "commercial",
    call_status: "answered",
    outcome,
    primary_brand: brand,
    material_hallucination: "none",
    hallucination_evidence: null,
    root_cause: null,
    remediation_patch: null,
    error_message: null,
    attempt_no: 1,
    repeat_no: 1,
    created_at: `${day}T12:00:00Z`,
  } as AiCallRow;
}
const many = <T>(n: number, make: () => T) => Array.from({ length: n }, make);
const cite = (c: AiCallRow, domain: string, position = 1): AiCitationRow => ({ audit_run_id: "run-a", sim_id: c.sim_id, simulation_id: c.id, prompt_key: c.prompt_key, prompt_kind: "commercial", category: c.category, engine: c.engine, position, url: `https://${domain}/p/${c.id}`, domain, title: null });
const RUN = { audit_run_id: "run-a", completed_at: "2026-11-27T00:00:00Z", published_at: "2026-11-27T00:00:00Z" };
const read = (calls: AiCallRow[], citations: AiCitationRow[] = []) => ({ phase: "ready", snapshot: { run: RUN, calls, probes: [], citations } }) as unknown as AiSearchRead;

const field = (id: string): AmazonRequiredField => ({ field: id, label: id, filled: 10 });
const LIST: AmazonFieldList = { productType: "GUITARS", label: "guitars", sampled: 20, sourceDate: "2026-11-01", fields: ["connector_type", "material", "instrument_size", "color", "body_shape", "brand", "model", "scale_length"].map(field) };

/** Listings judged against the guitars list, each missing the named fields. */
function summary(missing: string[][], checked = missing.length): RequiredFieldSummary {
  const byAsin = new Map<string, ListingRequiredFields>();
  missing.forEach((m, i) => byAsin.set(`A${i}`, { kind: "judged", list: LIST, missing: m.map(field), found: LIST.fields.length - m.length }));
  const expected = LIST.fields.length * missing.length;
  const found = expected - missing.reduce((s, m) => s + m.length, 0);
  return { checked, judged: missing.length, complete: missing.filter((m) => m.length === 0).length, fieldsFound: found, fieldsExpected: expected, noList: [], noListListings: checked - missing.length, notCaptured: 0, notJudged: 0, byAsin };
}

test("AI Readiness A: required fields filled, the Amazon Specs status word, the three fields missing most; B is the every-field share", () => {
  const req = summary([["connector_type", "material"], ["connector_type"], ["connector_type", "material", "instrument_size", "color", "body_shape", "brand"], []], 5);
  const [a, b] = readinessCandidates(req);
  assert.equal(a.id, "a");
  assert.equal(a.card.count, "23 of 32", "the Amazon Specs hero's N of M: fields found of fields expected");
  assert.equal(a.card.big, "72%*", "one listing has no list, so the figure carries the asterisk");
  assert.deepEqual(a.card.status, { tone: "danger", word: "Poor" });
  assert.equal(a.card.chart?.kind, "meter");
  assert.deepEqual(a.card.ranks.map((r) => [r.label, r.text]), [["Connector Type", "75%"], ["Material", "50%"], ["Body Shape", "25%"]]);
  assert.match(a.card.ranks[0].tip ?? "", /Missing on 3 of 4 judged listings/);
  assert.equal(a.card.subtitle, "Required fields filled on guitars listings");
  assert.equal(b.card.key, "specs-required-fields");
  assert.equal(b.card.count, "1* of 4");
  assert.deepEqual(missingGroups(req), [{ label: "6+", count: 1 }, { label: "3-5", count: 0 }, { label: "1-2", count: 2 }, { label: "0", count: 1 }]);
  assert.equal(readinessCandidates("loading")[0].card.big, PENDING_FIGURE_WORD);
  assert.equal(readinessCandidates(null)[0].card.big, "Not available*");
});

test("AI Search Visibility A: guides and blogs of every valid cited link, the same read as Citation Ecosystem; it carries the stores line", () => {
  const calls = many(10, () => call("acoustics", "fender_win", "Fender"));
  const citations = [...calls.slice(0, 6).map((c) => cite(c, "guitarworld.com")), ...calls.slice(0, 3).map((c) => cite(c, "sweetwater.com", 2)), cite(calls[9], "reddit.com", 3)];
  const ai = read(calls, citations);
  const [a, b] = searchCandidates(ai);
  const links = citationEvidence(calls, citations, "commercial").rows;
  const editorial = links.filter((r) => r.sourceClass === "editorial").length;
  assert.equal(a.card.count, `${editorial} of ${links.length}`);
  assert.equal(a.card.share, guideShare(calls, citations).share);
  assert.deepEqual(a.card.replaces, ["aeo-store-links"]);
  assert.ok(!a.card.ranks.some((r) => /brand|fender/i.test(r.label)), "the brand's own share is the Citations satellite's hero");
  assert.equal(b.card.chart?.kind, "bars");
  assert.equal(searchCandidates({ phase: "loading" } as AiSearchRead)[0].card.big, PENDING_FIGURE_WORD);
});

test("Competitive Radar A: the top rival's share, as Competitor Wins and the Run Summary count it; ranks are rivals only", () => {
  const calls = [...many(6, () => call("acoustics", "competitor_win", "Taylor")), ...many(3, () => call("electrics", "competitor_win", "Gibson")), ...many(11, () => call("electrics", "fender_win", "Fender"))];
  const [a, b] = radarCandidates(read(calls), "Fender", ["acoustics"]);
  const top = summarizeRun({ run: RUN, calls, probes: [], citations: [] } as never).topCompetitor!;
  assert.equal(a.card.count, `${top.wins} of ${top.resolved}`);
  assert.equal(a.card.title, "Taylor in place of Fender");
  assert.equal(a.card.big, "30%");
  assert.equal(a.card.rival, "Taylor");
  assert.deepEqual(a.card.ranks.map((r) => r.label), ["Taylor", "Gibson"]);
  assert.equal(rivalShare(calls, "Taylor"), 30);
  assert.equal(b.card.kind, "head-to-head");
  assert.ok(!b.card.ranks.some((r) => r.label.toLowerCase() === "acoustics"), "option B leaves out the Summary story's categories");
});

test("the story shows option A; a confirmed change alert takes over (the hook for change alerts part 2)", () => {
  const card = (title: string) => ({ title }) as StoryCard;
  const candidates = [{ id: "a" as const, card: card("A") }, { id: "b" as const, card: card("B") }];
  assert.equal(pickCard(candidates)?.title, "A");
  assert.equal(pickCard([...candidates].reverse())?.title, "A");
  assert.equal(pickCard(candidates, { story: "aeo", confirmed: true, card: card("Alert") })?.title, "Alert");
});

test("Steady rule: a change under 1 point reads Steady with no color, never 0.0 pts", () => {
  assert.equal(deltaText(-0.04), "Steady");
  assert.equal(deltaText(0.6), "Steady");
  assert.equal(deltaText(-12.6), "▼ 13 pts");
  assert.equal(deltaText(1.2), "▲ 1 pt");
  assert.deepEqual(trendWord(-0.6), { tone: "neutral", word: "Steady" });
  assert.deepEqual(trendWord(-13), { tone: "neutral", word: "Falling" });
  assert.deepEqual(trendStatus(0.9, true), { tone: "neutral", word: "Steady" });
  assert.equal(trendWord(null), null);
});

test("sparkline scale: a flat share stays flat (at least ±5 points), inside 0 to 100", () => {
  assert.deepEqual(sparkRange([18.3, 18.4, 18.0, 18.2]), { lo: 13.2, hi: 23.2 });
  assert.deepEqual(sparkRange([1, 1.2]), { lo: 0, hi: 10 });
  assert.deepEqual(sparkRange([99, 99.5]), { lo: 90, hi: 100 });
  assert.deepEqual(sparkRange([51.5, 39]), { lo: 39, hi: 51.5 }, "a real change keeps its own range");
});

test("the weekly line draws only the weeks that exist (a short history), its last point the big figure", () => {
  const recent = [...many(3, () => call("lamps", "competitor_win", "Petzl", "2026-11-30")), ...many(7, () => call("lamps", "fender_win", "Fender", "2026-11-30"))];
  const short = shareTrend({ latest: 30, end: "2026-12-08", current: recent, previous: null, value: (calls) => rivalShare(calls, "Petzl"), how: "How." });
  assert.deepEqual(short.points, [30]);
  assert.equal(short.delta, null);
  const old = [...many(2, () => call("lamps", "competitor_win", "Petzl", "2026-10-01")), ...many(8, () => call("lamps", "fender_win", "Fender", "2026-10-01"))];
  const long = shareTrend({ latest: 30.4, end: "2026-12-08", current: recent, previous: old, value: (calls) => rivalShare(calls, "Petzl"), how: "How." });
  assert.equal(long.points.at(-1), 30.4);
  assert.ok(long.points.length > 1);
  assert.equal(long.since, `since ${long.label.replace(/^Weekly, (\d+ \w+) to .*$/, "$1")}`);
});

test("the three card stories: one template for every client, no client names in the card code", () => {
  const code = readFileSync(new URL("../lib/story/spoke-cards.ts", import.meta.url), "utf8") + readFileSync(new URL("../components/v3/story/StoryCardLive.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(code, /\b(Fender|Ledlenser|Squier|FMIC)\b/);
});
