/* FDD C-05 Head to head (docs/c05-head-to-head-spec.md, decisions 200, 201 and 228).

   Pure functions: which shopping questions are matchups, which rival each names, and who AI
   recommends in them. Wins are the brand each answer recommends (FDD A-12 readings, already on the
   call rows through lib/ai-search/answer-readings.ts); "no clear pick" is its own group. The rival
   comes from the question text, confirmed against the brands the stored answers name, never from a
   settings list (decision 201). Nothing here names a client (X-35): own-brand words are passed in. */

import { brandFoldKey, brandSpellingsFromCounts } from "@/lib/ai-search/brand-fold";
import { brandTermPattern } from "@/lib/ai-search/brand-words";
import { categoryLeadStatus, type CategoryLeadStatus } from "@/lib/ai-search/category-on-track";
import { resolvedUnbrandedDiscovery } from "@/lib/ai-search/competitors";
import { API_ENGINES, engineGroup, type EngineGroup } from "@/lib/ai-search/engine-group";
import { callOutcome, cleanPrompt } from "@/lib/ai-search/run-metrics";
import type { AiCallRow } from "@/lib/ai-search/types";

/** Shares start at this many answers; below it a figure shows counts only and no mark (spec section 3). */
export const MIN_SHARE_ANSWERS = 10;

/** Rivals AI recommends in at least this many no-brand answers join the picker (decision 200). */
export const PICKER_MIN_NO_BRAND = 10;

/**
 * One key per brand: the shared A-12 fold (lib/ai-search/brand-fold.ts, PR 429), so "Boss" and "BOSS"
 * group here exactly as they do on Competitor Wins and Category Battlecards.
 */
export function brandKey(name: string | null | undefined): string {
  const trimmed = (name ?? "").trim();
  return trimmed ? brandFoldKey(trimmed) : "";
}

/** Names seen for each brand key, with how often; the most common spelling is shown. */
export class BrandNames {
  private readonly seen = new Map<string, Map<string, number>>();

  add(name: string | null | undefined, times = 1): void {
    const key = brandKey(name);
    if (!key || !name) return;
    const spellings = this.seen.get(key) ?? new Map<string, number>();
    spellings.set(name.trim(), (spellings.get(name.trim()) ?? 0) + times);
    this.seen.set(key, spellings);
  }

  keys(): string[] {
    return [...this.seen.keys()];
  }

  /** The most common spelling (the shared fold's tie rule); the key itself when the brand was never seen. */
  name(key: string): string {
    const spellings = this.seen.get(key);
    if (!spellings) return key;
    const first = [...spellings.keys()][0]!;
    return brandSpellingsFromCounts(spellings.entries()).get(first) ?? first;
  }
}

// Detection ------------------------------------------------------------------------------------

const COMPARISON = /\s+(?:vs\.?|versus|compared\s+(?:to|with)|or)\s+/i;

/** The question's sides: text up to the first ":" or "?", split on a comparison word. Fewer than two: []. */
export function questionSides(text: string): string[] {
  const head = cleanPrompt(text).split(/[:?]/)[0] ?? "";
  const sides = head
    .split(COMPARISON)
    .map((side) => side.trim())
    .filter(Boolean);
  return sides.length >= 2 ? sides : [];
}

export type QuestionKind = "head_to_head" | "own_products" | "none";

export type Rival = { key: string; name: string };

export type MatchupQuestion = { key: string; text: string; category: string | null; rivals: Rival[] };

/** What the detection rule needs from the client and the answers. */
export type DetectionWords = {
  /** True when a side names the client brand or one of its product lines (brand_name_terms, product_line_terms). */
  isOwnSide: (side: string) => boolean;
  /** Every brand the stored answers name or recommend, by key, with its shown spelling. */
  brands: BrandNames;
  /** Brand keys that count as the client's own (its brand family). Never a rival. */
  family: ReadonlySet<string>;
};

