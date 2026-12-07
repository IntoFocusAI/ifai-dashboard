// Build Audit #5 M9: runs are ordered by capture window (started_at), not by publish time.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { compareRuns, type HistoryRunSummary } from "../lib/ai-search/history-eligibility.ts";

function run(id: string, started_at: string | null, published_at: string | null): HistoryRunSummary {
  return {
    audit_run_id: id,
    run_state: "completed",
    collector_version: "v11",
    prompt_set_hash: "h",
    expected_calls: 819,
    attempted_calls: 819,
    answered_calls: 819,
    error_calls: 0,
    is_published: true,
    published_at,
    started_at,
    completed_at: published_at,
  };
}

test("a run started later sorts after one started earlier, even when it was published first (3 Dec Fender)", () => {
  const dec1 = run("6ac76fca", "2026-12-01T06:00:45.19+00:00", "2026-12-03T21:31:15.838081+00:00");
  const dec3 = run("72183820", "2026-12-03T06:01:47.359+00:00", "2026-12-03T20:32:03.734917+00:00");
  assert.deepEqual([dec3, dec1].sort(compareRuns).map((r) => r.audit_run_id), ["6ac76fca", "72183820"]);
  assert.equal([dec1, dec3].sort(compareRuns).at(-1)?.audit_run_id, "72183820");
});

test("a run with no start time falls back to its publish time", () => {
  const a = run("a", null, "2026-11-01T00:00:00Z");
  const b = run("b", "2026-11-02T00:00:00Z", "2026-11-02T05:00:00Z");
  assert.deepEqual([b, a].sort(compareRuns).map((r) => r.audit_run_id), ["a", "b"]);
});

test("both clients' current-run views order by started_at in the capture-window migration", () => {
  const sql = readFileSync("supabase/migrations/20261207120000_ai_current_run_by_capture_window.sql", "utf8");
  for (const view of ["canvas_private.ai_current_run", "ledlenser_private.ai_current_run"]) {
    const at = sql.indexOf(`CREATE OR REPLACE VIEW ${view} AS`);
    assert.ok(at >= 0, view);
    assert.match(sql.slice(at, at + 700), /ORDER BY r\.started_at DESC, r\.id DESC/);
  }
});

test("both publish functions refuse a run older than the newest published run", () => {
  const sql = readFileSync("supabase/migrations/20261207120000_ai_current_run_by_capture_window.sql", "utf8");
  for (const fn of ["command.fmic_ai_publish_run", "ledlenser.ai_publish_run"]) {
    const at = sql.indexOf(`CREATE OR REPLACE FUNCTION ${fn}(p_run_id uuid)`);
    assert.ok(at >= 0, fn);
    assert.match(sql.slice(at, at + 2500), /started_at > r\.started_at/);
  }
});
