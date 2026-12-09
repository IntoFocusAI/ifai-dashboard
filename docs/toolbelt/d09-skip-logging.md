# D-09 skip logging: collector changes (draft, not applied)

**Status:** draft for Brian Watson to apply in Toolbelt. Nothing here has been saved, activated or run.
Migration `supabase/migrations/20261130160000_findability_unchecked_reasons.sql` is applied to production, so `command.fmic_spec_findability_skip` and `ledlenser.spec_findability_skip` exist and are empty.

**Goal:** every listing a collector skips without saving a Findability attempt gets one row in the skip table. The dashboard's Unchecked table then names the reason (`lib/findability/unchecked-reason.ts`). Each run writes all of its skip rows in one batched `INSERT`, inside the write the wrench already makes.

| Wrench | Workspace | ID | Active now | New version |
|---|---|---|---|---|
| fender_findability_recheck | Fender (AEO_Product_Research-FenderTest) | ac814a8b-9bb5-4aed-bee3-c25d6e25670e | v8 (7 Dec: v5 copies optional in connect guard, v6 D-09 blocked filing + stop after HTTP 429, v7/v8 per-state refresh windows) | v9 |
| ledlenser_spec_readiness_audit | Ledlenser (AEO_Product_Research-Ledlenser) | 74cb4763-a0b2-40ff-82bd-b043e76c8af5 | v11 (7 Dec: v10 variants unread filed Blocked, v11 product page in a fresh session) | v12 |

Versions rechecked 7 Dec 2026. Build Fender v9 from **v8** and Ledlenser v12 from **v11**. Fender anchors F1 and F3 are unchanged; F2, F4 and F5 are updated for v8. Ledlenser anchors L1 to L6 and L8 match v11 once each; L7 is updated for v11.

## Reason codes written

| Code | Fender | Ledlenser | When |
|---|---|---|---|
| `batch_aborted` | yes | no (no abort rule) | Most of the batch was blocked or timed out, so the run saved nothing |
| `time_budget` | no (no time budget) | yes | The run hit `timeBudgetSec` before starting this listing |
| `no_identifier` | yes | yes | Nothing to search with, so no search ran |
| `check_error` | no | yes | `checkOne` threw. Today the listing is only logged. The dashboard shows this as "check error". |
| `out_of_scope` | not needed | not needed | Neither collector skips by product type. Both filter their population in SQL to the same set as `canvas_spec_findability`, so an out-of-scope listing never reaches the dashboard. |

## Do the Fender copies need the skip table? Yes, now.

- `fmic_sandbox_drift_check` compares every table in the `command` schema between production and the sandbox, mirror and claude copies. `docs/toolbelt-wrenches/fmic_sandbox_drift_check.v9.js` lists them with `relnamespace = 'command'`. Production already has `fmic_spec_findability_skip`, so the copies should get it whether or not the collector changes ship. Otherwise the drift check will report it.
- The Fender wrench's `write()` mirrors every write to the three copies. Without the table there, each mirrored skip insert fails and lands in `command.fmic_dual_write_errors`, and the watchdog alerts on that. (Since v5 a copy that can't connect no longer fails the run, but a missing table still logs an error.) Whether to keep the copies at all is an open decision (7 Dec); if they are retired, skip this step.
- Apply `supabase/migrations/20261130190000_findability_skip_copies.sql` on sandbox, mirror and claude. It is not applied anywhere yet. It is idempotent (`if not exists`), so running it on production by mistake changes nothing.
- The Ledlenser wrench writes to production only, so it needs no copy migration.

---

## 1. fender_findability_recheck v8 → v9

All five anchors below appear exactly once in the active v8 code (checked 7 Dec 2026).

**F1. Collector version for skip rows.** Find:
```js
  const JOB = 'findability_recheck';
```
Replace with:
```js
  const JOB = 'findability_recheck';
  const SKIP_VERSION = 'findability-recheck-v1/wrench-v9';
  const skips = []; // D-09: { asin, reason, detail }, written in one INSERT at the end
```

**F2. Don't re-queue a no-identifier listing every run.** Find:
```js
  const QUEUE = `c.buybox_seller IS NOT NULL AND (f.asin IS NULL OR f.attempt_at < now() - CASE WHEN f.findability_state IN ${FOUND_STATES} THEN interval '${refreshDaysFound} days' ELSE interval '${refreshDaysOther} days' END)`;
```
Replace with:
```js
  const QUEUE = `c.buybox_seller IS NOT NULL AND (f.asin IS NULL OR f.attempt_at < now() - CASE WHEN f.findability_state IN ${FOUND_STATES} THEN interval '${refreshDaysFound} days' ELSE interval '${refreshDaysOther} days' END)
    AND NOT EXISTS (SELECT 1 FROM command.fmic_spec_findability_skip k WHERE k.asin = c.asin::text AND k.reason = 'no_identifier'
      AND k.skipped_at > now() - interval '${refreshDaysFound} days')`;
```
Without this, a listing that has no attempt and nothing to search with sorts first (`attempt_at NULLS FIRST`) on every run and would block the queue.