function rivalsInSide(side: string, words: DetectionWords): Array<Rival & { at: number; length: number }> {
  const found: Array<Rival & { at: number; length: number }> = [];
  for (const key of words.brands.keys()) {
    if (words.family.has(key)) continue;
    const name = words.brands.name(key);
    const match = brandTermPattern([name])?.exec(side);
    if (match) found.push({ key, name, at: match.index, length: match[0].length });
  }
  // A shorter brand inside a longer match ("Diamond" in "Black Diamond") is the longer brand.
  return found.filter(
    (a) => !found.some((b) => b !== a && b.length > a.length && b.at <= a.at && a.at + a.length <= b.at + b.length),
  );
}

/**
 * Head to head: one side names the client brand and another side names a brand the answers name
 * that is not the client's. Every side the client's own: a comparison of its own products, left out.
 */
export function classifyQuestion(text: string, words: DetectionWords): { kind: QuestionKind; rivals: Rival[] } {
  const sides = questionSides(text);
  if (sides.length === 0) return { kind: "none", rivals: [] };
  const own = sides.map((side) => words.isOwnSide(side));
  if (!own.some(Boolean)) return { kind: "none", rivals: [] };
  if (own.every(Boolean)) return { kind: "own_products", rivals: [] };
  const rivals: Rival[] = [];
  sides.forEach((side, i) => {
    if (own[i]) return;
    // One rival per side: the brand named first in it ("Sire Marcus Miller P5" is Sire, even when an
    // answer lists the Marcus Miller line as a brand of its own).
    const rival = rivalsInSide(side, words).sort((a, b) => a.at - b.at || b.length - a.length)[0];
    if (rival && !rivals.some((r) => r.key === rival.key)) rivals.push({ key: rival.key, name: rival.name });
  });
  return rivals.length > 0 ? { kind: "head_to_head", rivals } : { kind: "none", rivals: [] };
}

/** Questions with a comparison word and one side naming the client: the only ones whose readings are read. */
export function candidateQuestions(calls: readonly AiCallRow[], isOwnSide: (side: string) => boolean) {
  const out = new Map<string, { key: string; text: string; category: string | null }>();
  for (const row of calls) {
    if (row.prompt_kind !== "commercial" || !row.prompt_key || out.has(row.prompt_key)) continue;
    const sides = questionSides(row.prompt ?? "");
    if (sides.some(isOwnSide)) out.set(row.prompt_key, { key: row.prompt_key, text: cleanPrompt(row.prompt), category: row.category });
  }
  return [...out.values()];
}

/** The head-to-head questions among the window's calls, in question-key order. */
export function headToHeadQuestions(calls: readonly AiCallRow[], words: DetectionWords): MatchupQuestion[] {
  return candidateQuestions(calls, words.isOwnSide)
    .map((q) => ({ ...q, rivals: classifyQuestion(q.text, words).rivals }))
    .filter((q) => q.rivals.length > 0)
    .sort((a, b) => a.key.localeCompare(b.key, "en", { numeric: true }));
}

// Tallies --------------------------------------------------------------------------------------

export type MatchupTally = {
  /** Answers recommending the client brand (its family counts with it). */
  brand: number;
  /** Answers recommending this rival. */
  rival: number;
  /** Answers recommending a third brand. */
  another: number;
  /** Answers with no clear pick. */
  noPick: number;
};

export const EMPTY_TALLY: MatchupTally = { brand: 0, rival: 0, another: 0, noPick: 0 };

/** Answers with a clear pick: the share's denominator (decision 200). */
export const resolvedOf = (t: MatchupTally) => t.brand + t.rival + t.another;
/** Every answered answer: no clear pick is shown as N of this. */
export const answeredOf = (t: MatchupTally) => resolvedOf(t) + t.noPick;

function addCall(t: MatchupTally, row: AiCallRow, rivalKey: string): MatchupTally {
  const outcome = callOutcome(row);
  if (outcome === "fender_win" || outcome === "fender_win_disqualified") return { ...t, brand: t.brand + 1 };
  if (outcome === "competitor_win") {
    return brandKey(row.primary_brand) === rivalKey ? { ...t, rival: t.rival + 1 } : { ...t, another: t.another + 1 };
  }
  if (outcome === "unresolved") return { ...t, noPick: t.noPick + 1 };
  return t;
}

export function tallyCalls(calls: readonly AiCallRow[], rivalKey: string): MatchupTally {
  return calls.reduce((t, row) => addCall(t, row, rivalKey), EMPTY_TALLY);
}

