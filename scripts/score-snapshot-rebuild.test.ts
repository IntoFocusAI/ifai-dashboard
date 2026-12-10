// SC-05: the weekly save reads as the review-bot, saves only complete reads, and past weeks are
// rebuilt from what was true that week.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { trustedCollectorVersion, type HistoryRunSummary } from "../lib/ai-search/history-eligibility.ts";
import type { AiSearchRead } from "../lib/ai-search/types.ts";
import { clientProfile } from "../lib/client/active-client.ts";
import type { PortfolioRetailSnapshot } from "../lib/fender-canvas/portfolio-retail.ts";
import { missingReads, type ScoreSnapshotReads } from "../lib/fender-canvas/score-snapshot.ts";
import {
  basisIsEmpty,
  rebuildSnapshot,
  specRowsAsOfSql,
  windowEndAt,
  type StoredSnapshotRow,
} from "../lib/fender-canvas/score-snapshot-rebuild.ts";

function read(path: string): string {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

const share = (numerator: number, denominator: number) => ({ numerator, denominator });

function completeReads(patch: Partial<PortfolioRetailSnapshot> = {}): ScoreSnapshotReads {
  const snapshot = {
    controlledBuyBox: { controlled: 6, known: 10, population: 12 },
    buyBoxSellers: null,
    suppressedListings: { detail: { counts: { current: 20, withheld: 2 } } },
    unnestedBundles: { detail: { bundlesInRead: 10, opportunities: [1, 2, 3] } },
    mapLeakage: { detail: { decided: 8, violations: 1 } },
    amazonSpecGaps: { detail: { gaps: [], checked: 4, unchecked: 0 } },
    amazonSpecStored: { gaps: [], checked: 4 },
    ...patch,
  } as unknown as PortfolioRetailSnapshot;
  return {
    findability: { phase: "ready", rows: [] } as never,
    specPages: { pages: [{}] as never, withSpecBlock: 1, withAllBasics: 0, listings: 1 } as never,
    retail: { phase: "ready", snapshot },
    ai: { phase: "ready", snapshot: {} } as never,
    actuation: { programs: [], items: { E2: 0, E3: 0 } },
    aiWindow: null,
  };
}

test("a client is saved only when every read and every part of the retail read loaded", () => {
  assert.deepEqual(missingReads(completeReads()), []);
  // The 23 Nov to 7 Dec Fender saves: retail "ready" but its Amazon specs part empty.
  assert.deepEqual(missingReads(completeReads({ amazonSpecStored: null })), ["Amazon specs"]);
  // The score's spec component reads the stored check, so a listing not yet judged against its
  // D-05 list (Specs Complete reads Not available*) does not stop the weekly save.
  assert.deepEqual(missingReads(completeReads({ amazonSpecGaps: { detail: null } as never })), []);
  assert.deepEqual(missingReads(completeReads({ mapApprovedExceptionsFailed: true })), ["MAP set-asides"]);
  const partial = { ...completeReads(), specPages: null, ai: { phase: "error", message: "x" } as AiSearchRead, actuation: null };
  assert.deepEqual(missingReads(partial), ["spec pages", "AI answers", "Actuation basis"]);
  assert.deepEqual(missingReads({ ...completeReads(), retail: { phase: "error" } }), ["retail"]);
});

test("the spec history query reads the checks and catalog as of the save, for Fender only", () => {
  const sql = specRowsAsOfSql("fender", "2026-11-24 03:59:44.042451+00");
  assert.match(sql, /from command\.fmic_electric_catalog_history\s+where updated_at <= timestamptz '2026-11-24 03:59:44\.042451\+00'/);
  assert.match(sql, /from command\.fmic_spec_readiness s\s+where s\.checked_at <= timestamptz '2026-11-24 03:59:44\.042451\+00'/);
  assert.match(sql, /order by s\.asin, s\.checked_at desc nulls last/);
  assert.match(sql, /h\.seller is not null/);
  assert.doesNotMatch(sql, /\b(insert|update|delete|drop|alter|truncate)\b\s/i);
  assert.throws(() => specRowsAsOfSql("fender", "2026-11-24'; drop table x; --"));
  assert.throws(() => specRowsAsOfSql("ledlenser", "2026-11-24T00:00:00Z"));
});

function run(id: string, publishedAt: string | null, patch: Partial<HistoryRunSummary> = {}): HistoryRunSummary {
  return {
    audit_run_id: id,
    run_kind: "ai_simulation",
    run_state: "partial",
    collector_version: trustedCollectorVersion(),
    prompt_set_hash: "hash",
    expected_calls: 10,
    attempted_calls: 10,
    answered_calls: 10,
    error_calls: 0,
    is_published: publishedAt != null,
    published_at: publishedAt,
    completed_at: publishedAt ?? "2026-11-20T00:00:00Z",
    ...patch,
  };
}

test("the AI window ends on the newest run published by the original save", () => {
  const runs = [
    run("a", "2026-11-16T12:04:36Z"),
    run("b", "2026-11-23T20:00:00Z"),
    run("c", "2026-11-24T09:00:00Z"),
    run("d", null),
  ];
  assert.equal(windowEndAt(runs, "2026-11-17 01:53:48+00"), "2026-11-16");
  assert.equal(windowEndAt(runs, "2026-11-24 03:59:44+00"), "2026-11-23");
  assert.equal(windowEndAt(runs, "2026-11-30T00:00:00Z"), "2026-11-24");
  assert.equal(windowEndAt(runs, "2026-11-01T00:00:00Z"), null);
});

test("Actuation is rebuilt only while no record exists", () => {
  assert.equal(basisIsEmpty({ programs: [], items: { E2: 0, E3: 0 } }), true);
  assert.equal(basisIsEmpty({ programs: [], items: { E2: 1, E3: 0 } }), false);
});

const STORED: StoredSnapshotRow = {
  client_key: "fmic",
  week_start: "2026-11-23",
  saved_at: "2026-11-24 03:59:44.042451+00",
  inputs: {
    reads: { ai: "ready", retail: "ready", actuation: "failed", specPages: "failed", findability: "ready" },
    foundationInputs: {
      exactOfficialPages: share(91, 1102),
      machineReadableSpecs: null,
      requiredMarketplaceSpecs: null,
      unbrandedNamedMost: share(2500, 4000),
      factCheckMatch: share(2000, 2000),
    },
    commerceInputs: {
      controlledBuyBox: share(576, 1097),
      notSuppressed: share(1086, 1151),
      activeProductsAvailable: null,
      notSplintered: share(291, 334),
      noMapViolation: share(429, 633),
    },
    commit: "old",
  },
};

const SPEC_ROWS = [
  { asin: "A1", title: "One", amazon_checked: true, amazon_missing_fields: null, checked_at: "2026-11-20T00:00:00Z", fender_url: "https://www.fender.com/p/one", fender_found: true, fender_missing_fields: "additionalProperty" },
  { asin: "A2", title: "Two", amazon_checked: true, amazon_missing_fields: null, checked_at: "2026-11-20T00:00:00Z", fender_url: "https://www.fender.com/p/two?x=1", fender_found: true, fender_missing_fields: "" },
] as never;

test("a rebuilt week keeps what was read then and fills only the missing inputs as of the save", () => {
  const result = rebuildSnapshot({
    client: clientProfile("fender"),
    stored: STORED,
    reads: { specRows: SPEC_ROWS, ai: { phase: "ready", snapshot: { run: run("r", "2026-11-23T20:00:00Z"), calls: [], probes: [], citations: [] } } as never, aiWindow: null, actuation: null },
    commit: "new",
  });
  assert.ok(result.ok, result.ok ? "" : result.reason);
  const inputs = result.snapshot.inputs as { foundationInputs: Record<string, unknown>; commerceInputs: unknown; rebuild: { original: { foundationInputs: unknown } } };
  // Kept exactly as saved.
  assert.deepEqual(inputs.foundationInputs.exactOfficialPages, share(91, 1102));
  assert.deepEqual(inputs.foundationInputs.unbrandedNamedMost, share(2500, 4000));
  assert.deepEqual(inputs.commerceInputs, STORED.inputs!.commerceInputs);
  // Rebuilt from the as-of spec rows: one of two brand pages has a spec block.
  assert.deepEqual(inputs.foundationInputs.machineReadableSpecs, share(1, 2));
  assert.deepEqual(inputs.foundationInputs.requiredMarketplaceSpecs, share(2, 2));
  // The original row stays inside the new one, so the re-save can be undone.
  assert.equal(inputs.rebuild.original.foundationInputs, STORED.inputs!.foundationInputs);
  assert.equal(result.snapshot.weekStart, "2026-11-23");
  assert.equal(result.snapshot.clientKey, "fmic");
  assert.equal(result.snapshot.actuation, null);
  assert.ok(result.snapshot.foundation != null && result.snapshot.commerce != null);
});

test("a week is not rebuilt from today's data when its history was not read", () => {
  const base = { client: clientProfile("fender"), stored: STORED, commit: null };
  const ready = { phase: "ready", snapshot: { run: run("r", "2026-11-23T20:00:00Z"), calls: [], probes: [], citations: [] } } as never;
  const noSpecs = rebuildSnapshot({ ...base, reads: { specRows: null, ai: ready, aiWindow: null, actuation: null } });
  assert.equal(noSpecs.ok, false);
  const noAi = rebuildSnapshot({ ...base, reads: { specRows: SPEC_ROWS, ai: { phase: "error", message: "x" }, aiWindow: null, actuation: null } });
  assert.equal(noAi.ok, false);
  const noRetail = rebuildSnapshot({
    ...base,
    stored: { ...STORED, inputs: { ...STORED.inputs, reads: { ...STORED.inputs!.reads, retail: "error" } } },
    reads: { specRows: SPEC_ROWS, ai: ready, aiWindow: null, actuation: null },
  });
  assert.equal(noRetail.ok, false);
});

test("the workflow signs in as the review-bot, alerts #operations, and keeps the server key for A-12", () => {
  const workflow = read(".github/workflows/score-snapshots.yml");
  assert.match(workflow, /IFAI_REVIEW_EMAIL: \$\{\{ secrets\.IFAI_REVIEW_EMAIL \}\}/);
  assert.match(workflow, /IFAI_REVIEW_PASSWORD: \$\{\{ secrets\.IFAI_REVIEW_PASSWORD \}\}/);
  assert.match(workflow, /SLACK_OPERATIONS_WEBHOOK_URL: \$\{\{ secrets\.SLACK_OPERATIONS_WEBHOOK_URL \}\}/);
  assert.doesNotMatch(workflow, /secrets\.SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(read(".github/workflows/a12-batch-reader.yml"), /secrets\.SUPABASE_SERVICE_ROLE_KEY/);
  // The scheduled A-12 run covers the dashboard's 30-day window, so failed or late readings are retried.
  assert.match(read(".github/workflows/a12-batch-reader.yml"), /args\+=\(--days 30\)/);
  const script = read("scripts/save-score-snapshots.ts");
  assert.match(script, /signInWithPassword/);
  assert.match(script, /missingReads\(reads\)/);
  assert.match(script, /await alert\(skipped\)/);
});