**F3. no_identifier.** Find:
```js
    const upc = norm(row.upc) || null;
```
Replace with:
```js
    const upc = norm(row.upc) || null;
    if (!pn10 && !upc && !row.prev_url && !row.last_success_url && !headOf(row.title)) {
      skips.push({ asin: row.asin, reason: 'no_identifier', detail: 'No Fender SKU, barcode, earlier page or title to search fender.com with.' });
      results.push({ asin: row.asin, state: 'skipped:no_identifier', prev: row.prev_state || 'not_checked', reads: 0, trail: [] });
      continue;
    }
```
Fender listings almost always have a title, so this is rare. It is there so the code never silently writes a "not found" result for a search that never ran.

**F4. batch_aborted, plus the single skip insert.** Find:
```js
  const abort = errored * 2 > payloads.length;
```
Replace with:
```js
  const abort = errored * 2 > payloads.length;
  if (abort) {
    for (const p of payloads) skips.push({ asin: p.asin, reason: 'batch_aborted', detail: `${errored} of ${payloads.length} blocked or timed out; this run saved no results.` });
  }
  if (skips.length) {
    await write(`INSERT INTO command.fmic_spec_findability_skip (asin, reason, detail, collector_version) VALUES ${skips.map(s => `(${sq(s.asin)}, ${sq(s.reason)}, ${sq(s.detail)}, ${sq(SKIP_VERSION)})`).join(', ')}; SELECT 1 ok;`);
  }
```
`write()` already does nothing on `dryRun` and mirrors to the copies. The existing attempt write right after this stays as it is: it still runs only when the batch did not abort.

**F5. Report it.** Find:
```js
  const stats = { version: VERSION, wrenchVersion: 8, checked: payloads.length, states: by, errored, aborted: abort, rateLimited: batchRateLimited, remaining, refreshDaysFound, refreshDaysOther };
```
Replace with:
```js
  const stats = { version: VERSION, wrenchVersion: 9, checked: payloads.length, states: by, errored, aborted: abort, rateLimited: batchRateLimited, remaining, refreshDaysFound, refreshDaysOther, skipped: skips.length };
```
`skipped` also goes into `fmic_job_state.extra`. The watchdog reads only `aborted` there, so nothing else changes.

---

## 2. ledlenser_spec_readiness_audit v11 → v12

