// Fender catalog stage 2: the seed in the additive migration equals what scripts/catalog-category-seed.mjs
// builds from the stage 1 CSV plus the corrections, the corrections are applied, and the fixed title rules
// give the corrected labels (Vintera is Fender, Esquire an electric guitar, accessories other, Bass VI a bass,
// unknown brands go to review). The database side is supabase/tests/fender_catalog_stage2.test.sql.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  CORRECTIONS_PATH, CSV_PATH, corrections, inferFromTitle, isKitOrPack, parseCsv, seedRows, seedSql,
} from "./catalog-category-seed.mjs";

const CSV = readFileSync(CSV_PATH, "utf8");
const FIXES = readFileSync(CORRECTIONS_PATH, "utf8");
const MIGRATION = readFileSync(
  new URL("../supabase/migrations/20261210220813_fender_catalog_stage2_tables.sql", import.meta.url), "utf8");
const CHANGES = readFileSync(
  new URL("../supabase/migrations/20261210222224_fender_catalog_stage2_changes.sql", import.meta.url), "utf8");

test("the migration's seed rows equal the CSV with the corrections applied", () => {
  const begin = MIGRATION.indexOf("-- seed:begin\n");
  const end = MIGRATION.indexOf("-- seed:end");
  assert.ok(begin > 0 && end > begin, "seed markers present");
  const inFile = MIGRATION.slice(begin + "-- seed:begin\n".length, end).trimEnd();
  assert.equal(inFile, seedSql(CSV, FIXES));
});

test("seed counts: 1,223 listings, 9 review, 303 kits or packs, 23 Gretsch or Jackson, 20 corrected", () => {
  const rows = seedRows(CSV, FIXES);
  assert.equal(rows.length, 1223);
  assert.equal(rows.filter(r => r.confidence === "review").length, 9);
  assert.equal(rows.filter(r => r.kitOrPack).length, 303);
  assert.equal(rows.filter(r => r.brand === "Gretsch" || r.brand === "Jackson").length, 23);
  assert.equal(rows.filter(r => r.corrected).length, 20);
});

test("the drop migration lists exactly the Gretsch and Jackson listings, and not Charvel", () => {
  const rows = seedRows(CSV, FIXES);
  const want = rows.filter(r => r.brand === "Gretsch" || r.brand === "Jackson").map(r => r.asin).sort();
  const block = CHANGES.slice(CHANGES.indexOf("insert into stage2_drop"), CHANGES.indexOf("insert into command.catalog_listing_removals"));
  const listed = [...block.matchAll(/'([A-Z0-9]{10})'/g)].map(m => m[1]).sort();
  assert.deepEqual(listed, want);
  assert.ok(!listed.includes("B0B1PHLB8C"), "Charvel stays until Brian Magazu confirms");
});

test("corrections replace the label and say who decided", () => {
  const byAsin = new Map(seedRows(CSV, FIXES).map(r => [r.asin, r]));
  assert.equal(byAsin.get("B0CJ3F51NB")?.brand, "Fender");
  assert.deepEqual([byAsin.get("B0DY2BCVF8")?.type, byAsin.get("B0DY2BCVF8")?.subtype], ["guitars", "electric"]);
  assert.equal(byAsin.get("B003AYLVVU")?.type, "other");
  assert.equal(byAsin.get("B07N28P3W9")?.type, "basses");
  assert.equal(byAsin.get("B0DBSSHFLY")?.brand, "Jackson");
  assert.match(byAsin.get("B0DBSSHFLY")?.note ?? "", /corrected: .*Brian Magazu PM review/);
  // Unchanged rows keep the CSV's own note.
  assert.equal(byAsin.get("B0002KZV66")?.note, "catalog: Fender / Guitars > Electric Guitars");
});

test("a correction for an ASIN not in the proposal, or a bad label, is refused", () => {
  assert.throws(() => seedRows(CSV, "asin,brand,type,subtype,confidence,decided_by,reason\nB0ZZZZZZZZ,Fender,guitars,electric,matched,x,y\n"), /not in the proposal/);
  assert.throws(() => corrections("asin,brand,type,subtype,confidence,decided_by,reason\nB0CJ3F51NB,Fender,drums,,matched,x,y\n"), /bad label/);
});

test("fixed title rules give the PM's corrected labels", () => {
  const rows = new Map(parseCsv(CSV).map(r => [r.asin, r]));
  for (const c of parseCsv(FIXES)) {
    if (c.asin === "B005N26O2I") continue; // no brand in the title; settled by its model number
    const got = inferFromTitle(rows.get(c.asin)?.title);
    assert.deepEqual([got.brand, got.type, got.subtype ?? ""], [c.brand, c.type, c.subtype], `${c.asin}: ${rows.get(c.asin)?.title}`);
  }
});

test("title rules: unknown brand is review, never Fender", () => {
  assert.deepEqual(inferFromTitle("Standard 144620532 Electric Guitar (Brown Sunburst)"),
    { brand: null, type: "guitars", subtype: "electric", confidence: "review" });
});

test("title rules: amps, acoustics, basses and accessories", () => {
  assert.equal(inferFromTitle("Fender Frontman 10G Guitar Combo Amp").type, "amps");
  assert.equal(inferFromTitle("Fender Rumble 40 Bass Combo Amplifier").type, "amps");
  assert.deepEqual(inferFromTitle("Fender CD-60S Dreadnought Acoustic Guitar, Natural").subtype, "acoustic");
  assert.equal(inferFromTitle("Fender Player Precision Bass, Maple Fingerboard").type, "basses");
  assert.equal(inferFromTitle("Fender 150R Pure Nickel Wound Electric Guitar Strings").type, "other");
  // A pack with an amp is the guitar, not the amp.
  assert.deepEqual(
    [inferFromTitle("Squier Affinity Stratocaster HSS Pack with Gig Bag, Frontman 15G Amp").type],
    ["guitars"]);
  // Guitar titles that list strap, cable and picks stay guitars.
  assert.equal(inferFromTitle("Fender Squier Sonic Stratocaster Electric Guitar, Includes Strap, Cable, Picks").type, "guitars");
});

test("kit or pack flag reads whole words only", () => {
  assert.equal(isKitOrPack("Squier Strat Pack, Sunburst"), true);
  assert.equal(isKitOrPack("Fender Jackpack Case"), false);
});
