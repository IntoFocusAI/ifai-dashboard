import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import {
  categoryMismatch,
  categoryMismatches,
  kindFromTitle,
  titleLead,
  type CatalogCategoryRow,
  type ProductKindRules,
} from "@/lib/findability/category-mismatch";
import { kindRuleFiles, kindRulesFor, validateKindRules } from "@/lib/findability/category-mismatch-rules";
import {
  mismatchCatalogPartial,
  mismatchCountLabel,
  mismatchLevelLabel,
  mismatchLevelTip,
  mismatchWrongLabel,
} from "@/lib/findability/category-mismatch-copy";
import { catalogCategoryMap, mismatchReadFor } from "@/lib/findability/listing-catalog-category";
import {
  catalogPeerTypes,
  mismatchesWithCatalogPeers,
  PEER_MIN_LISTINGS,
  PEER_MIN_SHARE,
} from "@/lib/findability/category-mismatch-peers";
import { isExportTable } from "@/lib/export/tables";
import { MISMATCH_FINDING_NAME, MISMATCH_ROW_ID, mismatchPlanItem } from "@/lib/fender-canvas/action-items-mismatch-row";
import { landOnPlanItem, takePlanLanding } from "@/lib/fender-canvas/plan-landing";
import { inPriorities, onRoadmap, rankPlan } from "@/lib/fender-canvas/roadmap-plan";
import { mismatchCounts } from "@/lib/findability/listing-catalog-category";
import { queueItemKey } from "@/lib/set-aside/keys";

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
  for (const file of ["lib/findability/category-mismatch.ts", "lib/findability/category-mismatch-peers.ts"]) {
    const code = readFileSync(file, "utf8");
    assert.doesNotMatch(code, /\bfender\b|\bledlenser\b/i, file);
    assert.doesNotMatch(code, /GUITARS|FLASHLIGHT/, file);
  }
  assert.equal(kindRulesFor("no-such-client"), null);
});

