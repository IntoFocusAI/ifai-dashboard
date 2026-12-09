import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadCanvas } from "../lib/canvasData.ts";
import type { MismatchCounts } from "../lib/findability/listing-catalog-category.ts";
import { mismatchCountsHref, parseMismatchCounts, readMismatchCounts } from "../lib/findability/mismatch-counts-read.ts";

/* Worker 34.1: the Priorities list waited 45 to 60 s on Fender. The canvas bundle paged the whole
   spec readiness view, product types and catalog categories on every load for the D-12 counts, and
   the plan's earlier runs were read with answer text, page after page. */

const COUNTS: MismatchCounts = { likely: 12, possible: 18, listings: 1081, catalogRead: true, catalogName: "dealer catalog" };

/** Records every view the bundle asks for; every read answers with no rows. */
function recordingClient(seen: string[]): SupabaseClient {
  const builder = (table: string) => {
    seen.push(table);
    const query = {
      select: () => query,
      order: () => query,
      eq: () => query,
      range: () => query,
      single: () => query,
      then: (resolve: (value: unknown) => unknown) =>
        Promise.resolve({ data: table === "canvas_metrics" ? {} : [], error: null, count: 0 }).then(resolve),
    };
    return query;
  };
  return { from: builder, rpc: () => Promise.resolve({ data: null, error: null }) } as unknown as SupabaseClient;
}

const MISMATCH_VIEWS = ["canvas_amazon_product_types", "canvas_listing_catalog_category"];

test("a bundle given the counts does not page the spec view, product types or catalog for them", async () => {
  const seen: string[] = [];
  const bundle = await loadCanvas(recordingClient(seen), 1000, { categoryMismatch: Promise.resolve(COUNTS) });
  assert.deepEqual(bundle.categoryMismatch, COUNTS);
  for (const view of MISMATCH_VIEWS) assert.ok(!seen.includes(view), `${view} read`);
});

test("a bundle with no counts given reads them itself, as the server download does", async () => {
  const seen: string[] = [];
  await loadCanvas(recordingClient(seen), 1000);
  for (const view of MISMATCH_VIEWS) assert.ok(seen.includes(view), `${view} not read`);
});

test("a failed counts read leaves the item out and the rest of the bundle standing", async () => {
  const bundle = await loadCanvas(recordingClient([]), 1000, { categoryMismatch: Promise.reject(new Error("down")) });
  assert.equal(bundle.categoryMismatch, null);
  assert.ok(bundle.m);
});

test("the counts route answer parses only in the counts' shape", () => {
  assert.deepEqual(parseMismatchCounts({ counts: COUNTS }), COUNTS);
  assert.equal(parseMismatchCounts({ counts: { ...COUNTS, likely: -1 } }), null);
  assert.equal(parseMismatchCounts({ counts: { ...COUNTS, catalogRead: "yes" } }), null);
  assert.equal(parseMismatchCounts({ error: "The counts could not be read." }), null);
  assert.equal(parseMismatchCounts(null), null);
});

test("the browser asks the route for its own brand, and reads the counts itself when the route fails", async () => {
  const asked: string[] = [];
  const ok = (body: unknown, status = 200) => async (input: string) => {
    asked.push(input);
    return new Response(JSON.stringify(body), { status });
  };
  const fallback = async () => ({ ...COUNTS, likely: 1 });

  assert.deepEqual(await readMismatchCounts(fallback, "ledlenser", ok({ counts: COUNTS })), COUNTS);
  assert.equal(asked.at(-1), mismatchCountsHref("ledlenser"));
  assert.equal(mismatchCountsHref("ledlenser"), "/dashboard/category-mismatch-counts?client=ledlenser");

  assert.equal((await readMismatchCounts(fallback, "fender", ok({ error: "x" }, 503)))?.likely, 1);
  assert.equal((await readMismatchCounts(fallback, "fender", ok({ counts: { likely: "12" } })))?.likely, 1);
  const unreachable = async () => {
    throw new TypeError("Failed to fetch");
  };
  assert.equal((await readMismatchCounts(fallback, "fender", unreachable))?.likely, 1);
});

test("the server cache key names the brand, the signed-in user and a staff data override, never the token", () => {
  // The server file imports next/cache, which the unit runner cannot load; read its source.
  const server = readFileSync("lib/findability/mismatch-counts-server.ts", "utf8");
  assert.match(server, /const key = \["category-mismatch-counts", "v1", clientKey, userId\];/);
  assert.match(server, /return dataOverride \? \[\.\.\.key, `data:\$\{dataOverride\}`\] : key;/);
  assert.match(server, /mismatchCountsCacheKey\(clientKey, userId, dataOverride\)/);
  assert.doesNotMatch(server, /mismatchCountsCacheKey\([^)]*token/);
  assert.match(server, /if \(!counts\) throw new CountsUnavailable\(\)/);
  const route = readFileSync("app/(canvas)/dashboard/category-mismatch-counts/route.ts", "utf8");
  assert.match(route, /chooseClient\(access/);
  assert.match(route, /session\.userId/);
});

test("the page reads the counts once from the route, and the plan's earlier runs without answer text", () => {
  const hook = readFileSync("components/v3/use-fender-canvas-data.ts", "utf8");
  assert.match(hook, /loadCanvas\(undefined, undefined, \{ categoryMismatch: pageMismatchCounts\(\) \}\)/);
  assert.match(hook, /readMismatchCounts\(/);
  const runs = readFileSync("components/v3/live/useFocusWindows.ts", "utf8");
  assert.match(runs, /loadHistorySnapshot\(getCanvasSupabase\(\) as never, runId, \{ withAnswers: false \}\)/);
});
