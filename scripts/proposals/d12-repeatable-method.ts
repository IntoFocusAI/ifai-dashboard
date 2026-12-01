/**
 * Worker 34.4, PROPOSAL ONLY (docs/proposals/d12-repeatable-miscategorization.md). Not wired into
 * the app, not a test. It measures a miscategorization method that needs no per-client rule file
 * against today's rule-file flags (FDD D-12), on the same three read views the dashboard uses.
 *
 * Read-only: it signs in as the review account (IFAI_REVIEW_EMAIL / IFAI_REVIEW_PASSWORD) and
 * sends GET requests only. It never writes to the database.
 *
 * Run from the repo root:
 *   node --experimental-strip-types --import ./scripts/register-alias.mjs \
 *     --import ./scripts/register-ts-extensions.mjs scripts/proposals/d12-repeatable-method.ts [cacheDir]
 * With cacheDir, the rows are saved there on the first run and reused after (keep it outside the repo).
 *
 * The client list below is which data to measure on. The method itself (proposedFlags and
 * everything it calls) takes rows only and never sees a client key.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { CatalogCategoryRow } from "@/lib/findability/category-mismatch";
import { mismatchesWithCatalogPeers } from "@/lib/findability/category-mismatch-peers";
import { kindRulesFor } from "@/lib/findability/category-mismatch-rules";

// ---------------------------------------------------------------------------------------------
// The proposed method
// ---------------------------------------------------------------------------------------------

export type Listing = {
  asin: string;
  title: string;
  /** Amazon product type (Keepa product_type_name). */
  type: string | null;
  /** Amazon category the listing sits in (canvas_spec_readiness.category). */
  amazonCategory: string | null;
  /** The client's catalog category, when the client gave a catalog. Optional. */
  catalogCategory: string | null;
};

/** A shelf needs at least this many listings with a known product type. */
export const SHELF_MIN_LISTINGS = 5;
/** The shelf's usual type must be used by more than this share of its listings. */
export const SHELF_MIN_SHARE = 0.5;
/** A category this uniform makes a listing whose title names its own type a Likely wrong category. */
export const STRONG_SHARE = 0.9;
/** A type this many outliers share is a close relative of the usual type, not a one-off slip. */
export const SECOND_TYPE_MIN = 5;
/** Words that start the extras in a title (the same list both rule files carry today). */
export const TITLE_CUT_WORDS = ["bundle", "with", "for", "includes", "compatible", "+", ",", " - ", "("];
/** Two titles are twins when they share at least this share of their words. */
export const TWIN_MIN_OVERLAP = 0.6;
/** A product name needs at least this many words before it is matched. */
export const TWIN_MIN_WORDS = 3;
/** A listing needs at least this many twins before they count. */
export const TWIN_MIN_COUNT = 3;

export type ShelfKind = "amazon-category" | "catalog-category" | "title-twins";

export type Vote = {
  shelf: ShelfKind;
  /** The shelf's name: the category, or "listings with nearly the same title". */
  name: string;
  expectedType: string;
  agree: number;
  total: number;
  /** Up to three listings on the shelf filed as the expected type, as evidence links. */
  examples: string[];
};

export type ProposedFlag = {
  asin: string;
  title: string;
  currentType: string;
  currentCategory: string | null;
  wrong: "type" | "category";
  level: "likely" | "possible";
  /** Null when the category is what looks wrong and the data cannot name the right one. */
  likelyType: string | null;
  votes: Vote[];
  /** The word in the title that names the type it is filed under, when one does. */
  titleNamesType: string | null;
  why: string;
};

/** Words in a product type name that describe nothing on their own. */
const TYPE_FILLER = new Set(["and", "or", "other", "misc", "product", "products", "accessory", "accessories", "part", "parts", "equipment", "abis", "home", "utility", "instrument", "tool", "good", "supply", "item", "recreation", "sporting", "beauty", "outdoor"]);

/** The title up to the first cut word, so a bundle or a color variant is read by its main product. */
export function titleLead(title: string): string {
  let end = title.length;
  for (const word of TITLE_CUT_WORDS) {
    const pattern = /^[a-z0-9]/i.test(word) ? new RegExp(`(^|[^a-z0-9])${word}($|[^a-z0-9])`, "i") : new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const match = pattern.exec(title);
    if (match && match.index > 0 && match.index < end) end = match.index;
  }
  return title.slice(0, end).trim();
}

