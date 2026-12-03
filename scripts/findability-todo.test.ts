// D-02: to-do lists from the Findability recheck and the reason a listing did not match a page.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { FindabilityRow } from "@/lib/findability/outcomes";
import { mismatchReason, parseTriedPages } from "@/lib/findability/mismatch-reason";
import { countTodos, findabilityTodo, rowsForTodo, TODO_DEFINITION, TODO_LABEL } from "@/lib/findability/todo-lists";
import { loadFindabilityRead, MISMATCH_REASON_COLUMNS, type FindabilityClient } from "@/lib/findability/queries";
import { findabilityTableValue } from "@/lib/findability/table-columns";

function row(partial: Partial<FindabilityRow> & Pick<FindabilityRow, "asin" | "latest_state">): FindabilityRow {
  return {
    title: "Listing",
    category: null,
    product_kind: null,
    latest_canonical_url: null,
    latest_variant_sku: null,
    confidence: null,
    explanation: null,
    source_method: null,
    http_status: null,
    latest_attempt_at: "2026-11-30T00:00:00Z",
    jsonld_status: null,
    counts_as_confirmed: false,
    counts_as_finished_search: true,
    counts_as_ambiguous: partial.latest_state === "ambiguous_candidate",
    counts_as_unchecked: false,
    counts_as_completed_not_found: partial.latest_state === "completed_not_found",
    counts_as_blocked: false,
    counts_as_timeout: false,
    counts_as_parse_failure: false,
    counts_as_unsupported: false,
    ...partial,
  };
}

test("each unmatched listing lands on exactly one of four to-do lists, discontinued first, then bundle", () => {
  const rows = [
    row({ asin: "NOPAGE", latest_state: "completed_not_found", dealer_bundle: false }),
    row({ asin: "GONE", latest_state: "completed_not_found", last_success_url: "https://brand.example/products/old", prior_success_latest_completed_not_found: true, dealer_bundle: true }),
    row({ asin: "BUNDLE", latest_state: "completed_not_found", dealer_bundle: true }),
    row({ asin: "BUNDLEAMB", latest_state: "ambiguous_candidate", dealer_bundle: true }),
    row({ asin: "AMB", latest_state: "ambiguous_candidate", dealer_bundle: false }),
    row({ asin: "EXACT", latest_state: "exact_official_product", counts_as_confirmed: true, dealer_bundle: true }),
    row({ asin: "UNCHECKED", latest_state: "not_checked", counts_as_unchecked: true }),
  ];
  assert.equal(findabilityTodo(rows[0]!), "no_page");
  assert.equal(findabilityTodo(rows[1]!), "discontinued");
  assert.equal(findabilityTodo(rows[2]!), "bundle_no_page");
  assert.equal(findabilityTodo(rows[3]!), "bundle_no_page");
  assert.equal(findabilityTodo(rows[4]!), "page_lacks_sku");
  assert.equal(findabilityTodo(rows[5]!), null);
  assert.equal(findabilityTodo(rows[6]!), null);
  assert.deepEqual(countTodos(rows), { no_page: 1, page_lacks_sku: 1, discontinued: 1, bundle_no_page: 2 });
  assert.equal(TODO_LABEL.bundle_no_page, "Bundles with no brand-site page");
  assert.equal(TODO_LABEL.page_lacks_sku, "Page exists but doesn't list this SKU");
  assert.deepEqual(rowsForTodo(rows, "bundle_no_page").map((item) => item.asin), ["BUNDLE", "BUNDLEAMB"]);
});

test("to-do definitions say the next step and carry no negative qualifier", () => {
  for (const make of Object.values(TODO_DEFINITION)) {
    const text = make();
    assert.match(text, /Next step:/);
    assert.doesNotMatch(text, /does not prove|not proof|not a random/i);
  }
});

