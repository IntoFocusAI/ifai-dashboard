import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import type { FindabilityRow } from "../lib/findability/outcomes.ts";
import {
  newestAttemptAt,
  REASON_NOT_RECORDED,
  uncheckedReason,
  uncheckedReasonDetail,
} from "../lib/findability/unchecked-reason.ts";
import { findabilityExportCell } from "../lib/findability/findability-export.ts";
import { loadFindabilityRead, type FindabilityClient } from "../lib/findability/queries.ts";

function unchecked(partial: Partial<FindabilityRow> = {}): FindabilityRow {
  return {
    asin: "B0UNCHECK1",
    title: "Listing",
    category: null,
    product_kind: null,
    latest_state: "not_checked",
    latest_canonical_url: null,
    latest_variant_sku: null,
    confidence: null,
    explanation: null,
    source_method: null,
    http_status: null,
    latest_attempt_at: null,
    jsonld_status: null,
    counts_as_confirmed: false,
    counts_as_finished_search: false,
    counts_as_ambiguous: false,
    counts_as_unchecked: true,
    counts_as_completed_not_found: false,
    counts_as_blocked: false,
    counts_as_timeout: false,
    counts_as_parse_failure: false,
    counts_as_unsupported: false,
    ...partial,
  };
}

test("a listing the check never attempted reads Never checked, dated when the catalog date is stored", () => {
  assert.equal(uncheckedReason(unchecked({ counts_as_attempted: false })), "Never checked");
  const dated = uncheckedReasonDetail(
    unchecked({ counts_as_attempted: false, catalog_added_at: "2026-10-01T00:00:00Z", newest_check_at: "2026-11-30T12:00:00Z" }),
  );
  assert.equal(dated.code, "never_checked");
  assert.match(dated.detail, /In the catalog since Oct 1, 2026/);
});

test("a listing added after the newest check says so with both dates", () => {
  const reason = uncheckedReasonDetail(
    unchecked({ counts_as_attempted: false, catalog_added_at: "2026-11-30T15:00:00Z", newest_check_at: "2026-11-29T18:00:00Z" }),
  );
  assert.equal(reason.code, "added_after_check");
  assert.equal(reason.label, "Added after the latest check");
  assert.match(reason.detail, /Added to the catalog Nov 30, 2026\. The newest stored check ran Nov 29, 2026\./);
});

test("a stored collector skip names the skip in plain words", () => {
  const reason = uncheckedReasonDetail(
    unchecked({
      counts_as_attempted: false,
      latest_skip_reason: "batch_aborted",
      latest_skip_detail: "5 of 6 blocked",
      latest_skip_at: "2026-11-28T10:00:00Z",
    }),
  );
  assert.equal(reason.code, "skipped");
  assert.equal(reason.label, "Run stopped: site failing");
  assert.match(reason.detail, /5 of 6 blocked/);
  assert.match(reason.detail, /Skipped Nov 28, 2026\./);
  assert.equal(uncheckedReason(unchecked({ latest_skip_reason: "time_budget" })), "Run ran out of time");
  assert.equal(uncheckedReason(unchecked({ latest_skip_reason: "new_code" })), "new code");
});

test("a stored error on the latest attempt reads Check failed with the error in the tooltip", () => {
  const reason = uncheckedReasonDetail(unchecked({ latest_failure: "page eval returned nothing" }));
  assert.equal(reason.label, "Check failed");
  assert.equal(reason.detail, "page eval returned nothing");
});

test("stored flags still lead, and carry the stored error", () => {
  const reason = uncheckedReasonDetail(
    unchecked({ counts_as_blocked: true, latest_failure: "bot check", latest_skip_reason: "batch_aborted" }),
  );
  assert.equal(reason.label, "Blocked");
  assert.match(reason.detail, /Stored error: bot check/);
});