function singular(word: string): string {
  if (word.endsWith("ies") && word.length > 4) return `${word.slice(0, -3)}y`;
  if (word.endsWith("s") && !word.endsWith("ss") && word.length > 3) return word.slice(0, -1);
  return word;
}

function words(text: string): string[] {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean).map(singular);
}

/** The words a product type name itself carries: CARRIER_BAG_CASE gives carrier, bag, case. */
export function typeWords(type: string): string[] {
  return words(type.replace(/_/g, " ")).filter((w) => !TYPE_FILLER.has(w) && w.length > 2);
}

/**
 * The word in the title that names the type the listing is filed under ("T-Shirt" for SHIRT), or
 * null. A multi-word type needs its last word (MUSICAL_INSTRUMENT_STRING needs "string").
 */
export function titleNamesType(title: string, type: string): string | null {
  const head = words(type.replace(/_/g, " ")).at(-1);
  if (!head || TYPE_FILLER.has(head)) return null;
  return words(title).includes(head) ? head : null;
}

function majority(types: readonly string[]): { type: string; agree: number; total: number } | null {
  if (types.length < SHELF_MIN_LISTINGS) return null;
  const counts = new Map<string, number>();
  for (const t of types) counts.set(t, (counts.get(t) ?? 0) + 1);
  const [type, agree] = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  return agree / types.length > SHELF_MIN_SHARE ? { type, agree, total: types.length } : null;
}

function shelfVotes(listings: readonly Listing[], shelf: ShelfKind, key: (l: Listing) => string | null): Map<string, Vote> {
  const groups = new Map<string, Listing[]>();
  for (const l of listings) {
    const k = key(l)?.trim();
    if (!k || !l.type) continue;
    groups.set(k, [...(groups.get(k) ?? []), l]);
  }
  const votes = new Map<string, Vote>();
  for (const [name, members] of groups) {
    const top = majority(members.map((m) => m.type as string));
    if (!top) continue;
    const examples = members.filter((m) => m.type === top.type).slice(0, 3).map((m) => m.asin);
    for (const m of members) {
      if (m.type !== top.type) votes.set(m.asin, { shelf, name, expectedType: top.type, agree: top.agree, total: top.total, examples });
    }
  }
  return votes;
}

/** Title twins: the listings whose product names (the title before its extras) share most of their words. */
function twinVotes(listings: readonly Listing[]): Map<string, Vote> {
  const typed = listings.filter((l) => l.type);
  const sets = typed.map((l) => new Set(words(titleLead(l.title))));
  const votes = new Map<string, Vote>();
  typed.forEach((l, i) => {
    const twins: Listing[] = [];
    // A product name of one or two words (a brand alone) is too little to match on.
    if (sets[i].size < TWIN_MIN_WORDS) return;
    typed.forEach((other, j) => {
      if (i === j || sets[j].size < TWIN_MIN_WORDS) return;
      let shared = 0;
      for (const w of sets[i]) if (sets[j].has(w)) shared += 1;
      const union = sets[i].size + sets[j].size - shared;
      if (union > 0 && shared / union >= TWIN_MIN_OVERLAP) twins.push(other);
    });
    if (twins.length < TWIN_MIN_COUNT) return;
    const counts = new Map<string, number>();
    for (const t of twins) counts.set(t.type as string, (counts.get(t.type as string) ?? 0) + 1);
    const [type, agree] = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    if (type === l.type || agree / twins.length <= SHELF_MIN_SHARE) return;
    votes.set(l.asin, {
      shelf: "title-twins",
      name: "listings with nearly the same title",
      expectedType: type,
      agree,
      total: twins.length,
      examples: twins.filter((t) => t.type === type).slice(0, 3).map((t) => t.asin),
    });
  });
  return votes;
}

function voteSentence(v: Vote): string {
  if (v.shelf === "title-twins") return `${v.agree} of ${v.total} listings with nearly the same title are filed as ${v.expectedType}.`;
  const where = v.shelf === "amazon-category" ? `Amazon's ${v.name} category` : `${v.name} in the client catalog`;
  return `${v.agree} of ${v.total} listings in ${where} are filed as ${v.expectedType}.`;
}

/**
 * The proposed flags. A listing is flagged when it is filed as a different product type than most
 * of the listings it sits with, on any of three shelves: its Amazon category, its catalog
 * category (when the client gave a catalog), and the listings with nearly the same title.
 *
 *   wrong = type      the shelves point to another type and the title does not name the filed type.
 *   wrong = category  the title names the type it is filed under ("T-Shirt" filed as SHIRT), so the
 *                     type stands and the Amazon category is the odd one.
 *   Likely            two shelves agree on the same other type, and the filed type is a one-off on
 *                     them (fewer than 5 outliers share it). For a wrong category: the category is
 *                     at least 90% one other type.
 *   Possible          everything else: one shelf only, or a type 5 or more outliers share (a close
 *                     relative of the usual type, such as a second type Amazon accepts).
 */