test("a Fender trail becomes a plain reason, with each page tried in the tooltip", () => {
  assert.deepEqual(parseTriedPages("a-page:no_variant_match | b-page:not_a_product_page"), [
    { page: "a-page", result: "no_variant_match" },
    { page: "b-page", result: "not_a_product_page" },
  ]);
  assert.deepEqual(parseTriedPages("search_no_results"), []);

  const near = mismatchReason(
    row({
      asin: "B1",
      latest_state: "ambiguous_candidate",
      tried_pages: "american-professional-telecaster:no_variant_match | squier-american-professional-telecaster:not_a_product_page",
      closest_page_url: "https://www.fender.com/products/american-professional-telecaster",
    }),
  );
  assert.ok(near);
  assert.match(near.text, /closest .* page \(american-professional-telecaster\) does not list this SKU or barcode/);
  assert.match(near.detail, /squier-american-professional-telecaster: no product page at this address/);
  assert.match(near.detail, /Closest page: https:\/\/www\.fender\.com\/products\/american-professional-telecaster/);

  const none = mismatchReason(
    row({ asin: "B2", latest_state: "completed_not_found", tried_pages: "x:not_a_product_page | y:not_a_product_page" }),
  );
  assert.match(none!.text, /None of the 2 addresses tried on .* is a product page\./);

  const empty = mismatchReason(
    row({ asin: "B3", latest_state: "completed_not_found", tried_pages: null, explanation: "Stored explanation." }),
  );
  assert.equal(empty!.text, "Stored explanation.");
});

test("a Ledlenser code becomes a plain reason", () => {
  const r = mismatchReason(row({ asin: "L1", latest_state: "completed_not_found", tried_pages: "search_results_lack_this_sku" }));
  assert.match(r!.text, /returned products, but none of them lists this SKU or UPC/);
  const same = mismatchReason(row({ asin: "L2", latest_state: "ambiguous_candidate", tried_pages: "same_model_name_different_sku" }));
  assert.match(same!.text, /same model name/);
});

test("without the reasons view the stored explanation stays, minus the negative qualifier", () => {
  const r = mismatchReason(
    row({
      asin: "L3",
      latest_state: "completed_not_found",
      explanation: "Search finished without an official page carrying this listing's SKU or UPC. This does not prove the page is absent from ledlenserusa.com.",
    }),
  );
  assert.equal(r!.text, "Search finished without an official page carrying this listing's SKU or UPC.");
  assert.equal(mismatchReason(row({ asin: "OK", latest_state: "exact_official_product", counts_as_confirmed: true })), null);
});

test("the Explanation column sorts and searches on the reason and the pages tried", () => {
  const value = findabilityTableValue(
    row({ asin: "B4", latest_state: "completed_not_found", tried_pages: "debut-stratocaster:not_a_product_page" }),
    "explanation",
  );
  assert.match(String(value), /debut-stratocaster/);
});

function fakeClient(views: Record<string, unknown[] | Error>): FindabilityClient & { asked: string[] } {
  const asked: string[] = [];
  return {
    asked,
    from(view: string) {
      return {
        select(columns: string) {
          asked.push(`${view}:${columns}`);
          return {
            order() {
              const result = views[view];
              const answer =
                result instanceof Error || result === undefined
                  ? { data: null, error: { message: result instanceof Error ? result.message : "missing" } }
                  : { data: result, error: null };
              const done = Promise.resolve(answer);
              return Object.assign(done, { range: () => Promise.resolve(answer) });
            },
          };
        },
      };
    },
  };
}

test("the read attaches the reasons view when it loads and keeps every row when it does not", async () => {
  const base = [{ asin: "B5", latest_state: "completed_not_found", counts_as_completed_not_found: true }];
  const withView = fakeClient({
    canvas_spec_findability: base,
    canvas_retail_listings: [],
    canvas_spec_findability_reasons: [{ asin: "B5", tried_pages: "x:not_a_product_page", closest_page_url: null }],
  });
  const read = await loadFindabilityRead(withView);
  assert.equal(read.phase, "ready");
  if (read.phase !== "ready") return;
  assert.equal(read.rows[0]?.tried_pages, "x:not_a_product_page");
  assert.ok(withView.asked.includes(`canvas_spec_findability_reasons:${MISMATCH_REASON_COLUMNS}`));

  const withoutView = fakeClient({ canvas_spec_findability: base, canvas_retail_listings: [] });
  const fallback = await loadFindabilityRead(withoutView);
  assert.equal(fallback.phase, "ready");
  if (fallback.phase !== "ready") return;
  assert.equal(fallback.rows.length, 1);
  assert.equal(fallback.rows[0]?.tried_pages, undefined);
});
