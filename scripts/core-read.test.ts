// npm test -- or: node --experimental-strip-types --import ./scripts/unit-test-env.mjs --import ./scripts/register-alias.mjs --import ./scripts/register-ts-extensions.mjs --test scripts/core-read.test.ts
// Core migration Phase 6: the app can read its canvas views from core_read, behind a per-client
// switch (data_source) and a staff-only override. The most important rule: every core_read read
// is filtered to the brand on screen, because staff can see every client's rows there.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { getClientSettings, validateClientSettings } from "@/lib/client";
import { runWithClient, runWithDataSource } from "@/lib/client/server-client";
import {
  CORE_READ_RELATIONS,
  CORE_READ_SCHEMA,
  coreReadFetch,
  coreReadUrl,
  isCoreReadRequest,
  restRelation,
} from "@/lib/client/core-read";
import {
  activeDataSource,
  clientDataSource,
  dataSourceLabel,
  effectiveDataSource,
  parseDataSource,
  staffDataSourceOverride,
} from "@/lib/client/data-source";

const REST = "https://example.supabase.co/rest/v1";

/* Read from production on 9 Dec 2026 (information_schema.views, schema core_read, no "_" helpers). */
const CORE_READ_VIEWS_9_DEC = [
  "canvas_ai_api_calls", "canvas_ai_api_citations", "canvas_ai_api_probes", "canvas_ai_api_runs",
  "canvas_ai_category", "canvas_ai_citations", "canvas_ai_current_run", "canvas_ai_engine",
  "canvas_ai_error_calls", "canvas_ai_history_calls", "canvas_ai_history_citations_by_run",
  "canvas_ai_history_probes", "canvas_ai_history_runs", "canvas_ai_probe_coverage", "canvas_ai_probes",
  "canvas_ai_run_history", "canvas_ai_simulations", "canvas_amazon_product_types", "canvas_competitor_sov",
  "canvas_divisions", "canvas_findability_unchecked_context", "canvas_freshness", "canvas_issue_set_asides",
  "canvas_listing_catalog_category", "canvas_listing_content", "canvas_listing_offer_state_v2",
  "canvas_listing_sales_loss_v2", "canvas_metrics", "canvas_price_match_checks", "canvas_price_matches",
  "canvas_retail_listings", "canvas_retail_price_history", "canvas_retail_prices", "canvas_retailers",
  "canvas_site_types", "canvas_spec_findability", "canvas_spec_findability_reasons",
  "canvas_spec_missing_fields", "canvas_spec_readiness", "canvas_withheld_offer_sellers",
];

test("the core_read relation list is the 40 views in production, with no helpers and no set-aside reasons", () => {
  assert.equal(CORE_READ_RELATIONS.size, 40);
  assert.deepEqual([...CORE_READ_RELATIONS].sort(), [...CORE_READ_VIEWS_9_DEC].sort());
  for (const name of CORE_READ_RELATIONS) assert.ok(!name.startsWith("_"), name);
  assert.ok(!CORE_READ_RELATIONS.has("canvas_set_aside_reasons"));
});

test("only GET and HEAD reads of a core_read view are rerouted; rpc, other tables and writes are not", () => {
  assert.equal(restRelation(`${REST}/canvas_metrics?select=*`), "canvas_metrics");
  assert.equal(restRelation(`${REST}/rpc/client_questions_list`), null);
  assert.ok(isCoreReadRequest(`${REST}/canvas_metrics?select=*`, "GET"));
  assert.ok(isCoreReadRequest(`${REST}/canvas_retail_listings?select=asin`, "HEAD"));
  assert.ok(!isCoreReadRequest(`${REST}/rpc/client_questions_list`, "POST"));
  assert.ok(!isCoreReadRequest(`${REST}/rpc/canvas_metrics`, "GET"));
  assert.ok(!isCoreReadRequest(`${REST}/ai_prompts?select=*`, "GET"));
  assert.ok(!isCoreReadRequest(`${REST}/canvas_set_aside_reasons?select=*`, "GET"));
  assert.ok(!isCoreReadRequest(`${REST}/canvas_metrics`, "POST"));
  assert.ok(!isCoreReadRequest(`${REST}/canvas_metrics?id=eq.1`, "PATCH"));
});

