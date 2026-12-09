/**
 * FDD A-12: the batch reader saves each brand in the spelling the client's readings use most for it ("BOSS"
 * is saved as "Boss"), so new readings stop splitting one brand into several. The counts come from
 * command.ai_answer_brand_spellings; the fold is lib/ai-search/brand-fold.ts, the one the dashboard counts with.
 *
 * It also saves a true alias or obvious typo under the brand it stands for ("Paul Reed Smith" as "PRS", "Ibaneb"
 * as "Ibanez"; lib/ai-search/brand-aliases.ts, with staff rules from command.brand_alias_rules). A rival's
 * sub-brand ("family" rule, ESP LTD under ESP) is saved as written and merged only when counted.
 *
 * A spelling is never moved into or out of the client's brand family (in_family), so a fold cannot turn a win
 * into a loss. Spellings the readings have not seen yet are saved as written. The rules text is unchanged.
 */
import { aliasName, brandAliasBook, rulesFor, type AliasBook, type AliasRule } from "../ai-search/brand-aliases";
import { brandFoldKey, brandSpellingsFromCounts } from "../ai-search/brand-fold";
import { brandKey } from "../client/brand-family-path";
import type { BrandNamed } from "./reader-rules";

/** One row of command.ai_answer_brand_spellings. */
export type SpellingCount = { client_key: string; spelling: string; n: number | string; in_family: boolean };

type ClientBook = { familyKeys: Set<string>; best: Map<string, string>; aliases: { f: AliasBook; r: AliasBook } };
/** Per client: the brand family's keys, and the spelling to save for each (family flag, fold key). */
export type SpellingBook = Map<string, ClientBook>;

const slot = (inFamily: boolean, spelling: string) => `${inFamily ? "f" : "r"}:${brandFoldKey(spelling)}`;

export function spellingBook(rows: readonly SpellingCount[], rules: readonly AliasRule[] = []): SpellingBook {
  const byClient = new Map<string, SpellingCount[]>();
  for (const row of rows) {
    if (!row?.client_key || typeof row.spelling !== "string" || !row.spelling.trim()) continue;
    byClient.set(row.client_key, [...(byClient.get(row.client_key) ?? []), row]);
  }
  const book: SpellingBook = new Map();
  for (const [client, list] of byClient) {
    const familyKeys = new Set(list.filter((r) => r.in_family).map((r) => brandKey(r.spelling)));
    const best = new Map<string, string>();
    const aliases = {} as ClientBook["aliases"];
    for (const inFamily of [true, false]) {
      const side = list.filter((r) => !!r.in_family === inFamily);
      const counted = side.map((r): [string, number] => [r.spelling, Number(r.n) || 0]);
      const shown = brandSpellingsFromCounts(counted);
      for (const r of side) best.set(slot(inFamily, r.spelling), shown.get(r.spelling.trim()) ?? r.spelling.trim());
      aliases[inFamily ? "f" : "r"] = brandAliasBook(counted, rulesFor(rules, client), { families: false });
    }
    book.set(client, { familyKeys, best, aliases });
  }
  return book;
}

/**
 * The spelling to save for a brand: the most common spelling of the brand it is an alias or typo of, else the
 * client's most common spelling of it, or the brand as written.
 */
export function savedSpelling(book: SpellingBook, client: string, brand: string): string {
  const name = brand.trim();
  const page = book.get(client);
  if (!page || !name) return brand;
  const inFamily = page.familyKeys.has(brandKey(name));
  return aliasName(page.aliases[inFamily ? "f" : "r"], name) ?? page.best.get(slot(inFamily, name)) ?? brand;
}

type BrandFields = { client_key: string; recommended_brand: string | null; brands_named: BrandNamed[] | null };

/** The reading row with its recommended brand and brands named in the saved spelling (spellings named twice merge). */
export function foldReadingBrands<T extends BrandFields>(row: T, book: SpellingBook): T {
  if (!book.has(row.client_key)) return row;
  const recommended = row.recommended_brand ? savedSpelling(book, row.client_key, row.recommended_brand) : row.recommended_brand;
  const merged = new Map<string, BrandNamed>();
  for (const b of row.brands_named ?? []) {
    if (!b || typeof b.brand !== "string") continue;
    const brand = savedSpelling(book, row.client_key, b.brand);
    const known = merged.get(brand);
    if (!known) {
      merged.set(brand, { ...b, brand });
      continue;
    }
    const words = [...(known.words ?? [])];
    for (const w of b.words ?? []) if (!words.includes(w)) words.push(w);
    merged.set(brand, { ...known, mentions: (Number(known.mentions) || 0) + (Number(b.mentions) || 0), words });
  }
  return { ...row, recommended_brand: recommended, brands_named: row.brands_named ? [...merged.values()] : row.brands_named };
}
