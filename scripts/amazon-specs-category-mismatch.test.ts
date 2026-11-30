import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import {
  categoryMismatch,
  categoryMismatches,
  judgeFlaggedListings,
  kindFromTitle,
  titleLead,
  type CatalogCategoryRow,
  type ProductKindRules,
} from "@/lib/findability/category-mismatch";
import { kindRuleFiles, kindRulesFor, validateKindRules } from "@/lib/findability/category-mismatch-rules";
import { mismatchCatalogPartial, mismatchJudgedLabel, mismatchWrongLabel } from "@/lib/findability/category-mismatch-copy";
import { catalogCategoryMap, mismatchReadFor } from "@/lib/findability/listing-catalog-category";
import { isExportTable } from "@/lib/export/tables";

const fender = kindRulesFor("fender") as ProductKindRules;
const ledlenser = kindRulesFor("ledlenser") as ProductKindRules;

function catalog(asin: string, category: string, group: string | null = null): CatalogCategoryRow {
  return { asin, catalog_category: category, catalog_group: group, catalog_ref: "0990215921", catalog_name: null };
}

test("rule files: one per client, valid, and none names a client in code", () => {
  for (const { source, raw } of kindRuleFiles()) assert.deepEqual(validateKindRules(raw, source), [], source);
  const files = readdirSync("data/amazon-type-rules").filter((name) => name.endsWith(".json"));
  assert.deepEqual(
    files.map((name) => `data/amazon-type-rules/${name}`).sort(),
    kindRuleFiles().map((file) => file.source).sort(),
  );
  const code = readFileSync("lib/findability/category-mismatch.ts", "utf8");
  assert.doesNotMatch(code, /\bfender\b|\bledlenser\b/i);
  assert.doesNotMatch(code, /GUITARS|FLASHLIGHT/);
  assert.equal(kindRulesFor("no-such-client"), null);
});

test("validateKindRules names each problem", () => {
  const problems = validateKindRules({ client_key: "x", status: "maybe", kinds: [{ id: "a", label: "", amazon_types: [] }] }, "x.json");
  assert.ok(problems.some((p) => p.includes("status")));
  assert.ok(problems.some((p) => p.includes("label missing")));
  assert.ok(problems.some((p) => p.includes("amazon_types needs")));
});

test("title lead stops at the extras", () => {
  const cuts = fender.title_cut_words;
  assert.equal(titleLead("Fender Pickups Bundle with Instrument Cable", cuts), "Fender Pickups");
  assert.equal(titleLead("Fender Pickguard for '72 Telecaster", cuts), "Fender Pickguard");
  assert.equal(titleLead("Squier Telecaster Electric Guitar (Olympic White) Gig Bag Bundle", cuts), "Squier Telecaster Electric Guitar");
  assert.equal(titleLead("Fender Spaghetti Logo T-Shirt, Olympic White, XL", cuts), "Fender Spaghetti Logo T-Shirt");
});

test("the title names its product last; a longer term wins a tie", () => {
  assert.equal(kindFromTitle(fender, "Fender Mexico Stratocaster Guitar Neck, 50's")?.kind.id, "parts");
  assert.equal(kindFromTitle(fender, "Squier Mini Precision Bass Guitar, Sunburst")?.kind.id, "basses");
  assert.equal(kindFromTitle(fender, "Fender Player II Stratocaster, Maple Fingerboard"), null);
});