test("every core_read URL carries exactly one client_key filter, this brand's, after any other filters", () => {
  const plain = new URL(coreReadUrl(`${REST}/canvas_metrics?select=*`, "fender"));
  assert.deepEqual(plain.searchParams.getAll("client_key"), ["eq.fender"]);

  const filtered = new URL(
    coreReadUrl(`${REST}/canvas_retail_listings?select=asin,fender_url&asin=in.(A1,A2)&order=asin.asc&limit=50&offset=100`, "ledlenser"),
  );
  assert.deepEqual(filtered.searchParams.getAll("client_key"), ["eq.ledlenser"]);
  assert.equal(filtered.searchParams.get("select"), "asin,brand_site_url", "dashboard names become core_read's neutral names");
  assert.equal(filtered.searchParams.get("asin"), "in.(A1,A2)");
  assert.equal(filtered.searchParams.get("order"), "asin.asc");
  assert.equal(filtered.searchParams.get("limit"), "50");
  assert.equal(filtered.searchParams.get("offset"), "100");

  // A caller's own client_key filter (another brand, or a legacy set-aside key) is replaced, never kept.
  const spoofed = new URL(coreReadUrl(`${REST}/canvas_issue_set_asides?client_key=eq.ledlenser&client_key=neq.x`, "fender"));
  assert.deepEqual(spoofed.searchParams.getAll("client_key"), ["eq.fender"]);
});

type Seen = { url: string; method: string; profile: string | null };

function recorder(rows: unknown) {
  const seen: Seen[] = [];
  const fake: typeof fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const headers = new Headers(init?.headers);
    seen.push({ url, method: init?.method ?? "GET", profile: headers.get("Accept-Profile") ?? headers.get("Content-Profile") });
    return new Response(JSON.stringify(rows), { status: 200, headers: { "content-type": "application/json" } });
  };
  return { seen, fake };
}

test("coreReadFetch sends core_read reads to core_read and renames neutral names back; other requests go to legacy", async () => {
  const { seen, fake } = recorder([{ client_key: "fender", brand_win_pct: 12, outcome: "brand_win" }]);
  const legacyCalls: string[] = [];
  const legacy: typeof fetch = async (input) => {
    legacyCalls.push(String(input));
    return new Response("[]", { status: 200, headers: { "content-type": "application/json" } });
  };
  const f = coreReadFetch("fender", legacy, fake);

  const res = await f(`${REST}/canvas_metrics?select=fender_win_pct,outcome&outcome=eq.fender_win`, {
    method: "GET",
    headers: { "Accept-Profile": "public", apikey: "k" },
  });
  assert.deepEqual(await res.json(), [{ client_key: "fender", fender_win_pct: 12, outcome: "fender_win" }]);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].profile, CORE_READ_SCHEMA);
  const sent = new URL(seen[0].url);
  assert.equal(sent.searchParams.get("select"), "brand_win_pct,outcome");
  assert.equal(sent.searchParams.get("outcome"), "eq.brand_win");
  assert.deepEqual(sent.searchParams.getAll("client_key"), ["eq.fender"]);

  await f(`${REST}/rpc/client_questions_list`, { method: "POST", body: "{}" });
  await f(`${REST}/ai_prompts?select=*`, { method: "GET" });
  await f(`${REST}/canvas_metrics?id=eq.1`, { method: "PATCH", body: "{}" });
  assert.equal(seen.length, 1, "nothing else reached core_read");
  assert.equal(legacyCalls.length, 3);
});

