/* FDD C-05: the A-12 readings of matchup answers, for the brands they name and the deciding sentence.

   Read through public.ai_answer_readings_list (signed-in, the client's own members and IntoFocus
   staff; the same read the Run Details reading rows use), filtered to the candidate matchup
   questions, so the tab reads a few thousand rows, not the whole window. Wins themselves come from
   the call rows (lib/ai-search/answer-readings.ts), so this read failing never changes a figure. */

import { brandTermPattern } from "@/lib/ai-search/brand-words";
import { brandKey, BrandNames } from "@/lib/head-to-head/matchups";

export type MatchupReading = {
  call_id: string;
  prompt_key: string | null;
  engine: string | null;
  called_at: string | null;
  status: string;
  pick: string | null;
  recommended_brand: string | null;
  pick_rule?: number | null;
  pick_quote: string | null;
  brands_named: Array<{ brand?: unknown; words?: unknown }> | null;
};

const FIELDS = "call_id,prompt_key,engine,called_at,status,pick,recommended_brand,pick_rule,pick_quote,brands_named";
const PAGE = 1000;
const MAX_PAGES = 20;

type Result = PromiseLike<{ data: unknown; error: { message: string } | null }>;
type Query = Result & {
  select: (fields: string) => Query;
  in: (column: string, values: readonly string[]) => Query;
  order: (column: string, opts?: { ascending?: boolean }) => Query;
  range: (from: number, to: number) => Query;
};

/** The slice of the public Supabase client this read uses, so tests can pass a fake. */
export type MatchupReadingsClient = { rpc: (fn: string, args: Record<string, unknown>) => Query };

/** Every reading of these questions in [from, to). Throws on a failed read. */
export async function readMatchupReadings(
  client: MatchupReadingsClient,
  clientKey: string,
  keys: readonly string[],
  from: string,
  to: string,
): Promise<MatchupReading[]> {
  if (keys.length === 0) return [];
  const out: MatchupReading[] = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const { data, error } = await client
      .rpc("ai_answer_readings_list", { p_client_key: clientKey, p_from: from, p_to: to })
      .select(FIELDS)
      .in("prompt_key", keys)
      .order("called_at", { ascending: true })
      .order("call_id", { ascending: true })
      .range(page * PAGE, page * PAGE + PAGE - 1);
    if (error || !Array.isArray(data)) throw new Error(error?.message ?? "matchup readings read failed");
    for (const raw of data as MatchupReading[]) if (typeof raw?.call_id === "string") out.push(raw);
    if (data.length < PAGE) break;
  }
  return out;
}

/** Every brand the readings name or recommend, by key, for the rival-from-question rule. */
export function namedBrands(readings: readonly MatchupReading[], into: BrandNames = new BrandNames()): BrandNames {
  for (const r of readings) {
    if (r.recommended_brand) into.add(r.recommended_brand);
    for (const named of r.brands_named ?? []) if (typeof named?.brand === "string") into.add(named.brand);
  }
  return into;
}

// Deciding sentences ------------------------------------------------------------------------------

/**
 * Reader rule 9 (decision 218): one brand named at least twice as often as the next, and the model
 * found no pick. Its stored quote is not a deciding sentence, so it is never shown as one.
 */
export const COUNT_RULE = 9;

/**
 * One side of a matchup: the client's brand family or one rival. `terms` are the side's own words
 * (the client's brand_name_terms and product_line_terms, or the rival's name); each answer adds the
 * words its reading tied to that brand (brands_named[].words, for example "FG800" for Yamaha).
 */
type Side = ({ family: ReadonlySet<string> } | { rivalKey: string }) & { terms?: readonly string[] };

function onSide(side: Side, brand: string | null | undefined): boolean {
  const key = brandKey(brand);
  return "family" in side ? side.family.has(key) : key === side.rivalKey;
}

/**
 * The sentence supports its side only when it names that side: its brand or one of its product lines,
 * by the same fold (PM37, 8 Dec). "Choose Yamaha if: ..." under the client, or "Neither brand is
 * automatically better.", names no word of the side and is never shown under it.
 */
