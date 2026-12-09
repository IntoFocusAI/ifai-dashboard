/**
 * FDD A-12: one brand, one row, past spellings (brand-fold.ts). Brian Magazu, 9 Dec 2026: merge true aliases
 * and obvious typos automatically ("PRS" / "Paul Reed Smith", "Ernie Ball Music Man" / "Music Man",
 * "C.F. Martin" / "Martin", "Ibaneb" / "Ibanez"), with no hand-typed list per client; staff correct the rare
 * miss. A rival's sub-brand (ESP LTD and LTD for ESP) counts under the rival, the way Squier counts for Fender.
 *
 * The merges are found from the client's own brand counts (command.ai_answer_brand_spellings), one side at a
 * time: the client's brand family and the rivals are never merged into each other here, so no merge can turn
 * a win into a loss or a loss into a win. The client's family stays a separate staff fact
 * (command.client_brand_family). Rules, each conservative:
 *
 *   company words   "Klein Tools" / "Klein", "C.F. Martin" / "Martin": the same name once leading initials and
 *                   trailing company words (Guitars, Co., Inc, Tools, Lighting, ...) are set aside.
 *   parent brand    "Ernie Ball Music Man" / "Music Man": a brand written with another brand in the list in
 *                   front or behind, when the brand is the more common of the two.
 *   acronym         "PRS" / "Paul Reed Smith": a name written in capitals (3 to 5 letters) that is the first
 *                   letters of a longer name in the list.
 *   typo            "Ibaneb" / "Ibanez": one letter off (two for names of 10 letters or more), or the name cut
 *                   short inside a word ("LEDLens"), and the other spelling is used at least 10 times as often
 *                   and 20 times in all. Names under 6 letters, names that are a whole word of another brand
 *                   ("Tyler" in "James Tyler"), and names whose numbers differ ("Line 6") are never typos.
 *
 * Staff rules (command.brand_alias_rules, edited on /dashboard/brand-family): "same" merges two names the rules
 * miss, "different" stops an automatic merge, "family" counts a sub-brand under a rival (counting only: the
 * saved reading keeps the name the answer used).
 */
import { brandFoldKey, brandSpellingsFromCounts } from "./brand-fold";

export type AliasRuleKind = "same" | "different" | "family";
/** One row of command.brand_alias_rules: client_key null applies to every client. */
export type AliasRule = { client_key?: string | null; rule: AliasRuleKind; brand: string; alias: string };

export type AliasReason = "company words" | "parent brand" | "acronym" | "typo" | "staff: same brand" | "staff: family";
/** One merge, for review: `from` is counted as `to`. Counts are of the whole spelling group. */
export type AliasMerge = { from: string; to: string; reason: AliasReason; fromCount: number; toCount: number };

export type AliasBook = {
  /** Fold key -> fold key it counts as (only keys that move). */
  root: Map<string, string>;
  /** Fold key -> the name shown for it (most common spelling). */
  shown: Map<string, string>;
  merges: AliasMerge[];
};

export type AliasOptions = {
  /** Apply "family" rules (counting). Off when saving a reading: the reading keeps the sub-brand's name. */
  families?: boolean;
  /** Fold keys that must not be touched (the client's own brand family, on the rival side). */
  keepOut?: ReadonlySet<string>;
};

const COMPANY_WORDS = new Set([
  "guitar", "guitars", "guitarworks", "instrument", "instruments", "co", "company", "inc", "llc", "corp",
  "corporation", "group", "gmbh", "lighting", "systems", "tool", "tools", "gear", "electronics", "engineering",
  "labs", "industries", "international", "usa", "audio", "professional", "designs", "mfg", "manufacturing",
]);

const MIN_TYPO_LENGTH = 6;
const TYPO_RATIO = 10;
const TYPO_MIN_TARGET = 20;

/** Words of a name: no accents, lower case, letters and digits, "and" dropped (as brandFoldKey). */
export function brandWords(name: string): string[] {
  const plain = name.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const words = plain.split(/[^a-z0-9]+/).filter(Boolean);
  const kept = words.filter((w) => w !== "and");
  return kept.length > 0 ? kept : words;
}

/** The name's core: leading single-letter initials and trailing company words set aside. */
export function brandCore(name: string): string {
  const words = brandWords(name);
  let start = 0;
  while (start < words.length - 1 && words[start].length === 1 && /[a-z]/.test(words[start])) start += 1;
  if (start === 1) start = 0; // one letter ("D'Angelico", "K&K") is part of the name, not initials
  let end = words.length;
  while (end - 1 > start && COMPANY_WORDS.has(words[end - 1])) end -= 1;
  return words.slice(start, end).join("");
}