test("settings: data_source is optional, defaults to legacy, and both clients ship on legacy", () => {
  const fender = JSON.parse(readFileSync("data/clients/fender.json", "utf8")) as Record<string, unknown>;
  assert.equal(fender.data_source, "legacy");
  assert.equal(getClientSettings("fender").data_source, "legacy");
  assert.equal(getClientSettings("ledlenser").data_source, "legacy");

  const without = { ...fender };
  delete without.data_source;
  assert.equal(clientDataSource(validateClientSettings(without, "test.json")), "legacy");
  assert.equal(clientDataSource(validateClientSettings({ ...fender, data_source: "core" }, "test.json")), "core");
  assert.throws(() => validateClientSettings({ ...fender, data_source: "shared" }, "test.json"), /data_source must be one of legacy, core/);
});

test("only staff can override the data source; everyone else reads the client's setting", () => {
  const settings = getClientSettings("fender");
  assert.equal(parseDataSource("core"), "core");
  assert.equal(parseDataSource("Core"), null);
  assert.equal(staffDataSourceOverride(true, "core"), "core");
  assert.equal(staffDataSourceOverride(true, "junk"), null);
  assert.equal(staffDataSourceOverride(false, "core"), null, "a client user's cookie is ignored");
  assert.equal(effectiveDataSource(settings, staffDataSourceOverride(false, "core")), "legacy");
  assert.equal(effectiveDataSource(settings, staffDataSourceOverride(true, "core")), "core");
  assert.equal(effectiveDataSource({ ...settings, data_source: "core" }, staffDataSourceOverride(true, "legacy")), "legacy");
  assert.equal(effectiveDataSource({ ...settings, data_source: "core" }, null), "core");
  assert.equal(dataSourceLabel("legacy"), "Data: current");
  assert.equal(dataSourceLabel("core"), "Data: core (preview)");
});

test("server reads follow the request's override and default to the client's setting", async () => {
  assert.equal(activeDataSource(), "legacy");
  assert.equal(await runWithDataSource("core", async () => activeDataSource()), "core");
  assert.equal(await runWithDataSource(null, async () => runWithClient("ledlenser", async () => activeDataSource())), "legacy");
  assert.equal(activeDataSource(), "legacy");
});

test("getCanvasSupabase on core: canvas views go to core_read for the brand on screen, functions stay put", async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test-key";
  const realFetch = globalThis.fetch;
  const { seen, fake } = recorder([{ client_key: "ledlenser", brand_site_url: "https://x" }]);
  globalThis.fetch = fake;
  try {
    const { getCanvasSupabase } = await import("@/lib/supabase/canvas-client");
    for (const key of ["fender", "ledlenser"]) {
      await runWithDataSource("core", () =>
        runWithClient(key, async () => {
          const db = getCanvasSupabase();
          await db.from("canvas_retail_listings").select("asin,fender_url").eq("client_key", "someone-else").order("asin");
          await db.rpc("client_questions_list", { p_client_key: key });
        }),
      );
    }
    await runWithClient("ledlenser", async () => {
      await getCanvasSupabase().from("canvas_retail_listings").select("asin");
    });
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  }
  const [fenderView, fenderRpc, ledView, ledRpc, ledLegacy] = seen;
  assert.equal(seen.length, 5);
  assert.equal(fenderView.profile, CORE_READ_SCHEMA);
  assert.deepEqual(new URL(fenderView.url).searchParams.getAll("client_key"), ["eq.fender"]);
  assert.equal(new URL(fenderView.url).searchParams.get("select"), "asin,brand_site_url");
  assert.equal(ledView.profile, CORE_READ_SCHEMA);
  assert.deepEqual(new URL(ledView.url).searchParams.getAll("client_key"), ["eq.ledlenser"]);
  assert.notEqual(fenderRpc.profile, CORE_READ_SCHEMA);
  assert.match(fenderRpc.url, /\/rpc\/client_questions_list$/);
  assert.equal(ledRpc.profile, "ledlenser");
  assert.equal(ledLegacy.profile, "ledlenser", "without the override Ledlenser still reads its own schema");
  assert.equal(new URL(ledLegacy.url).searchParams.get("client_key"), null);
});
