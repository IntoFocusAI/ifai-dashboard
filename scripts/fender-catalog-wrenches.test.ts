// Fender catalog stage 2 wrench versions, run with a stand-in Toolbelt (no Keepa, no database):
// fender_catalog_harvester v21 (several categories on one cursor, Fender + Squier, exclusions skipped,
// combo amps are not bundles) and fender_omnichannel_audit_sync v19 (excluded listings never re-enter the map).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const HARVESTER = readFileSync(new URL("../docs/toolbelt-wrenches/fender_catalog_harvester.v21.js", import.meta.url), "utf8");
const SYNC = readFileSync(new URL("../docs/toolbelt-wrenches/fender_omnichannel_audit_sync.v19.js", import.meta.url), "utf8");
const SB = "114f7b2c-b33b-4eb4-b361-9b15112fc711";

type Call = { server: string; tool: string; args: Record<string, unknown> };
const wrap = (rows: unknown[]) => ({ result: `ok\n<untrusted-data-abc123>\n${JSON.stringify(rows)}\n</untrusted-data-abc123>\nend` });

function product(asin: string, title: string, tree: string[]) {
  return {
    asin, title, brand: "Fender", model: "M-" + asin, categoryTree: tree.map(name => ({ name })),
    stats: { current: [-1, 19999, -1, 1000, 24999] }, images: [], features: [],
  };
}

type Pages = Record<number, Record<number, string[]>>; // category -> page -> ASINs

async function runHarvester(inputs: Record<string, unknown>, opts: {
  cursor?: { cursor_offset: number; extra: Record<string, unknown> } | null;
  pages: Pages; titles?: Record<string, [string, string[]]>; excluded?: string[] | Error;
}) {
  const calls: Call[] = [];
  const callTool = async (server: string, tool: string, args: Record<string, unknown>) => {
    calls.push({ server, tool, args });
    if (tool === "get_token_status") return { tokensLeft: 5000 };
    if (tool === "product_finder") {
      const sel = args.selection as { categories_include: number[] };
      return { asins: opts.pages[sel.categories_include[0]]?.[args.page as number] ?? [] };
    }
    if (tool === "get_products") {
      return { products: (args.asins as string[]).map(a => {
        const [title, tree] = opts.titles?.[a] ?? [`Fender Stratocaster ${a}`, ["Musical Instruments", "Solid Body"]];
        return product(a, title, tree);
      }) };
    }
    if (tool === "write_text_file") return { result: "saved" };
    if (tool === "execute_sql") {
      const q = String(args.query);
      if (q.includes("FROM command.fmic_job_state")) return wrap(opts.cursor ? [opts.cursor] : []);
      if (q.includes("catalog_listing_exclusions")) {
        if (opts.excluded instanceof Error) return { result: "ERROR: relation does not exist" };
        return wrap((opts.excluded ?? []).map(asin => ({ asin })));
      }
      if (q.startsWith("SELECT count(*)::int n")) return wrap([{ n: 0 }]);
      return wrap([]);
    }
    throw new Error("unexpected tool " + tool);
  };
  const listTools = async () => [];
  const run = new Function("callTool", "listTools", HARVESTER + "\nreturn run;")(callTool, listTools);
  const out = await run(inputs);
  const sql = calls.filter(c => c.tool === "execute_sql" && c.server === SB).map(c => String(c.args.query));
  return { out, calls, sql };
}

test("harvester v21: an old cursor (no cat_index) carries on in Electric Guitars, then moves to Acoustic Guitars", async () => {
  const { out, calls, sql } = await runHarvester({ maxPages: 3 }, {
    cursor: { cursor_offset: 1, extra: { unit: "keepa_page", last_page: 0 } },
    pages: { 11971381: { 1: ["B0ELEC0001"] }, 11971251: { 0: ["B0ACOU0001"] } },
    titles: { B0ACOU0001: ["Fender CD-60S Acoustic Guitar", ["Musical Instruments", "Acoustic Guitars"]] },
  });
  const finder = calls.filter(c => c.tool === "product_finder").map(c => [(c.args.selection as { categories_include: number[] }).categories_include[0], c.args.page]);
  assert.deepEqual(finder.slice(0, 3), [[11971381, 1], [11971381, 2], [11971251, 0]]);
  for (const c of calls.filter(c => c.tool === "product_finder")) {
    assert.deepEqual((c.args.selection as { brand: string[] }).brand, ["Fender", "Squier"]);
  }
  assert.deepEqual(out.categoriesRead, [11971381, 11971251]);
  assert.equal(out.catIndex, 1);
  assert.equal(out.upserted, 2);
  // The cursor records the category it is in.
  assert.ok(sql.some(q => q.includes("job_state") && q.includes('"cat_index":1') && q.includes('"category_node":11971251')));
  assert.ok(sql.some(q => q.includes("INSERT INTO command.fmic_electric_catalog") && q.includes("'B0ACOU0001'") && q.includes("'Acoustic Guitars'")));
});

test("harvester v21: after the last category the cursor wraps to Electric Guitars", async () => {
  const { out, sql } = await runHarvester({ maxPages: 3 }, {
    cursor: { cursor_offset: 5, extra: { cat_index: 4 } },
    pages: { 486410011: {} },
  });
  assert.equal(out.wrapped, true);
  assert.equal(out.stopReason, "wrapped");
  assert.ok(sql.some(q => q.includes("job_state") && q.includes('"cat_index":0') && q.includes('"wrapped":true')));
});