test("catalog evidence: an accessory filed as a guitar is flagged on type and category", () => {
  const flag = categoryMismatch(fender, {
    asin: "B06ZXXHF6J",
    title: "Fender American Channel Bound Telecaster Neck, Modern C",
    amazonType: "GUITARS",
    amazonCategory: "Solid Body",
    catalog: catalog("B06ZXXHF6J", "Necks", "Guitar and Bass Parts"),
    brandSiteUrl: "https://www.fender.com/products/x",
  });
  assert.ok(flag);
  assert.equal(flag.wrong, "both");
  assert.equal(flag.likelyType, "INSTRUMENT_PARTS_AND_ACCESSORIES");
  assert.equal(flag.source, "catalog");
  assert.match(flag.why, /dealer catalog lists it under Necks \(0990215921\)/);
  assert.match(flag.why, /Amazon files it as GUITARS, the type for guitars/);
  assert.match(flag.why, /Amazon lists it in Solid Body, a category for guitars/);
  assert.equal(mismatchWrongLabel(flag), "Wrong type and category");
  assert.doesNotMatch(flag.why, /n't|—/);
});

test("catalog evidence wins over the title; a matching listing is not flagged", () => {
  const input = {
    asin: "B0GNNVLSN3",
    title: "Fender Vintera III Body and Tuning Machines",
    amazonType: "GUITARS",
    amazonCategory: "Solid Body",
    catalog: catalog("B0GNNVLSN3", "Electric Guitars", "Guitars"),
    brandSiteUrl: null,
  };
  assert.equal(categoryMismatch(fender, input), null);
  assert.equal(categoryMismatch(fender, { ...input, catalog: null })?.kind.id, "parts");
});

test("title evidence does not flag related kinds", () => {
  const bass = {
    asin: "B0GLH76V7K",
    title: "Squier by Fender Mini Precision Bass Guitar, 3-Colour Sunburst",
    amazonType: "STRINGED_INSTRUMENTS",
    amazonCategory: "Solid Body",
    catalog: null,
    brandSiteUrl: null,
  };
  assert.equal(categoryMismatch(fender, bass), null);
  const work = {
    asin: "B0C2FHVZ8R",
    title: "Ledlenser W5R Work Light",
    amazonType: "FLASHLIGHT",
    amazonCategory: "Handheld Flashlights",
    catalog: null,
    brandSiteUrl: null,
  };
  assert.equal(categoryMismatch(ledlenser, work), null);
});

test("a charger filed as a flashlight is flagged from its title", () => {
  const flag = categoryMismatch(ledlenser, {
    asin: "B09NNF5WCT",
    title: "LEDLENSER 502260 Charging Station (Charger)",
    amazonType: "FLASHLIGHT",
    amazonCategory: "Battery Chargers",
    catalog: null,
    brandSiteUrl: null,
  });
  assert.equal(flag?.wrong, "type");
  assert.equal(flag?.likelyType, "BATTERY_CHARGER");
  assert.equal(flag?.titleTerm, "charging station");
  assert.match(flag?.why ?? "", /The title says "charging station"/);
});

test("a listing with no product type and no named kind is not flagged", () => {
  assert.equal(
    categoryMismatch(fender, { asin: "B0X", title: "Fender Player II Telecaster", amazonType: null, amazonCategory: null, catalog: null, brandSiteUrl: null }),
    null,
  );
});

test("judging: flagged listings leave the wrong list", () => {
  const rows = [
    { asin: "B1", title: "Fender Telecaster Neck, Maple", category: "Solid Body", fender_url: null, fender_found: false },
    { asin: "B2", title: "Fender Thinline Electric Guitar - Blue", category: "Solid Body", fender_url: "https://x", fender_found: true },
    { asin: "B3", title: "Fender Stratocaster, Black", category: "Solid Body", fender_url: null, fender_found: null },
  ];
  const types = new Map([["B1", "GUITARS"], ["B2", "INSTRUMENT_PARTS_AND_ACCESSORIES"], ["B3", "GUITARS"]]);
  const flags = categoryMismatches(fender, rows, types, new Map());
  assert.deepEqual(flags.map((f) => f.asin), ["B1", "B2"]);
  assert.equal(flags[1].brandSiteUrl, "https://x");
  const judged = judgeFlaggedListings(flags, types, (type) => type === "GUITARS");
  assert.equal(judged.types.get("B2"), "GUITARS");
  assert.equal(judged.types.has("B1"), false);
  assert.ok(judged.notJudged.has("B1"));
  assert.equal(judged.types.get("B3"), "GUITARS");
  assert.equal(mismatchJudgedLabel(flags[0], judged), "Not available*");
  assert.equal(mismatchJudgedLabel(flags[1], judged), "Judged on the guitars list");
});

test("read: titles only until the catalog view is applied, with the asterisk", () => {
  const rows = [{ asin: "B1", title: "Fender Telecaster Neck", category: "Solid Body", fender_url: null, fender_found: null }] as never[];
  const types = { phase: "ready" as const, types: new Map([["B1", "GUITARS"]]) };
  const titleOnly = mismatchReadFor("fender", rows, types, { phase: "unavailable" });
  assert.equal(titleOnly?.catalogRead, false);
  assert.equal(titleOnly?.flags.length, 1);
  assert.equal(mismatchCatalogPartial(titleOnly!)?.reason, "coverage");
  const withCatalog = mismatchReadFor("fender", rows, types, {
    phase: "ready",
    rows: catalogCategoryMap([catalog("B1", "Electric Guitars", "Guitars")]),
  });
  assert.equal(withCatalog?.flags.length, 0);
  assert.equal(mismatchCatalogPartial(withCatalog!), null);
  assert.equal(mismatchReadFor("fender", rows, { phase: "unavailable" }, { phase: "unavailable" }), null);
  assert.equal(mismatchReadFor("no-such-client", rows, types, { phase: "unavailable" }), null);
});

test("the finding has a server CSV", () => {
  assert.equal(isExportTable("amazon-specs-mismatch"), true);
});

test("migration is additive and says how to undo it", () => {
  const sql = readFileSync("supabase/migrations/20261130120000_listing_catalog_category_view.sql", "utf8");
  assert.match(sql, /Undo:/);
  assert.match(sql, /DROP VIEW IF EXISTS public\.canvas_listing_catalog_category/);
  assert.match(sql, /DROP VIEW IF EXISTS ledlenser\.canvas_listing_catalog_category/);
  assert.doesNotMatch(sql, /^\s*(ALTER|DROP|DELETE|UPDATE|INSERT)\b/im);
  assert.match(sql, /security_invoker = true/);
  assert.doesNotMatch(sql, /GRANT SELECT [^;]* TO anon/);
});