/** Optimal string alignment distance (one swap of neighbours counts as one edit), stopping past `max`. */
export function editDistance(a: string, b: string, max = 3): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j += 1) d[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    let best = Infinity;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      best = Math.min(best, d[i][j]);
    }
    if (best > max) return max + 1;
  }
  return d[a.length][b.length];
}

type Group = { key: string; n: number; shown: string; spellings: string[] };

function digits(key: string): string {
  return key.replace(/[^0-9]/g, "");
}

/** Whether `a` (rare) is a typo of `b` (common). */
function typoOf(a: Group, b: Group, wholeWords: ReadonlySet<string>): boolean {
  if (b.n < TYPO_MIN_TARGET || b.n < TYPO_RATIO * a.n) return false;
  if (a.key.length < MIN_TYPO_LENGTH || b.key.length < MIN_TYPO_LENGTH) return false;
  if (digits(a.key) !== digits(b.key) || wholeWords.has(a.key)) return false;
  const shortest = Math.min(a.key.length, b.key.length);
  if (editDistance(a.key, b.key, 2) <= (shortest >= 10 ? 2 : 1)) return true;
  // Cut short inside a word: "LEDLens" for "Ledlenser", never "Line" for "Line 6".
  if (b.key.startsWith(a.key) && b.key.length - a.key.length <= 3) {
    const atWordEnd = b.spellings.some((s) => {
      const words = brandWords(s);
      for (let i = 1; i < words.length; i += 1) if (words.slice(0, i).join("") === a.key) return true;
      return false;
    });
    return !atWordEnd && a.spellings.every((s) => brandWords(s).length === 1);
  }
  return false;
}

function acronymOf(a: Group, b: Group): boolean {
  if (a.key.length < 3 || a.key.length > 5 || !/^[a-z]+$/.test(a.key)) return false;
  if (!a.spellings.some((s) => /^[A-Z][A-Z.\s]*$/.test(s.trim()))) return false;
  return b.spellings.some((s) => {
    const words = brandWords(s);
    const plain = words.filter((w) => !COMPANY_WORDS.has(w));
    return [words, plain].some((ws) => ws.length === a.key.length && ws.length >= 3 && ws.map((w) => w[0]).join("") === a.key);
  });
}

/** `a` is `b` written with another listed brand in front or behind, and `b` is the more common of the two. */
function parentOf(a: Group, b: Group, groups: ReadonlyMap<string, Group>): boolean {
  if (b.key.length < 3) return false;
  return a.spellings.some((s) => {
    const words = brandWords(s);
    const bWords = brandWords(b.shown);
    for (const front of [true, false]) {
      const rest = front ? words.slice(0, words.length - bWords.length) : words.slice(bWords.length);
      const core = front ? words.slice(words.length - bWords.length) : words.slice(0, bWords.length);
      if (rest.length === 0 || core.join("") !== b.key) continue;
      const parent = groups.get(rest.join(""));
      if (parent && parent.key !== b.key && parent.n < b.n) return true;
    }
    return false;
  });
}

const byCount = (a: Group, b: Group) => b.n - a.n || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);

/**
 * The merges for one side (the client's brand family, or the rivals) of one client's brand counts.
 * `counted` is [spelling, how many times]; `rules` are the staff rules for this client (and every client).
 */
