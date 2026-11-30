/**
 * Amazon Specs category mismatch (FDD D-12). Brian Magazu approved the rule on 30 Nov 2026 (client
 * catalog first, then title, else no call); the two levels below are proposed.
 *
 * A listing is flagged when its Amazon product type, or its Amazon category, belongs to a
 * different kind of product than the one it is. What the product is comes from, in order:
 *   1. The client's own catalog (its category for the listing's catalog row). The catalog is the
 *      brand's word, so the listing is flagged when its product type is not one the kind accepts,
 *      or its Amazon category belongs to another kind that shares no type with this one.
 *   2. Otherwise the listing title, read up to the first word that starts the extras
 *      ("bundle", "with", "for", a comma and so on, from the rule file). The kind is the one the
 *      title names last ("Telecaster Neck" is a neck). The title is weaker evidence, so the type
 *      is flagged only when it belongs to another kind that shares no type with this one; the
 *      category is checked the same way.
 *   3. Otherwise no call is made.
 * The kinds (accepted Amazon product types, catalog categories, title words, Amazon categories)
 * are client data in data/amazon-type-rules/<client_key>.json, never code. The likely right type
 * is the first type the kind accepts. The brand-site page is named as evidence when the spec
 * check found one; it does not decide the kind.
 *
 * Two levels (proposed). A flag is Likely miscategorized when the evidence names a clearly better
 * place, and Possibly miscategorized when the current filing could still hold the product:
 *   - the type is one the kind can also be filed under, though its first type fits better
 *     (the rule file's also_fits);
 *   - the type belongs to a related kind (one that shares a type with this kind);
 *   - the title is the only evidence and the type belongs to no kind in the rule file;
 *   - the title is the only evidence and it also names the kind the type belongs to, while the
 *     Amazon category agrees with the type (a torch sold with its case); the category is then
 *     part of the same maybe.
 * Any other wrong Amazon category, and every other wrong type, is Likely. Only Likely listings leave the
 * field list for the type they are filed under; Possible listings are listed and judged as filed.
 */

export type ProductKindRule = {
  id: string;
  /** Plain name, lower case: "guitar and amp parts". */
  label: string;
  /** Amazon product types this kind may be filed under. The first is the likely right type. */
  amazon_types: string[];
  /** Types the kind can also be filed under, though amazon_types fit better: Possibly miscategorized. */
  also_fits?: string[];
  /** The client's catalog categories (narrow or wide) that are this kind. */
  catalog_categories: string[];
  /** Words or phrases in a listing title that name this kind. */
  title_terms: string[];
  /** Amazon categories that belong to this kind. */
  amazon_categories: string[];
};

export type ProductKindRules = {
  client_key: string;
  status: "proposed" | "approved";
  /** What the client calls its catalog: "dealer catalog", "product sheet". */
  catalog_name: string;
  /** Words that start the extras in a title; the title is read up to the first one. */
  title_cut_words: string[];
  kinds: ProductKindRule[];
};

/** The client's catalog row for a listing (canvas_listing_catalog_category). */
export type CatalogCategoryRow = {
  asin: string;
  catalog_category: string | null;
  catalog_group: string | null;
  catalog_ref: string | null;
  catalog_name: string | null;
};

export type MismatchInput = {
  asin: string;
  title: string | null;
  amazonType: string | null;
  amazonCategory: string | null;
  catalog: CatalogCategoryRow | null;
  brandSiteUrl: string | null;
};

export type MismatchSource = "catalog" | "title";

/** Likely: a clearly better place exists. Possible: the evidence leans to another place. */
export type MismatchLevel = "likely" | "possible";

/** Why a type flag is Possible rather than Likely. */
export type PossibleReason = "also-fits" | "related" | "unknown-type" | "title-names-both";