export function quoteNamesSide(quote: string, reading: MatchupReading, side: Side): boolean {
  const words = [...(side.terms ?? [])];
  for (const named of reading.brands_named ?? []) {
    if (typeof named?.brand !== "string" || !onSide(side, named.brand)) continue;
    words.push(named.brand);
    if (Array.isArray(named.words)) for (const w of named.words) if (typeof w === "string") words.push(w);
  }
  if (reading.recommended_brand && onSide(side, reading.recommended_brand)) words.push(reading.recommended_brand);
  return brandTermPattern(words)?.test(quote) ?? false;
}

/** Read answers to this question, in this selection, that recommend this side. */
function sidePicks(
  readings: readonly MatchupReading[],
  questionKey: string,
  side: Side,
  shown: ReadonlyMap<string, string>,
): MatchupReading[] {
  return readings.filter((r) => {
    if (r.prompt_key !== questionKey || r.status !== "read" || r.pick !== "brand" || !shown.has(r.call_id)) return false;
    return onSide(side, r.recommended_brand);
  });
}

/** A sentence with a price is never shown as a reason (spec section 7, seller wording R-15). */
const PRICE = /[$€£¥]\s?\d|\d\s?(?:usd|eur|gbp|dollars?|euros?|pounds?)\b/i;

/** The stored call id, without the run prefix a pooled window adds ("<run>:<call>"). */
export function storedCallId(rowId: string): string {
  return rowId.slice(rowId.lastIndexOf(":") + 1);
}

/** The calls on screen by stored call id, each with the id Run Details opens it by. */
export function shownCalls(calls: readonly { id: string }[]): Map<string, string> {
  return new Map(calls.map((row) => [storedCallId(row.id), row.id]));
}

/** `openId` is the id Run Details opens the answer by. */
/** Markdown marks and citation markers removed; the words stay exactly as written (spec section 3, rule 1). */
export function plainQuote(text: string): string {
  return text
    .replace(/\*\*|__|`/g, "")
    .replace(/^\s*(?:#{1,6}\s+|[-*•]\s+|\d+\.\s+)/, "")
    .replace(/\s*\[\d+\]/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export type Reason = { callId: string; openId: string; quote: string; engine: string | null; calledAt: string | null };

/**
 * The reader's deciding sentence (pick_quote, checked against the answer text by the reader) for
 * answers that recommend one side of a question, newest first, one per wording, at most `limit`.
 * `side` is "brand" (any family key) or a rival key. Only answers in `shown` count, so the date
 * pill and the engine switch govern the sentences too.
 */
export function reasons(
  readings: readonly MatchupReading[],
  questionKey: string,
  side: Side,
  shown: ReadonlyMap<string, string>,
  limit = 2,
): Reason[] {
  const picked = sidePicks(readings, questionKey, side, shown).filter((r) => {
    if (r.pick_rule === COUNT_RULE) return false;
    const quote = r.pick_quote?.trim();
    return Boolean(quote) && !PRICE.test(quote!) && quoteNamesSide(plainQuote(quote!), r, side);
  });
  const seen = new Set<string>();
  const out: Reason[] = [];
  for (const r of [...picked].sort((a, b) => (b.called_at ?? "").localeCompare(a.called_at ?? ""))) {
    const quote = plainQuote(r.pick_quote!);
    const wording = quote.toLowerCase();
    if (seen.has(wording)) continue;
    seen.add(wording);
    out.push({ callId: r.call_id, openId: shown.get(r.call_id) ?? r.call_id, quote, engine: r.engine, calledAt: r.called_at });
    if (out.length >= limit) break;
  }
  return out;
}

/** Picks for this side made by the count rule (rule 9): they count as wins but carry no deciding sentence. */
export function countRulePicks(
  readings: readonly MatchupReading[],
  questionKey: string,
  side: Side,
  shown: ReadonlyMap<string, string>,
): number {
  return sidePicks(readings, questionKey, side, shown).filter((r) => r.pick_rule === COUNT_RULE).length;
}