export function brandAliasBook(
  counted: Iterable<readonly [string, number]>,
  rules: readonly AliasRule[] = [],
  options: AliasOptions = {},
): AliasBook {
  const list = [...counted].filter(([s]) => typeof s === "string" && s.trim());
  const display = brandSpellingsFromCounts(list);
  const groups = new Map<string, Group>();
  for (const [raw, n] of list) {
    const name = raw.trim();
    const key = brandFoldKey(name);
    const g = groups.get(key) ?? { key, n: 0, shown: display.get(name) ?? name, spellings: [] };
    g.n += Number(n) || 0;
    if (!g.spellings.includes(name)) g.spellings.push(name);
    groups.set(key, g);
  }
  const keepOut = options.keepOut ?? new Set<string>();
  const usable = (k: string) => !keepOut.has(k);
  const pair = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  const never = new Set(rules.filter((r) => r.rule === "different").map((r) => pair(brandFoldKey(r.brand), brandFoldKey(r.alias))));

  const edge = new Map<string, { to: string; reason: AliasReason }>();
  const shown = new Map<string, string>();
  for (const g of groups.values()) shown.set(g.key, g.shown);

  // Staff rules first: they win over anything found automatically.
  for (const r of rules) {
    if (r.rule === "different" || (r.rule === "family" && !options.families)) continue;
    const to = brandFoldKey(r.brand);
    const from = brandFoldKey(r.alias);
    if (!to || !from || to === from || !usable(to) || !usable(from)) continue;
    if (!shown.has(to)) shown.set(to, r.brand.trim());
    edge.set(from, { to, reason: r.rule === "family" ? "staff: family" : "staff: same brand" });
  }

  const sorted = [...groups.values()].sort(byCount);
  const cores = new Map<string, Group[]>();
  for (const g of sorted) {
    for (const core of new Set(g.spellings.map(brandCore))) {
      if (core.length < 3) continue;
      cores.set(core, [...(cores.get(core) ?? []), g]);
    }
  }
  const wholeWords = new Set<string>();
  for (const g of groups.values()) {
    for (const s of g.spellings) {
      const words = brandWords(s);
      if (words.length > 1) for (const w of words) wholeWords.add(w);
    }
  }
  const allowed = (a: Group, b: Group) => a.key !== b.key && usable(a.key) && usable(b.key) && !never.has(pair(a.key, b.key));
  const add = (a: Group, b: Group, reason: AliasReason) => {
    if (!edge.has(a.key) && allowed(a, b)) edge.set(a.key, { to: b.key, reason });
  };

  // Company words: a core with its bare name present merges every form into the most common one.
  for (const [core, members] of cores) {
    if (!groups.has(core) || members.length < 2) continue;
    const top = members[0];
    for (const g of members.slice(1)) add(g, top, "company words");
  }
  for (const a of sorted) {
    for (const b of sorted) {
      if (edge.has(a.key)) break;
      if (byCount(b, a) >= 0) break; // only into a more common name
      if (parentOf(a, b, groups)) add(a, b, "parent brand");
      else if (acronymOf(a, b) || acronymOf(b, a)) add(a, b, "acronym");
    }
  }
  for (const a of [...sorted].reverse()) {
    if (edge.has(a.key)) continue;
    const target = sorted.find((b) => b !== a && allowed(a, b) && typoOf(a, b, wholeWords));
    if (target) add(a, target, "typo");
  }

  // Follow chains (A -> B -> C) to the end; a loop stops where it started.
  const root = new Map<string, string>();
  for (const from of edge.keys()) {
    let at = from;
    const seen = new Set([from]);
    while (edge.has(at) && !seen.has(edge.get(at)!.to)) {
      at = edge.get(at)!.to;
      seen.add(at);
    }
    if (at !== from && !never.has(pair(from, at))) root.set(from, at);
  }
  const total = (k: string) => groups.get(k)?.n ?? 0;
  const merges = [...root.entries()]
    .filter(([from]) => groups.has(from))
    .map(([from, to]): AliasMerge => ({
      from: shown.get(from) ?? from,
      to: shown.get(to) ?? to,
      reason: edge.get(from)!.reason,
      fromCount: total(from),
      toCount: total(to),
    }))
    .sort((a, b) => b.toCount - a.toCount || a.to.localeCompare(b.to) || b.fromCount - a.fromCount);
  return { root, shown, merges };
}

/** The name a brand is counted and shown as: the alias root's most common spelling, or null when it does not move. */
export function aliasName(book: AliasBook, brand: string | null | undefined): string | null {
  const name = brand?.trim();
  if (!name) return null;
  const to = book.root.get(brandFoldKey(name));
  return to ? (book.shown.get(to) ?? null) : null;
}

/** Staff rules that apply to a client: its own and every client's. */
export function rulesFor(rules: readonly AliasRule[], clientKey: string): AliasRule[] {
  return rules.filter((r) => r && (r.client_key == null || r.client_key === clientKey));
}

/** One row of public.ai_answer_brand_names. */
export type BrandNameRow = { spelling: string; n: number | string; in_family: boolean };

/**
 * For the staff page: the rival merges as the dashboard counts them, and rival spellings that look like the
 * client's own brand ("LEDLens" for Ledlenser). Those are never merged automatically (that would turn a loss
 * into a win); staff add them to the brand family with one click.
 */
export function mergeReview(names: readonly BrandNameRow[], rules: readonly AliasRule[]): { merges: AliasMerge[]; ownNames: AliasMerge[] } {
  const family = new Set(names.filter((r) => r.in_family).map((r) => brandFoldKey(r.spelling)));
  const rivals = names.filter((r) => !r.in_family).map((r): [string, number] => [r.spelling, Number(r.n) || 0]);
  const merges = brandAliasBook(rivals, rules, { families: true, keepOut: family }).merges;
  const everyName = names.map((r): [string, number] => [r.spelling, Number(r.n) || 0]);
  const ownNames = brandAliasBook(everyName).merges.filter(
    (m) => family.has(brandFoldKey(m.to)) && !family.has(brandFoldKey(m.from)),
  );
  return { merges, ownNames };
}