export type ReadSplit = { read: AiCallRow[]; unread: { all: number; search: number; api: number } };

/**
 * This tab counts only answers with an A-12 reading (PM37, 8 Dec: C-05 was released on what each
 * answer recommends). An answer with no reading (outcome `unread` since 9 Dec, or a run kept on the
 * brand named most when the readings could not be read) is left out, and counted for the asterisk.
 */
export function splitByReading(calls: readonly AiCallRow[]): ReadSplit {
  const read: AiCallRow[] = [];
  const unread = { all: 0, search: 0, api: 0 };
  for (const row of calls) {
    if (row.reading) {
      read.push(row);
      continue;
    }
    const outcome = callOutcome(row);
    if (outcome !== "fender_win" && outcome !== "fender_win_disqualified" && outcome !== "competitor_win" && outcome !== "unresolved" && outcome !== "unread") continue;
    unread.all += 1;
    unread[engineGroup(row.engine)] += 1;
  }
  return { read, unread };
}

/** The calls of the questions that name this rival. */
export function rivalCalls(calls: readonly AiCallRow[], questions: readonly MatchupQuestion[], rivalKey: string): AiCallRow[] {
  const keys = new Set(questions.filter((q) => q.rivals.some((r) => r.key === rivalKey)).map((q) => q.key));
  return calls.filter((row) => row.prompt_key != null && keys.has(row.prompt_key));
}

/** On track, Tied or Behind by the Battlecards lead rule; null under 10 answers with a clear pick. */
export function matchupStatus(t: MatchupTally): Exclude<CategoryLeadStatus, "not_available"> | null {
  if (resolvedOf(t) < MIN_SHARE_ANSWERS) return null;
  const status = categoryLeadStatus({ resolved: resolvedOf(t), fenderWins: t.brand, topRivalWins: t.rival });
  return status === "not_available" ? null : status;
}

function fmt(n: number): string {
  return n.toLocaleString("en-US");
}

/** "55% of 1,727" from 10 answers up, else "3 of 7". */
export function shareText(n: number, of: number): string {
  if (of <= 0) return "No answers";
  if (of < MIN_SHARE_ANSWERS) return `${fmt(n)} of ${fmt(of)}`;
  return `${Math.round((100 * n) / of)}% of ${fmt(of)}`;
}

export type EngineRow = { key: string; group: EngineGroup; tally: MatchupTally };

function engineOrder(engine: string): number {
  const api = API_ENGINES.indexOf(engine);
  return api >= 0 ? 100 + api : 0;
}

/** One row per engine with an answer: live web engines first, then model memory (decision 228). */
export function engineRows(calls: readonly AiCallRow[], rivalKey: string): EngineRow[] {
  const byEngine = new Map<string, AiCallRow[]>();
  for (const row of calls) {
    const key = (row.engine ?? "").trim().toLowerCase();
    if (key) byEngine.set(key, [...(byEngine.get(key) ?? []), row]);
  }
  return [...byEngine.entries()]
    .map(([key, rows]) => ({ key, group: engineGroup(key), tally: tallyCalls(rows, rivalKey) }))
    .filter((row) => answeredOf(row.tally) > 0)
    .sort((a, b) => engineOrder(a.key) - engineOrder(b.key) || a.key.localeCompare(b.key));
}

/** The live web or model memory total, adding up that group's engine rows. */
export function groupTally(rows: readonly EngineRow[], group: EngineGroup): MatchupTally {
  return rows
    .filter((row) => row.group === group)
    .reduce(
      (t, row) => ({
        brand: t.brand + row.tally.brand,
        rival: t.rival + row.tally.rival,
        another: t.another + row.tally.another,
        noPick: t.noPick + row.tally.noPick,
      }),
      EMPTY_TALLY,
    );
}

// No-brand figures and the picker ----------------------------------------------------------------

export type NoBrandTally = { key: string; wins: number; resolved: number };