export function proposedFlags(listings: readonly Listing[]): ProposedFlag[] {
  const sources = [
    shelfVotes(listings, "amazon-category", (l) => l.amazonCategory),
    shelfVotes(listings, "catalog-category", (l) => l.catalogCategory),
    twinVotes(listings),
  ];
  // How many outliers share each (filed type, expected type) pair across the brand.
  const pairCounts = new Map<string, Set<string>>();
  for (const l of listings) {
    for (const s of sources) {
      const v = s.get(l.asin);
      if (!v || !l.type) continue;
      const k = `${l.type}>${v.expectedType}`;
      pairCounts.set(k, (pairCounts.get(k) ?? new Set()).add(l.asin));
    }
  }
  const flags: ProposedFlag[] = [];
  for (const l of listings) {
    if (!l.type) continue;
    const votes = sources.map((s) => s.get(l.asin)).filter((v): v is Vote => v != null);
    if (votes.length === 0) continue;
    const tally = new Map<string, Vote[]>();
    for (const v of votes) tally.set(v.expectedType, [...(tally.get(v.expectedType) ?? []), v]);
    const [likelyType, backing] = [...tally.entries()].sort((a, b) => b[1].length - a[1].length || b[1][0].agree / b[1][0].total - a[1][0].agree / a[1][0].total)[0];
    const named = titleNamesType(l.title, l.type);
    const evidence = backing.map(voteSentence).join(" ");
    if (named) {
      // The title names the filed type, so the type stands. Only the Amazon category can be off.
      const category = backing.find((v) => v.shelf === "amazon-category");
      if (!category) continue;
      flags.push({
        asin: l.asin, title: l.title, currentType: l.type, currentCategory: l.amazonCategory, wrong: "category",
        level: category.agree / category.total >= STRONG_SHARE ? "likely" : "possible",
        likelyType: null, votes: backing, titleNamesType: named,
        why: `The title says "${named}" and Amazon files it as ${l.type}, which fits. ${voteSentence(category)} The category is the odd one.`,
      });
      continue;
    }
    const shared = pairCounts.get(`${l.type}>${likelyType}`)?.size ?? 0;
    const secondType = shared >= SECOND_TYPE_MIN;
    flags.push({
      asin: l.asin, title: l.title, currentType: l.type, currentCategory: l.amazonCategory, wrong: "type",
      level: backing.length >= 2 && !secondType ? "likely" : "possible",
      likelyType, votes: backing, titleNamesType: null,
      why: `${evidence} Amazon files this one as ${l.type}${secondType ? `, as it does ${shared - 1} other listings that sit with ${likelyType} listings` : ""}.`,
    });
  }
  return flags;
}

// ---------------------------------------------------------------------------------------------
// Measurement (reads, today's flags, comparison)
// ---------------------------------------------------------------------------------------------

type SpecRow = { asin: string; title: string | null; category: string | null };
type TypeRow = { asin: string; product_type: string | null };

const VIEWS = ["canvas_spec_readiness", "canvas_amazon_product_types", "canvas_listing_catalog_category"] as const;
/** Which data to measure on: client key (rule file name) and its read schema. */
const MEASURED: ReadonlyArray<{ key: string; schema: string }> = [
  { key: "fender", schema: "public" },
  { key: "ledlenser", schema: "ledlenser" },
];

async function signIn(url: string, key: string): Promise<string> {
  const email = process.env.IFAI_REVIEW_EMAIL;
  const password = process.env.IFAI_REVIEW_PASSWORD;
  if (!email || !password) throw new Error("IFAI_REVIEW_EMAIL/IFAI_REVIEW_PASSWORD not set; ask the PM");
  const res = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: key, "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const token = ((await res.json()) as { access_token?: string }).access_token;
  if (!token) throw new Error(`review sign-in failed (${res.status})`);
  return token;
}