test("harvester v21: excluded ASINs are never written; a combo amp is not a bundle", async () => {
  const { out, sql } = await runHarvester({ maxPages: 1 }, {
    cursor: { cursor_offset: 0, extra: { cat_index: 4 } },
    pages: { 486410011: { 0: ["B0GRETSCH1", "B0AMP00001", "B0PACK0001"] } },
    titles: {
      B0AMP00001: ["Fender Frontman 10G Guitar Combo Amp", ["Musical Instruments", "Guitar Amplifiers", "Combo Amplifiers"]],
      B0PACK0001: ["Fender Mustang LT25 Combo Amp Pack", ["Musical Instruments", "Guitar Amplifiers"]],
    },
    excluded: ["B0GRETSCH1"],
  });
  assert.equal(out.skippedExcluded, 1);
  assert.equal(out.upserted, 2);
  const insert = sql.find(q => q.includes("INSERT INTO command.fmic_electric_catalog")) ?? "";
  assert.ok(!insert.includes("B0GRETSCH1"));
  assert.ok(!sql.some(q => q.includes("record_catalog_content") && q.includes("B0GRETSCH1")));
  const ampRow = insert.split("\n").find(l => l.includes("'B0AMP00001'")) ?? "";
  const packRow = insert.split("\n").find(l => l.includes("'B0PACK0001'")) ?? "";
  assert.match(ampRow, /, false, NULL, /);
  assert.match(packRow, /, true, NULL, /);
});

test("harvester v21: electric guitar titles with combo stay bundles as in v20", async () => {
  const { sql } = await runHarvester({ maxPages: 1 }, {
    cursor: { cursor_offset: 0, extra: {} },
    pages: { 11971381: { 0: ["B0COMBO001"] } },
    titles: { B0COMBO001: ["Fender Player Stratocaster Combo with Frontman Amp", ["Musical Instruments", "Solid Body"]] },
  });
  const insert = sql.find(q => q.includes("INSERT INTO command.fmic_electric_catalog")) ?? "";
  assert.match(insert, /, true, NULL, /);
});

test("harvester v21: a manual back-fill reads maxPages pages of one category and never moves the cursor", async () => {
  const { out, calls, sql } = await runHarvester({ categoryNode: 11971311, page: 0, maxPages: 5 }, {
    pages: { 11971311: { 0: ["B0BASS0001"], 1: ["B0BASS0002"] } },
  });
  assert.equal(out.pagesHarvested, 2);
  assert.equal(out.stopReason, "category_end");
  assert.equal(calls.filter(c => c.tool === "product_finder").length, 3);
  assert.ok(!sql.some(q => q.includes("INSERT INTO command.fmic_job_state")));
});

test("harvester v21: an unreadable exclusions table does not fail the run", async () => {
  const { out } = await runHarvester({ maxPages: 1 }, {
    cursor: { cursor_offset: 0, extra: {} },
    pages: { 11971381: { 0: ["B0ELEC0001"] } },
    excluded: new Error("missing"),
  });
  assert.equal(out.success, true);
  assert.match(String(out.exclusionsError), /Supabase/);
  assert.equal(out.upserted, 1);
});

// ---- omnichannel sync v19 ----
async function runSync(excluded: string[] | Error) {
  const calls: Call[] = [];
  const callTool = async (server: string, tool: string, args: Record<string, unknown>) => {
    calls.push({ server, tool, args });
    if (tool === "execute_sql") {
      const q = String(args.query);
      if (q.includes("catalog_listing_exclusions")) {
        if (excluded instanceof Error) return { result: "ERROR: relation \"command.catalog_listing_exclusions\" does not exist" };
        return wrap(excluded.map(asin => ({ asin })));
      }
      if (q.includes("SELECT (SELECT metadata FROM command.fmic_audit_runs")) return wrap([{ meta: {}, kpis: 6, divisions: 1, map_rows: 0, no_active_offer: 0 }]);
      if (q.includes("count(*)::int n")) return wrap([{ n: 0 }]);
      return wrap([{}]);
    }
    throw new Error("unexpected tool " + tool);
  };
  const listTools = async () => [];
  const run = new Function("callTool", "listTools", SYNC + "\nreturn run;")(callTool, listTools);
  return { out: await run({ skip_keepa: true }), calls };
}

test("sync v19: the map insert leaves out excluded ASINs, on prod and on every copy", async () => {
  const { out, calls } = await runSync(["B0CVS9VNP9", "B000T4HHCG"]);
  assert.equal(out.excluded_asins, 2);
  const recompute = calls.filter(c => c.tool === "execute_sql" && String(c.args.query).includes("INSERT INTO command.fmic_retail_buybox_map"));
  assert.equal(recompute.length, 4); // prod and three copies
  for (const c of recompute) {
    assert.match(String(c.args.query), /WHERE current_price IS NOT NULL AND asin NOT IN \('B0CVS9VNP9', 'B000T4HHCG'\)/);
    assert.ok(!String(c.args.query).includes("catalog_listing_exclusions"), "copies do not have the table");
  }
});

test("sync v19: with no exclusions the statement is as in v18", async () => {
  const { calls } = await runSync([]);
  const q = String(calls.find(c => String(c.args.query).includes("INSERT INTO command.fmic_retail_buybox_map"))?.args.query);
  assert.match(q, /WHERE current_price IS NOT NULL\nON CONFLICT \(asin\)/);
});

test("sync v19: an unreadable exclusions list stops the run before any write", async () => {
  await assert.rejects(() => runSync(new Error("missing")), /Supabase error/);
});