test("the explanation beats the derived never-checked reason; nothing stored stays Reason not recorded", () => {
  assert.equal(uncheckedReason(unchecked({ counts_as_attempted: false, explanation: "Kit, not sold alone." })), "Kit, not sold alone.");
  assert.equal(uncheckedReason(unchecked()), REASON_NOT_RECORDED);
  assert.equal(uncheckedReason(unchecked({ counts_as_attempted: true, explanation: "None" })), REASON_NOT_RECORDED);
});

test("export joins the reason and its detail as the screen shows them", () => {
  const cell = findabilityExportCell(unchecked({ latest_failure: "timeout after 6 reads" }), "reason");
  assert.equal(cell, "Check failed · timeout after 6 reads");
  assert.equal(findabilityExportCell(unchecked(), "reason"), REASON_NOT_RECORDED);
});

test("newestAttemptAt ignores rows with no or bad times", () => {
  assert.equal(newestAttemptAt([]), null);
  assert.equal(
    newestAttemptAt([
      unchecked({ latest_attempt_at: "2026-11-01T00:00:00Z" }),
      unchecked({ latest_attempt_at: "not a date" }),
      unchecked({ latest_attempt_at: "2026-11-30T00:00:00Z" }),
      unchecked(),
    ]),
    "2026-11-30T00:00:00Z",
  );
});

function fakeClient(contextFails: boolean, asked: string[]): FindabilityClient {
  return {
    from: (view: string) => ({
      select: (columns: string) => ({
        order: () => ({
          range: () => {
            asked.push(view);
            if (view === "canvas_findability_unchecked_context") {
              if (contextFails) return Promise.resolve({ data: null, error: { message: "relation not found" } });
              return Promise.resolve({
                data: [{ asin: "B0NEVER001", catalog_added_at: "2026-11-30T15:00:00Z", latest_skip_reason: null }],
                error: null,
              });
            }
            if (view !== "canvas_spec_findability") return Promise.resolve({ data: [], error: null });
            assert.match(columns, /counts_as_attempted/);
            assert.match(columns, /latest_failure/);
            return Promise.resolve({
              data: [
                { asin: "B0CHECKED1", latest_state: "exact_official_product", latest_attempt_at: "2026-11-29T00:00:00Z", counts_as_attempted: true },
                { asin: "B0NEVER001", latest_state: "not_checked", counts_as_unchecked: true, counts_as_attempted: false, latest_failure: null },
              ],
              error: null,
            });
          },
        }),
      }),
    }),
  } as unknown as FindabilityClient;
}

test("the loader joins the D-09 context view by ASIN and attaches the newest check time", async () => {
  const asked: string[] = [];
  const read = await loadFindabilityRead(fakeClient(false, asked));
  assert.equal(read.phase, "ready");
  if (read.phase !== "ready") return;
  assert.ok(asked.includes("canvas_findability_unchecked_context"));
  const never = read.rows.find((r) => r.asin === "B0NEVER001")!;
  assert.equal(never.newest_check_at, "2026-11-29T00:00:00Z");
  assert.equal(never.counts_as_attempted, false);
  assert.equal(never.catalog_added_at, "2026-11-30T15:00:00Z");
  assert.equal(uncheckedReason(never), "Added after the latest check");
});

test("the loader still loads when the D-09 context view does not exist yet", async () => {
  const read = await loadFindabilityRead(fakeClient(true, []));
  assert.equal(read.phase, "ready");
  if (read.phase !== "ready") return;
  const never = read.rows.find((r) => r.asin === "B0NEVER001")!;
  assert.equal(never.catalog_added_at, undefined);
  assert.equal(uncheckedReason(never), "Never checked");
});

test("the Reason cell uses the shared custom tooltip, never a title attribute", () => {
  const table = readFileSync(new URL("../components/v3/live/findability/FindabilityTable.tsx", import.meta.url), "utf8");
  const cell = table.slice(table.indexOf('case "reason"'), table.indexOf('case "category"'));
  assert.match(cell, /<FigureTip/);
  assert.doesNotMatch(cell, /<td[^>]*\stitle=/);
});