/** AI's pick in no-brand shopping answers, per rival, by the shared brand fold; the Competitor Wins population. */
export function noBrandTallies(calls: readonly AiCallRow[], names: BrandNames): NoBrandTally[] {
  const resolved = resolvedUnbrandedDiscovery([...calls]);
  const wins = new Map<string, number>();
  for (const row of resolved) {
    if (callOutcome(row) !== "competitor_win") continue;
    const key = brandKey(row.primary_brand);
    if (!key) continue;
    names.add(row.primary_brand);
    wins.set(key, (wins.get(key) ?? 0) + 1);
  }
  return [...wins.entries()].map(([key, n]) => ({ key, wins: n, resolved: resolved.length }));
}

export type PickerRival = Rival & { headToHead: boolean; noBrandWins: number; headToHeadAnswers: number };

/**
 * Rivals a matchup question names, plus rivals AI recommends in 10 or more no-brand answers
 * (decision 200). Order: no-brand wins, most first; rivals only in matchups follow by their matchup
 * answers; ties A to Z.
 */
export function pickerRivals(
  calls: readonly AiCallRow[],
  questions: readonly MatchupQuestion[],
  noBrand: readonly NoBrandTally[],
  names: BrandNames,
): PickerRival[] {
  const out = new Map<string, PickerRival>();
  for (const q of questions) {
    for (const r of q.rivals) {
      if (out.has(r.key)) continue;
      const answers = answeredOf(tallyCalls(rivalCalls(calls, questions, r.key), r.key));
      out.set(r.key, { ...r, headToHead: true, noBrandWins: 0, headToHeadAnswers: answers });
    }
  }
  for (const t of noBrand) {
    const known = out.get(t.key);
    if (known) known.noBrandWins = t.wins;
    else if (t.wins >= PICKER_MIN_NO_BRAND) {
      out.set(t.key, { key: t.key, name: names.name(t.key), headToHead: false, noBrandWins: t.wins, headToHeadAnswers: 0 });
    }
  }
  const ranked = (r: PickerRival) => r.noBrandWins >= PICKER_MIN_NO_BRAND || !r.headToHead;
  return [...out.values()].sort((a, b) => {
    if (ranked(a) !== ranked(b)) return ranked(a) ? -1 : 1;
    if (ranked(a)) return b.noBrandWins - a.noBrandWins || a.name.localeCompare(b.name);
    return b.headToHeadAnswers - a.headToHeadAnswers || a.name.localeCompare(b.name);
  });
}

// Lead sentence (story-layer voice; DRAFT wording for Brian Magazu) -------------------------------

export function leadSentence(
  brand: string,
  rival: string,
  matchup: MatchupTally | null,
  noBrand: NoBrandTally | null,
): string {
  if (!matchup) {
    const first = `No question yet asks AI to choose between ${brand} and ${rival}.`;
    if (!noBrand || noBrand.resolved <= 0) return first;
    return `${first} When shoppers name no brand, AI recommends ${rival} in ${shareText(noBrand.wins, noBrand.resolved)} answers.`;
  }
  const first = matchupSentence(brand, rival, matchup);
  if (!noBrand || noBrand.resolved <= 0) return first;
  return `${first} When shoppers name no brand, AI recommends ${rival} in ${shareText(noBrand.wins, noBrand.resolved)} answers.`;
}

function matchupSentence(brand: string, rival: string, matchup: MatchupTally): string {
  const n = resolvedOf(matchup);
  if (n === 0) return `When shoppers ask AI to choose, no answer has a clear pick yet: ${fmt(matchup.noPick)} with no clear pick.`;
  if (n < MIN_SHARE_ANSWERS) {
    return `When shoppers ask AI to choose, ${fmt(n)} answers have a clear pick so far: ${brand} in ${fmt(matchup.brand)}, ${rival} in ${fmt(matchup.rival)}.`;
  }
  if (matchup.rival > matchup.brand) {
    return `When shoppers ask AI to choose, AI recommends ${rival} over ${brand}: ${shareText(matchup.rival, n)} answers.`;
  }
  if (matchup.brand > matchup.rival) {
    return `When shoppers ask AI to choose, AI recommends ${brand} over ${rival}: ${shareText(matchup.brand, n)} answers.`;
  }
  return `When shoppers ask AI to choose, AI is split between ${brand} and ${rival}: ${shareText(matchup.brand, n)} answers each.`;
}