The anchors below were rechecked against v11 on 7 Dec 2026 and each appears exactly once (L7 was updated because v10's dry-run line adds `outcomes` and `elapsedSec`).

**L1. Skip list.** Find:
```js
  const log = [];
```
Replace with:
```js
  const log = [];
  const SKIP_VERSION = 'ledlenser_spec_v1/wrench-v12';
  const skips = []; // D-09: { asin, reason, detail }, written in the run's one transaction
```

**L2. no_identifier.** Find:
```js
      if (mn) queries.push(['search_meta', mn]);
```
Replace with:
```js
      if (mn) queries.push(['search_meta', mn]);
      if (!queries.length) { out.site = { state: 'completed_not_found', code: 'search_no_results', skip: 'no_identifier' }; return; }
```
The spec_readiness row is written exactly as before: Amazon fields, plus `not_found: search_no_results` for the brand site. Only the Findability attempt and current upsert are replaced by a skip row (L5).

**L3. time_budget.** Find:
```js
      if (Date.now() - started > budgetMs) { skippedForTime = rows.length - next; next = rows.length; break; }
```
Replace with:
```js
      if (Date.now() - started > budgetMs) {
        skippedForTime = rows.length - next;
        for (const r of rows.slice(next)) skips.push({ asin: r.asin, reason: 'time_budget', detail: `Run reached its ${Math.round(budgetMs / 1000)} s limit with ${skippedForTime} of ${rows.length} listings not started; they come first next run.` });
        next = rows.length; break;
      }
```
JavaScript runs one worker at a time between awaits, so only the first worker past the limit records the rest of the batch.

**L4. check_error.** Find:
```js
      catch (e) { log.push(`${row.asin}: ${String(e.message || e).slice(0, 160)}`); }
```
Replace with:
```js
      catch (e) { log.push(`${row.asin}: ${String(e.message || e).slice(0, 160)}`); skips.push({ asin: row.asin, reason: 'check_error', detail: String(e.message || e).slice(0, 300) }); }
```

**L5. No attempt for a skipped listing.** Find:
```js
    const jsonldStatus = found ?
```
Replace with:
```js
    if (s.skip) { skips.push({ asin: row.asin, reason: s.skip, detail: 'No Ledlenser SKU, UPC or model name to search ledlenserusa.com with.' }); continue; }
    const jsonldStatus = found ?
```
This sits after `spec.push(...)` and before `attempts.push(...)` in the same loop.

**L6. One batched insert in the existing transaction.** Find:
```js
  // Advance only past listings checked; listings skipped for time come first next run.
```
Replace with:
```js
  if (skips.length) {
    sql += `INSERT INTO ledlenser.spec_findability_skip (asin, reason, detail, collector_version) VALUES\n` + skips.map(k => `(${esc(k.asin)}, ${esc(k.reason)}, ${esc(k.detail)}, ${esc(SKIP_VERSION)})`).join(',\n') + ';\n';
  }
  // Advance only past listings checked; listings skipped for time come first next run.
```

**L7. Dry run shows the skips.** Find:
```js
  skippedForTime, sitePacing: pace, spec, attempts, log, elapsedSec
```
Replace with:
```js
  skippedForTime, sitePacing: pace, skips, spec, attempts, log, elapsedSec
```

**L8. Output.** Find:
```js
  return { batchRunId, collector: COLLECTOR, processed: results.length, skippedForTime, offset,
```
Replace with:
```js
  return { batchRunId, collector: COLLECTOR, processed: results.length, skippedForTime, skipped: skips.length, offset,
```

---

## How Brian Watson applies it

1. **Copies (Fender only):** run `supabase/migrations/20261130190000_findability_skip_copies.sql` on sandbox, mirror and claude. Then the drift check's next run should show no drift for `fmic_spec_findability_skip`.
2. **Save rollback copies first.** Toolbelt's API cannot reactivate an old version. For each wrench, `wrench_get` the active code and save it as `docs/toolbelt-wrenches/fender_findability_recheck.v8.js` and `docs/toolbelt-wrenches/ledlenser_spec_readiness_audit.v11.js`.
3. **Edit:** apply the find/replace pairs above to that saved code. Each `Find` must match exactly once.
4. **Save:** `wrench_update` with `scriptContent` set to the edited code, `setActive: true`, and version notes such as "v9: D-09 skip logging (batch_aborted, no_identifier); logic otherwise unchanged; rollback = re-save v8". Use the matching note for Ledlenser v12. Don't touch the workflows. They call the wrench by ID and keep their `timeoutMs`.
5. **Dry run:**
   - Fender: `wrench_execute` with `{ dryRun: true, batchSize: 3 }`. Expect `skipped: 0` and normal `states`.
   - Ledlenser: `{ dryRun: true, batchSize: 3, timeBudgetSec: 30 }`. Expect `skips` to list `time_budget` rows for listings it did not start.
6. Let the schedules run.

## How to verify (read-only SQL, after the next runs)

```sql
-- Rows by reason and collector version, newest first
select reason, collector_version, count(*), max(skipped_at)
  from command.fmic_spec_findability_skip group by 1, 2 order by 4 desc;
select reason, collector_version, count(*), max(skipped_at)
  from ledlenser.spec_findability_skip group by 1, 2 order by 4 desc;

-- Every Fender abort since v9 has skip rows: compare with the job state
select extra->>'aborted' aborted, extra->>'skipped' skipped, last_run_at
  from command.fmic_job_state where job_key = 'findability_recheck';

-- Ledlenser: skipped_for_time in job_state matches the newest time_budget rows
select extra->>'skipped_for_time' skipped_for_time, last_run_at
  from ledlenser.job_state where job_key = 'spec_readiness';

-- What the dashboard will show: unchecked listings with a skip reason
select latest_skip_reason, count(*) from public.canvas_findability_unchecked_context
 where latest_skip_reason is not null group by 1;
select latest_skip_reason, count(*) from ledlenser.canvas_findability_unchecked_context
 where latest_skip_reason is not null group by 1;

-- Fender copies: same table on each (run on sandbox, mirror, claude)
select count(*) from command.fmic_spec_findability_skip;
select count(*) from command.fmic_dual_write_errors where replayed_at is null and sql_text ilike '%fmic_spec_findability_skip%';  -- 0
```

Expect few rows. On 30 Nov there were no aborted Fender batches in view, and Ledlenser had no unchecked listings. A healthy week may write none.

## Rollback

- **Wrenches:** re-save `docs/toolbelt-wrenches/fender_findability_recheck.v8.js` or `docs/toolbelt-wrenches/ledlenser_spec_readiness_audit.v11.js` (saved in step 2) with `wrench_update` and `setActive: true`. You can also reactivate v8 or v11 in the Toolbelt UI.
- **Data:** skip rows are harmless if left in place. To remove a version's rows: `delete from command.fmic_spec_findability_skip where collector_version = 'findability-recheck-v1/wrench-v9';` and the same on the copies. For Ledlenser: `delete from ledlenser.spec_findability_skip where collector_version = 'ledlenser_spec_v1/wrench-v12';`. Deleting data is Brian Watson's call.
- **Tables:** the undo is in the two migration files.