test("validateKindRules names each problem", () => {
  const problems = validateKindRules({ client_key: "x", status: "maybe", kinds: [{ id: "a", label: "", amazon_types: [] }] }, "x.json");
  assert.ok(problems.some((p) => p.includes("status")));
  assert.ok(problems.some((p) => p.includes("label missing")));
  assert.ok(problems.some((p) => p.includes("amazon_types needs")));
  const alsoFits = validateKindRules(
    { ...fender, kinds: [{ ...fender.kinds[0], also_fits: "STRINGED_INSTRUMENTS" }] },
    "y.json",
  );
  assert.ok(alsoFits.some((p) => p.includes("also_fits must be a list")));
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
  assert.equal(flag.level, "likely");
  assert.equal(mismatchLevelLabel(flag), "Likely miscategorized");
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

test("title evidence: a type the kind also fits is possible; an accepted type is not flagged", () => {
  const bass = {
    asin: "B0GLH76V7K",
    title: "Squier by Fender Mini Precision Bass Guitar, 3-Colour Sunburst",
    amazonType: "STRINGED_INSTRUMENTS",
    amazonCategory: "Solid Body",
    catalog: null,
    brandSiteUrl: null,
  };
  const flag = categoryMismatch(fender, bass);
  assert.equal(flag?.level, "possible");
  assert.equal(flag?.possibleReason, "also-fits");
  assert.equal(flag?.likelyType, "GUITARS");
  assert.match(flag?.why ?? "", /STRINGED_INSTRUMENTS, a type that can hold it, though GUITARS fits it better/);
  assert.equal(categoryMismatch(fender, { ...bass, amazonType: "GUITARS" }), null);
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
  assert.equal(flag?.level, "likely");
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

test("possible: an electric guitar filed as STRINGED_INSTRUMENTS has a better place, not a wrong one", () => {
  const flag = categoryMismatch(fender, {
    asin: "B0B6243KP5",
    title: "Fender American Vintage II 1973 Stratocaster Electric Guitar, Mocha",
    amazonType: "STRINGED_INSTRUMENTS",
    amazonCategory: "Solid Body",
    catalog: catalog("B0B6243KP5", "Electric Guitars", "Guitars"),
    brandSiteUrl: null,
  });
  assert.equal(flag?.level, "possible");
  assert.equal(flag?.possibleReason, "also-fits");
  assert.equal(flag?.wrong, "type");
  assert.equal(mismatchLevelLabel(flag!), "Possibly miscategorized");
  assert.match(mismatchLevelTip(flag!), /Worth a look before refiling\.$/);
});

test("possible: a type a related kind uses; likely: the catalog against a type no kind knows", () => {
  const area = {
    asin: "B0CYVZDVZL",
    title: "Ledlenser AF2R Work Light, 1000 Lumens",
    amazonType: "FLASHLIGHT",
    amazonCategory: "Job Site Lighting",
    catalog: catalog("B0CYVZDVZL", "Area Lights"),
    brandSiteUrl: null,
  };
  const related = categoryMismatch(ledlenser, area);
  assert.equal(related?.level, "possible");
  assert.equal(related?.possibleReason, "related");
  assert.match(related?.why ?? "", /the type for work lights, a close match/);
  const beauty = categoryMismatch(ledlenser, { ...area, amazonType: "BEAUTY" });
  assert.equal(beauty?.level, "likely");
  assert.equal(beauty?.likelyType, "ELECTRIC_LIGHT");
});

test("possible: the title alone against a type no kind knows", () => {
  const flag = categoryMismatch(ledlenser, {
    asin: "B0D2D2T18Z",
    title: "LEDLENSER Charging Station EXC7R",
    amazonType: "BEAUTY",
    amazonCategory: "Charging Stations",
    catalog: null,
    brandSiteUrl: null,
  });
  assert.equal(flag?.level, "possible");
  assert.equal(flag?.possibleReason, "unknown-type");
  assert.equal(flag?.likelyType, "BATTERY_CHARGER");
});

test("possible: a torch sold with its hard case, where Amazon's type and category agree", () => {
  const input = {
    asin: "B00GRWQ3L0",
    title: "LED Lenser LED9421 X21.2 Xtreme Torch Black Hard Case",
    amazonType: "FLASHLIGHT",
    amazonCategory: "Handheld Flashlights",
    catalog: null,
    brandSiteUrl: null,
  };
  const flag = categoryMismatch(ledlenser, input);
  assert.equal(flag?.wrong, "both");
  assert.equal(flag?.level, "possible");
  assert.equal(flag?.possibleReason, "title-names-both");
  assert.match(flag?.why ?? "", /The title also says "torch", and Amazon files it as FLASHLIGHT in Handheld Flashlights, both for flashlights and headlamps\.$/);
  // A pouch Amazon files as a pouch but lists with flashlights stays likely.
  const pouch = categoryMismatch(ledlenser, {
    ...input,
    title: "Ledlenser Premium LED Torch Accessories - Torch Storage Pouch Type A",
    amazonType: "UTILITY_HOLSTER_POUCH",
  });
  assert.equal(pouch?.level, "likely");
  assert.equal(pouch?.wrong, "category");
});

test("flagged listings, likely and possible, keep the type they are filed under", () => {
  const rows = [
    { asin: "B1", title: "Fender Telecaster Neck, Maple", category: "Solid Body", fender_url: null, fender_found: false },
    { asin: "B2", title: "Fender Thinline Electric Guitar - Blue", category: "Solid Body", fender_url: "https://x", fender_found: true },
    { asin: "B3", title: "Fender Stratocaster, Black", category: "Solid Body", fender_url: null, fender_found: null },
    { asin: "B4", title: "Squier Classic Vibe 60s Precision Bass", category: "Solid Body", fender_url: null, fender_found: null },
  ];
  const types = new Map([
    ["B1", "GUITARS"],
    ["B2", "INSTRUMENT_PARTS_AND_ACCESSORIES"],
    ["B3", "GUITARS"],
    ["B4", "STRINGED_INSTRUMENTS"],
  ]);
  const flags = categoryMismatches(fender, rows, types, new Map());
  assert.deepEqual(flags.map((f) => f.asin), ["B1", "B2", "B4"]);
  assert.deepEqual(flags.map((f) => f.level), ["likely", "likely", "possible"]);
  assert.equal(flags[1].brandSiteUrl, "https://x");
  // Brian Magazu, 30 Nov 2026: judged as filed, exactly as Amazon judges them.
  assert.deepEqual(flags.map((f) => f.currentType), ["GUITARS", "INSTRUMENT_PARTS_AND_ACCESSORIES", "STRINGED_INSTRUMENTS"]);
  assert.equal(mismatchCountLabel(flags, 4), "2 likely, 1 possible of 4 listings");
  assert.equal(mismatchCountLabel(flags, 1098), "2 likely, 1 possible of 1,098 listings");
  assert.doesNotMatch(mismatchLevelTip(flags[0]), /left out|judged as filed/i);
});

test("no exclusion remains: the required-field lines judge every listing by its filed type", () => {
  const code = ["components/v3/live/AmazonSpecsRequiredFields.tsx", "components/v3/live/useAmazonSpecsMismatch.ts", "lib/findability/category-mismatch.ts"]
    .map((file) => readFileSync(file, "utf8"))
    .join("\n");
  assert.doesNotMatch(code, /judgeFlaggedListings|notJudged|MismatchNotJudged/);
  assert.doesNotMatch(readFileSync("components/v3/live/AmazonSpecsMismatchFinding.tsx", "utf8"), /filed under the wrong type or category: /);
});

/** Synthetic catalog: a category of `n` lamps, `outliers` of them filed as another type. */
function peerSetup(n: number, outliers: string[], category = "Desk Lamps") {
  const rows = Array.from({ length: n }, (_, i) => ({
    asin: `P${i}`,
    title: `Lamp model ${i}`,
    category: "Lighting",
    fender_url: null,
    fender_found: null,
  }));
  const types = new Map(rows.map((row, i) => [row.asin, outliers[i] ?? "LAMP"]));
  const catalogRows = catalogCategoryMap(rows.map((row) => ({ ...catalog(row.asin, category), catalog_ref: null })));
  return { rows, types, catalogRows };
}

/** A rule file that knows nothing about lamps, so only the peer signal can flag them. */
const NO_KINDS: ProductKindRules = {
  client_key: "synthetic",
  status: "proposed",
  catalog_name: "product list",
  title_cut_words: [","],
  kinds: [{ id: "chairs", label: "chairs", amazon_types: ["CHAIR"], catalog_categories: ["Chairs"], title_terms: ["chair"], amazon_categories: [] }],
};

test("catalog peers: an outlier in a category of 5 or more is flagged possible, naming the peer evidence", () => {
  assert.equal(PEER_MIN_LISTINGS, 5);
  assert.equal(PEER_MIN_SHARE, 0.5);
  const { rows, types, catalogRows } = peerSetup(6, ["HOME_LIGHTING"]);
  assert.deepEqual(catalogPeerTypes(rows, types, catalogRows).get("Desk Lamps"), { peerType: "LAMP", peerCount: 5, categoryCount: 6 });
  const flags = mismatchesWithCatalogPeers(NO_KINDS, rows, types, catalogRows);
  assert.equal(flags.length, 1);
  const [flag] = flags;
  assert.equal(flag.asin, "P0");
  assert.equal(flag.level, "possible");
  assert.equal(flag.possibleReason, "peers");
  assert.equal(flag.wrong, "type");
  assert.equal(flag.currentType, "HOME_LIGHTING");
  assert.equal(flag.likelyType, "LAMP");
  assert.equal(flag.kind.label, "desk lamps");
  assert.equal(flag.source, "catalog");
  assert.match(flag.why, /5 of 6 listings in Desk Lamps are filed as LAMP\./);
  assert.match(mismatchLevelTip(flag), /Most listings in the same catalog category/);
});

test("catalog peers: no call under 5 listings, or without a clear majority", () => {
  const small = peerSetup(4, ["HOME_LIGHTING"]);
  assert.equal(catalogPeerTypes(small.rows, small.types, small.catalogRows).size, 0);
  assert.deepEqual(mismatchesWithCatalogPeers(NO_KINDS, small.rows, small.types, small.catalogRows), []);
  // 3 LAMP of 6 is half, not most.
  const split = peerSetup(6, ["HOME_LIGHTING", "HOME_LIGHTING", "HOME_LIGHTING"]);
  assert.equal(catalogPeerTypes(split.rows, split.types, split.catalogRows).size, 0);
  assert.deepEqual(mismatchesWithCatalogPeers(NO_KINDS, split.rows, split.types, split.catalogRows), []);
});

test("catalog peers: a rule-file flag keeps its level and gains the peer evidence", () => {
  // Five electric guitars filed as GUITARS and one filed as a part: the rule file already says Likely.
  const rows = Array.from({ length: 6 }, (_, i) => ({ asin: `G${i}`, title: `Model ${i}`, category: "Solid Body", fender_url: null, fender_found: null }));
  const types = new Map(rows.map((row, i) => [row.asin, i === 0 ? "INSTRUMENT_PARTS_AND_ACCESSORIES" : "GUITARS"]));
  const catalogRows = catalogCategoryMap(rows.map((row) => catalog(row.asin, "Electric Guitars", "Guitars")));
  const flags = mismatchesWithCatalogPeers(fender, rows, types, catalogRows);
  assert.equal(flags.length, 1);
  assert.equal(flags[0].level, "likely");
  assert.equal(flags[0].peers?.peerType, "GUITARS");
  assert.match(flags[0].why, /^The dealer catalog lists it under Electric Guitars .* 5 of 6 listings in Electric Guitars are filed as GUITARS\.$/);
});

test("catalog peers: the rule file stays the brand's word for a type its kind takes", () => {
  // Most basses filed as STRINGED_INSTRUMENTS would not make a GUITARS bass an outlier.
  const rows = Array.from({ length: 6 }, (_, i) => ({ asin: `S${i}`, title: `Bass ${i}`, category: "Solid Body", fender_url: null, fender_found: null }));
  const types = new Map(rows.map((row, i) => [row.asin, i === 0 ? "GUITARS" : "STRINGED_INSTRUMENTS"]));
  const catalogRows = catalogCategoryMap(rows.map((row) => catalog(row.asin, "Bass Guitars", "Basses")));
  const flags = mismatchesWithCatalogPeers(fender, rows, types, catalogRows);
  assert.equal(flags.some((f) => f.asin === "S0"), false);
  assert.deepEqual(new Set(flags.map((f) => f.level)), new Set(["possible"]));
  assert.ok(flags.every((f) => f.peers == null && f.possibleReason === "also-fits"));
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

// Worker 33.15 (Brian Magazu, 30 Nov 2026): the finding is named Potentially Miscategorized and
// joins the central plan as one listing-fix item.
const COUNTS = { likely: 13, possible: 18, listings: 1098, catalogRead: true, catalogName: "dealer catalog" };

test("the finding is named Potentially Miscategorized on screen and in the CSV", () => {
  assert.equal(MISMATCH_FINDING_NAME, "Potentially Miscategorized");
  const finding = readFileSync("components/v3/live/AmazonSpecsMismatchFinding.tsx", "utf8");
  assert.match(finding, /title=\{MISMATCH_FINDING_NAME\}/);
  assert.match(finding, /<span>\{MISMATCH_FINDING_NAME\}<\/span>/);
  for (const file of ["components/v3/live/AmazonSpecsMismatchFinding.tsx", "lib/export/category-mismatch-export.ts", "lib/findability/category-mismatch-copy.ts"]) {
    assert.doesNotMatch(readFileSync(file, "utf8"), /Filed under the wrong type or category/i, file);
  }
  assert.match(readFileSync("lib/export/category-mismatch-export.ts", "utf8"), /filter: "Potentially Miscategorized: /);
  // The level labels stay.
  assert.equal(mismatchLevelLabel({ level: "likely" }), "Likely miscategorized");
  assert.equal(mismatchLevelLabel({ level: "possible" }), "Possibly miscategorized");
});

test("the plan item counts Likely plus Possible, ungraded, small effort, no dollars", () => {
  const item = mismatchPlanItem(COUNTS)!;
  assert.equal(item.id, MISMATCH_ROW_ID);
  assert.equal(item.label, "Potentially Miscategorized listings");
  assert.equal(item.ratio, "31 of 1,098");
  assert.equal(item.tone, null);
  assert.equal(item.statusLabel, "Recommended");
  assert.equal(item.partial, null);
  assert.deepEqual(item.open, { spokeId: "specs", tab: "Amazon Specs" });
  assert.deepEqual(item.inputs, { affected: 31, base: 1098, unit: "listings", monthly: null, effort: "S", dependsOn: [], tier: "action" });
  assert.match(item.fact, /^13 of 1,098 Amazon listings are likely miscategorized, and the dollar estimate covers these 13 \(18 more are possible\)\./);
  assert.doesNotMatch(`${item.fact} ${item.action}`, /\$|'|—/);
  // Nothing flagged, no rule file, or a failed read: no item.
  assert.equal(mismatchPlanItem({ ...COUNTS, likely: 0, possible: 0 }), null);
  assert.equal(mismatchPlanItem(null), null);
  assert.equal(mismatchPlanItem(undefined), null);
  // Titles only while the catalog cannot be read: the asterisk, as on Amazon Specs.
  assert.equal(mismatchPlanItem({ ...COUNTS, catalogRead: false })!.partial?.reason, "coverage");
});

test("the plan item ranks on all monitored listings with the ungraded items", () => {
  const item = mismatchPlanItem(COUNTS)!;
  const [ranked] = rankPlan([item], { listings: 1198 });
  assert.equal(ranked.title, "Refile potentially miscategorized listings");
  assert.equal(ranked.inputs.severity, "moderate");
  assert.equal(ranked.count?.common, 1198);
  assert.match(ranked.reason, /Touches 31 of 1,198 monitored listings \(2\.6%\)\./);
  assert.match(ranked.reason, /Small effort, a listing or offer fix\./);
  assert.doesNotMatch(ranked.reason, /analyst estimate/);
  assert.ok(inPriorities(ranked) && onRoadmap(ranked));
  assert.equal(ranked.phase, "days_1_30");
});

test("the plan item's set-aside key and evidence landing", () => {
  assert.equal(queueItemKey(MISMATCH_ROW_ID), "signal-category-mismatch");
  landOnPlanItem("finding:buy_box");
  assert.equal(takePlanLanding(MISMATCH_ROW_ID), false);
  landOnPlanItem(MISMATCH_ROW_ID);
  assert.equal(takePlanLanding(MISMATCH_ROW_ID), true);
  assert.equal(takePlanLanding(MISMATCH_ROW_ID), false);
});

test("mismatchCounts splits the read's flags by level", () => {
  const read = {
    rules: fender,
    flags: [{ level: "likely" }, { level: "possible" }, { level: "possible" }],
    listings: 10,
    catalogRead: true,
  } as unknown as Parameters<typeof mismatchCounts>[0];
  assert.deepEqual(mismatchCounts(read), { likely: 1, possible: 2, listings: 10, catalogRead: true, catalogName: fender.catalog_name });
});

test("the plan reads the item from the canvas bundle", () => {
  assert.match(readFileSync("lib/fender-canvas/roadmap-plan-read.ts", "utf8"), /mismatchFromBundle\(bundle\)/);
  assert.match(readFileSync("lib/canvasData.ts", "utf8"), /categoryMismatch: mismatchRead/);
});