async function readView(url: string, key: string, token: string, schema: string, view: string): Promise<unknown[]> {
  const rows: unknown[] = [];
  for (let from = 0; ; from += 1000) {
    const res = await fetch(`${url}/rest/v1/${view}?select=*&order=asin.asc`, {
      headers: { apikey: key, authorization: `Bearer ${token}`, "accept-profile": schema, range: `${from}-${from + 999}` },
    });
    if (!res.ok) throw new Error(`${schema}.${view}: ${res.status} ${(await res.text()).slice(0, 200)}`);
    const page = (await res.json()) as unknown[];
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}

async function load(cacheDir: string | undefined, client: { key: string; schema: string }) {
  const out: Record<string, unknown[]> = {};
  let token: string | null = null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
  for (const view of VIEWS) {
    const file = cacheDir ? `${cacheDir}/${client.key}.${view}.json` : null;
    if (file && existsSync(file)) {
      out[view] = JSON.parse(readFileSync(file, "utf8")) as unknown[];
      continue;
    }
    token ??= await signIn(url, key);
    out[view] = await readView(url, key, token, client.schema, view);
    if (file) {
      mkdirSync(cacheDir as string, { recursive: true });
      writeFileSync(file, JSON.stringify(out[view]));
    }
  }
  return {
    spec: out.canvas_spec_readiness as SpecRow[],
    types: out.canvas_amazon_product_types as TypeRow[],
    catalog: out.canvas_listing_catalog_category as CatalogCategoryRow[],
  };
}

function short(title: string): string {
  return title.length > 78 ? `${title.slice(0, 75)}...` : title;
}

async function main() {
  const cacheDir = process.argv[2];
  for (const client of MEASURED) {
    const { spec, types, catalog } = await load(cacheDir, client);
    const typeMap = new Map(types.filter((t) => t.product_type?.trim()).map((t) => [t.asin.trim(), (t.product_type as string).trim()]));
    const catalogMap = new Map(catalog.map((c) => [c.asin.trim(), c]));
    const rules = kindRulesFor(client.key);
    if (!rules) throw new Error(`no rule file for ${client.key}`);
    const today = mismatchesWithCatalogPeers(rules, spec, typeMap, catalogMap);
    const todayBy = new Map(today.map((f) => [f.asin, f]));

    const listings: Listing[] = spec.map((r) => ({
      asin: r.asin.trim(),
      title: r.title?.trim() ?? "",
      type: typeMap.get(r.asin.trim()) ?? null,
      amazonCategory: r.category?.trim() || null,
      catalogCategory: catalogMap.get(r.asin.trim())?.catalog_category?.trim() || null,
    }));
    const noCatalog = listings.map((l) => ({ ...l, catalogCategory: null }));

    for (const [label, input] of [["with client catalog", listings], ["no client catalog (day one)", noCatalog]] as const) {
      const proposed = proposedFlags(input);
      const propBy = new Map(proposed.map((f) => [f.asin, f]));
      const agreed = proposed.filter((f) => todayBy.has(f.asin));
      const added = proposed.filter((f) => !todayBy.has(f.asin));
      const dropped = today.filter((f) => !propBy.has(f.asin));
      const count = (level: string, list: readonly { level: string }[]) => list.filter((f) => f.level === level).length;
      console.log(`\n===== ${client.key}, ${label}: ${spec.length} listings`);
      console.log(`today (rule file): ${count("likely", today)} likely, ${count("possible", today)} possible`);
      console.log(`proposed:          ${count("likely", proposed)} likely, ${count("possible", proposed)} possible`);
      console.log(`agreed ${agreed.length} | new ${added.length} | dropped ${dropped.length}`);
      console.log(`level moves among agreed: ${agreed.filter((f) => f.level !== todayBy.get(f.asin)?.level).length}`);
      if (label !== "with client catalog") continue;
      console.log("-- AGREED");
      for (const f of agreed) {
        const t = todayBy.get(f.asin);
        console.log(`  ${f.asin} [today ${t?.level} -> ${t?.likelyType} | proposed ${f.level} ${f.wrong} -> ${f.likelyType}] ${short(f.title)}\n      ${f.why}`);
      }
      console.log("-- NEW");
      for (const f of added) console.log(`  ${f.asin} [${f.level} ${f.wrong} -> ${f.likelyType}] filed ${f.currentType} in ${f.currentCategory} | ${short(f.title)}\n      ${f.why}`);
      console.log("-- DROPPED");
      for (const f of dropped) console.log(`  ${f.asin} [today ${f.level} ${f.wrong} -> ${f.likelyType}, ${f.source}${f.peers ? "+peers" : ""}] filed ${f.currentType} in ${f.currentCategory} | ${short(f.title)}\n      ${f.why}`);
    }
  }
}

if (process.argv[1]?.endsWith("d12-repeatable-method.ts")) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