export type CategoryMismatch = {
  asin: string;
  title: string;
  currentType: string | null;
  currentCategory: string | null;
  /** What is filed wrong: the product type, the Amazon category, or both. */
  wrong: "type" | "category" | "both";
  level: MismatchLevel;
  /** Set when the level is possible. */
  possibleReason: PossibleReason | null;
  likelyType: string;
  kind: ProductKindRule;
  /** The kind the current product type belongs to, when it belongs to one. */
  currentKind: ProductKindRule | null;
  source: MismatchSource;
  /** Catalog evidence: the category used and the catalog row. */
  catalog: CatalogCategoryRow | null;
  /** Title evidence: the words that named the kind. */
  titleTerm: string | null;
  brandSiteUrl: string | null;
  why: string;
};

function norm(text: string | null | undefined): string {
  return (text ?? "").trim().toLowerCase();
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function termPattern(term: string): RegExp {
  return new RegExp(`(^|[^a-z0-9])${escapeRegExp(norm(term))}(?=$|[^a-z0-9])`, "gi");
}

/** Whole-word match, case-insensitive; "t-shirt" and "gig bag" match as written. */
export function titleHasTerm(text: string, term: string): boolean {
  return termPattern(term).test(text);
}

/** Where the last whole-word match of a term ends in the text, or -1. */
function lastTermEnd(text: string, term: string): number {
  let end = -1;
  for (const match of text.matchAll(termPattern(term))) end = match.index + match[0].length;
  return end;
}

/** The title up to the first cut word, so a bundle is read by its main product. */
export function titleLead(title: string, cutWords: readonly string[]): string {
  let end = title.length;
  for (const word of cutWords) {
    const pattern = /^[a-z0-9]/i.test(word)
      ? new RegExp(`(^|[^a-z0-9])${escapeRegExp(word)}($|[^a-z0-9])`, "i")
      : new RegExp(escapeRegExp(word));
    const match = pattern.exec(title);
    if (match && match.index < end) end = match.index;
  }
  return title.slice(0, end).trim();
}

function acceptsType(kind: ProductKindRule, type: string | null): boolean {
  return type != null && kind.amazon_types.some((t) => t.toUpperCase() === type.toUpperCase());
}

function ownsCategory(kind: ProductKindRule, category: string | null): boolean {
  return category != null && kind.amazon_categories.some((c) => norm(c) === norm(category));
}

/** The first kind that accepts this product type, or null. */
export function kindOfType(rules: ProductKindRules, type: string | null): ProductKindRule | null {
  return rules.kinds.find((kind) => acceptsType(kind, type)) ?? null;
}

/** The kind the client's catalog row names: its narrow category first, then its wider group. */
export function kindFromCatalog(rules: ProductKindRules, row: CatalogCategoryRow | null): ProductKindRule | null {
  if (!row) return null;
  for (const name of [row.catalog_category, row.catalog_group]) {
    if (!norm(name)) continue;
    const kind = rules.kinds.find((k) => k.catalog_categories.some((c) => norm(c) === norm(name)));
    if (kind) return kind;
  }
  return null;
}

/**
 * The kind the title names last, with the term that named it. A product title names its own
 * product last ("Telecaster Neck", "Torch Accessories"), so the last term wins; when two terms end
 * at the same place, the longer one wins ("bass guitar" over "guitar"), then the earlier kind.
 */
export function kindFromTitle(
  rules: ProductKindRules,
  title: string | null,
): { kind: ProductKindRule; term: string } | null {
  const lead = titleLead(title ?? "", rules.title_cut_words);
  if (!lead) return null;
  let best: { kind: ProductKindRule; term: string; end: number } | null = null;
  for (const kind of rules.kinds) {
    for (const term of kind.title_terms) {
      const end = lastTermEnd(lead, term);
      if (end < 0) continue;
      if (!best || end > best.end || (end === best.end && term.length > best.term.length)) {
        best = { kind, term, end };
      }
    }
  }
  return best ? { kind: best.kind, term: best.term } : null;
}

function sharesType(a: ProductKindRule, b: ProductKindRule): boolean {
  return a.amazon_types.some((type) => acceptsType(b, type));
}

function alsoFits(kind: ProductKindRule, type: string | null): boolean {
  return type != null && (kind.also_fits ?? []).some((t) => t.toUpperCase() === type.toUpperCase());
}

function namesKind(text: string, kind: ProductKindRule): boolean {
  return kind.title_terms.some((term) => titleHasTerm(text, term));
}

type TypeCall = { wrong: false } | { wrong: true; level: MismatchLevel; reason: PossibleReason | null; other: ProductKindRule | null };

/**
 * Whether the product type is wrong for the kind, and how sure the call is. The catalog is the
 * brand's word, so any type the kind does not take is wrong; the title is weaker evidence.
 */
function typeCall(
  rules: ProductKindRules,
  kind: ProductKindRule,
  type: string | null,
  category: string | null,
  source: MismatchSource,
  lead: string,
): TypeCall {
  if (type == null || acceptsType(kind, type)) return { wrong: false };
  if (alsoFits(kind, type)) return { wrong: true, level: "possible", reason: "also-fits", other: null };
  const typeKinds = rules.kinds.filter((other) => other.id !== kind.id && acceptsType(other, type));
  const related = typeKinds.find((other) => sharesType(other, kind));
  if (related) return { wrong: true, level: "possible", reason: "related", other: related };
  const other = typeKinds[0] ?? null;
  if (source === "catalog") return { wrong: true, level: "likely", reason: null, other };
  if (!other) return { wrong: true, level: "possible", reason: "unknown-type", other: null };
  const namedToo = typeKinds.find((k) => namesKind(lead, k) && ownsCategory(k, category));
  if (namedToo) return { wrong: true, level: "possible", reason: "title-names-both", other: namedToo };
  return { wrong: true, level: "likely", reason: null, other };
}

/**
 * An Amazon category that belongs to another kind, where no kind that owns it shares a product
 * type with this one. Related kinds (guitars and bass guitars, flashlights and work lights) share
 * a type, so their categories do not flag each other.
 */
function categoryOfOtherKind(rules: ProductKindRules, kind: ProductKindRule, category: string | null): boolean {
  if (!category || ownsCategory(kind, category)) return false;
  const owners = rules.kinds.filter((other) => other.id !== kind.id && ownsCategory(other, category));
  return owners.length > 0 && !owners.some((owner) => sharesType(owner, kind));
}

function typeWhy(input: MismatchInput, kind: ProductKindRule, call: Extract<TypeCall, { wrong: true }>): string {
  const type = input.amazonType;
  if (call.reason === "also-fits") return `Amazon files it as ${type}, a type that can hold it, though ${kind.amazon_types[0]} fits it better.`;
  if (call.reason === "related") return `Amazon files it as ${type}, the type for ${call.other?.label}, a close match.`;
  if (call.reason === "title-names-both") {
    const named = call.other?.title_terms.find((t) => titleHasTerm(input.title ?? "", t)) ?? call.other?.label;
    return `The title also says "${named}", and Amazon files it as ${type} in ${input.amazonCategory}, both for ${call.other?.label}.`;
  }
  return call.other ? `Amazon files it as ${type}, the type for ${call.other.label}.` : `Amazon files it as ${type}.`;
}

function whyText(
  rules: ProductKindRules,
  input: MismatchInput,
  kind: ProductKindRule,
  call: TypeCall,
  categoryWrong: boolean,
  source: MismatchSource,
  term: string | null,
): string {
  const evidence =
    source === "catalog"
      ? `The ${rules.catalog_name} lists it under ${input.catalog?.catalog_category ?? input.catalog?.catalog_group}${
          input.catalog?.catalog_ref ? ` (${input.catalog.catalog_ref})` : ""
        }, so it belongs with ${kind.label}.`
      : `The title says "${term}", so it belongs with ${kind.label}.`;
  const parts: string[] = [];
  if (call.wrong) parts.push(typeWhy(input, kind, call));
  if (categoryWrong && !(call.wrong && call.reason === "title-names-both")) {
    const owner = rules.kinds.find((k) => k.id !== kind.id && ownsCategory(k, input.amazonCategory));
    parts.push(`Amazon lists it in ${input.amazonCategory}${owner ? `, a category for ${owner.label}` : ""}.`);
  }
  return `${evidence} ${parts.join(" ")}`;
}

/** The mismatch for one listing, or null when it matches or no kind can be named. */
export function categoryMismatch(rules: ProductKindRules, input: MismatchInput): CategoryMismatch | null {
  const type = input.amazonType?.trim() || null;
  const category = input.amazonCategory?.trim() || null;
  const currentKind = kindOfType(rules, type);

  const catalogKind = kindFromCatalog(rules, input.catalog);
  let kind: ProductKindRule | null = null;
  let source: MismatchSource = "catalog";
  let term: string | null = null;
  if (catalogKind) {
    kind = catalogKind;
  } else {
    const named = kindFromTitle(rules, input.title);
    if (!named) return null;
    kind = named.kind;
    term = named.term;
    source = "title";
  }

  const lead = titleLead(input.title ?? "", rules.title_cut_words);
  const call = typeCall(rules, kind, type, category, source, lead);
  const categoryWrong = categoryOfOtherKind(rules, kind, category);
  if (!call.wrong && !categoryWrong) return null;
  const wrong = call.wrong && categoryWrong ? "both" : call.wrong ? "type" : "category";
  // When Amazon's type and category agree with each other and the title names that kind too, the
  // category is part of the same maybe (a torch sold with its case), not a second clear error.
  const categoryLikely = categoryWrong && !(call.wrong && call.reason === "title-names-both");
  const level: MismatchLevel = categoryLikely || (call.wrong && call.level === "likely") ? "likely" : "possible";
  return {
    asin: input.asin,
    title: input.title?.trim() ?? "",
    currentType: type,
    currentCategory: category,
    wrong,
    level,
    possibleReason: level === "possible" && call.wrong ? call.reason : null,
    likelyType: kind.amazon_types[0],
    kind,
    currentKind,
    source,
    catalog: source === "catalog" ? input.catalog : null,
    titleTerm: source === "title" ? term : null,
    brandSiteUrl: input.brandSiteUrl?.trim() || null,
    why: whyText(rules, input, kind, call, categoryWrong, source, term),
  };
}

export type MismatchSourceRow = {
  asin: string;
  title: string | null;
  category?: string | null;
  fender_url?: string | null;
  fender_found?: boolean | null;
};

/** Every flagged listing, in the order the rows came, one per ASIN. */
export function categoryMismatches(
  rules: ProductKindRules,
  rows: readonly MismatchSourceRow[],
  productTypes: ReadonlyMap<string, string>,
  catalog: ReadonlyMap<string, CatalogCategoryRow>,
): CategoryMismatch[] {
  const seen = new Set<string>();
  const flags: CategoryMismatch[] = [];
  for (const row of rows) {
    const asin = row.asin.trim();
    if (seen.has(asin)) continue;
    seen.add(asin);
    const flag = categoryMismatch(rules, {
      asin,
      title: row.title,
      amazonType: productTypes.get(asin) ?? null,
      amazonCategory: row.category ?? null,
      catalog: catalog.get(asin) ?? null,
      brandSiteUrl: row.fender_found === false ? null : (row.fender_url ?? null),
    });
    if (flag) flags.push(flag);
  }
  return flags;
}

export type MismatchJudgement = {
  /** Product types to judge required fields by: a flagged listing takes its likely right type. */
  types: Map<string, string>;
  /** Flagged listings whose likely right type has no approved field list: Not available*. */
  notJudged: Map<string, CategoryMismatch>;
};

/**
 * How Amazon Specs judges flagged listings (D-12): a Likely listing is never judged against the list
 * for the type or category it is filed under by mistake; a Possible listing is judged as filed. A flagged listing is judged against the list for its likely
 * right type when that type has one (hasList), and otherwise reads Not available* until refiled.
 */
export function judgeFlaggedListings(
  flags: readonly CategoryMismatch[],
  productTypes: ReadonlyMap<string, string>,
  hasList: (productType: string) => boolean,
): MismatchJudgement {
  const types = new Map(productTypes);
  const notJudged = new Map<string, CategoryMismatch>();
  for (const flag of flags) {
    // Possible listings stay judged as filed; only Likely listings leave that list.
    if (flag.level !== "likely") continue;
    if (hasList(flag.likelyType)) {
      types.set(flag.asin, flag.likelyType);
    } else {
      types.delete(flag.asin);
      notJudged.set(flag.asin, flag);
    }
  }
  return { types, notJudged };
}
