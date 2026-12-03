/**
 * Catalog-peer signal for the Amazon Specs category mismatch (FDD D-12; Brian Magazu, 30 Nov 2026).
 *
 * For each client catalog category with at least PEER_MIN_LISTINGS listings that have a known
 * Amazon product type, the type more than PEER_MIN_SHARE of them use is the expected type. A
 * listing in that category filed as a different type is flagged Possibly miscategorized, unless
 * the rule-file check already flags it (its level then stands, and the peer evidence joins its
 * why). It needs no hand-built kinds, so it works for any client whose catalog names categories.
 *
 * The rule file stays the brand's word: when it names the kind for the category and that kind
 * takes the listing's type as one of its own, the peers do not overrule it.
 */

import {
  categoryMismatches,
  kindFromCatalog,
  kindOfType,
  type CatalogCategoryRow,
  type CategoryMismatch,
  type MismatchSourceRow,
  type PeerEvidence,
  type ProductKindRule,
  type ProductKindRules,
} from "@/lib/findability/category-mismatch";

/** A catalog category needs at least this many listings with a known product type. */
export const PEER_MIN_LISTINGS = 5;
/** The expected type must be used by more than this share of the category's listings. */
export const PEER_MIN_SHARE = 0.5;

function sameType(a: string, b: string): boolean {
  return a.toUpperCase() === b.toUpperCase();
}

/** The expected product type per catalog category, for categories that meet both thresholds. */
export function catalogPeerTypes(
  rows: readonly Pick<MismatchSourceRow, "asin">[],
  productTypes: ReadonlyMap<string, string>,
  catalog: ReadonlyMap<string, CatalogCategoryRow>,
): Map<string, Omit<PeerEvidence, "category">> {
  const byCategory = new Map<string, Map<string, number>>();
  const seen = new Set<string>();
  for (const row of rows) {
    const asin = row.asin.trim();
    if (seen.has(asin)) continue;
    seen.add(asin);
    const category = catalog.get(asin)?.catalog_category?.trim();
    const type = productTypes.get(asin)?.trim().toUpperCase();
    if (!category || !type) continue;
    const counts = byCategory.get(category) ?? new Map<string, number>();
    counts.set(type, (counts.get(type) ?? 0) + 1);
    byCategory.set(category, counts);
  }
  const expected = new Map<string, Omit<PeerEvidence, "category">>();
  for (const [category, counts] of byCategory) {
    const categoryCount = [...counts.values()].reduce((sum, n) => sum + n, 0);
    if (categoryCount < PEER_MIN_LISTINGS) continue;
    const [peerType, peerCount] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    if (peerCount / categoryCount <= PEER_MIN_SHARE) continue;
    expected.set(category, { peerType, peerCount, categoryCount });
  }
  return expected;
}

/** "9 of 10 listings in Desk Lamps are filed as LAMP." */
export function peerSentence(peers: PeerEvidence): string {
  const noun = peers.categoryCount === 1 ? "listing" : "listings";
  return `${peers.peerCount} of ${peers.categoryCount} ${noun} in ${peers.category} are filed as ${peers.peerType}.`;
}

/** The kind a peer flag points to: the rule file's kind when it takes the peer type, else the category. */
function peerKind(ruleKind: ProductKindRule | null, peers: PeerEvidence): ProductKindRule {
  if (ruleKind?.amazon_types.some((t) => sameType(t, peers.peerType))) return ruleKind;
  return {
    id: `catalog-peers:${peers.category}`,
    label: peers.category.toLowerCase(),
    amazon_types: [peers.peerType],
    catalog_categories: [peers.category],
    title_terms: [],
    amazon_categories: [],
  };
}

function peerFlag(
  rules: ProductKindRules,
  row: MismatchSourceRow,
  type: string,
  catalogRow: CatalogCategoryRow,
  peers: PeerEvidence,
  ruleKind: ProductKindRule | null,
): CategoryMismatch {
  const ref = catalogRow.catalog_ref ? ` (${catalogRow.catalog_ref})` : "";
  return {
    asin: row.asin.trim(),
    title: row.title?.trim() ?? "",
    currentType: type,
    currentCategory: row.category?.trim() || null,
    wrong: "type",
    level: "possible",
    possibleReason: "peers",
    likelyType: peers.peerType,
    kind: peerKind(ruleKind, peers),
    currentKind: kindOfType(rules, type),
    source: "catalog",
    catalog: catalogRow,
    titleTerm: null,
    brandSiteUrl: row.fender_found === false ? null : row.fender_url?.trim() || null,
    peers,
    why: `The ${rules.catalog_name} lists it under ${peers.category}${ref}. ${peerSentence(peers)} Amazon files this one as ${type}.`,
  };
}

/**
 * Every flagged listing, in row order: the rule-file flags, with catalog-peer evidence added to
 * those that also differ from their peers, plus a Possible flag for each other peer outlier.
 */
export function mismatchesWithCatalogPeers(
  rules: ProductKindRules,
  rows: readonly MismatchSourceRow[],
  productTypes: ReadonlyMap<string, string>,
  catalog: ReadonlyMap<string, CatalogCategoryRow>,
): CategoryMismatch[] {
  const ruleFlags = new Map(categoryMismatches(rules, rows, productTypes, catalog).map((flag) => [flag.asin, flag]));
  const expected = catalogPeerTypes(rows, productTypes, catalog);
  const seen = new Set<string>();
  const flags: CategoryMismatch[] = [];
  for (const row of rows) {
    const asin = row.asin.trim();
    if (seen.has(asin)) continue;
    seen.add(asin);
    const ruleFlag = ruleFlags.get(asin) ?? null;
    const catalogRow = catalog.get(asin) ?? null;
    const category = catalogRow?.catalog_category?.trim();
    const type = productTypes.get(asin)?.trim() || null;
    const peer = category ? expected.get(category) : undefined;
    if (!catalogRow || !category || !type || !peer || sameType(type, peer.peerType)) {
      if (ruleFlag) flags.push(ruleFlag);
      continue;
    }
    const peers: PeerEvidence = { category, ...peer };
    if (ruleFlag) {
      flags.push({ ...ruleFlag, peers, why: `${ruleFlag.why} ${peerSentence(peers)}` });
      continue;
    }
    const ruleKind = kindFromCatalog(rules, catalogRow);
    // The rule file names this category's kind and takes the listing's type as its own.
    if (ruleKind?.amazon_types.some((t) => sameType(t, type))) continue;
    flags.push(peerFlag(rules, row, type, catalogRow, peers, ruleKind));
  }
  return flags;
}
