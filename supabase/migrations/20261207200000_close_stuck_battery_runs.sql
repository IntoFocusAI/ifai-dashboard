-- Close 3 stuck AI battery runs so they can never be resumed, finalized or published.
-- Approved by Brian Watson on 7 Dec 2026 ("close them"). Data change only: no schema, view or permission change.
--
-- Runs (all run_kind 'ai_simulation', run_state 'running', status 'running', completed_at NULL, is_published false):
--   command.fmic_audit_runs  2ebdbdf4-a648-411f-b0ec-aa01a608c354  Fender, started 29 Nov 06:01 UTC, 348 of 819 rows (318 answered, 30 errors), last answer 1 Dec 05:04 UTC
--   ledlenser.audit_runs     3308440d-9cef-4aa4-a470-b15ab2ffb737  Ledlenser, started 27 Nov 08:00 UTC, 363 of 363 rows (163 answered, 200 errors), last answer 28 Nov 20:34 UTC
--   ledlenser.audit_runs     c1f7d8fe-d75e-4962-a048-2c21e0881391  Ledlenser, started 30 Nov 08:00 UTC, 321 of 366 rows (321 answered), last answer 2 Dec 00:00 UTC
--
-- What it sets: run_state 'failed', status 'failed', completed_at now(), and metadata keys closed_reason,
-- closed_by, closed_approved_by, closed_at. is_published stays false. No answer, citation or probe-plan row is touched.
--
-- Why 'failed': the run_state check constraint allows only running, completed, partial, failed and historical
-- ('superseded' is not allowed). 'failed' is the value the battery wrenches' own finalize writes for a run that
-- cannot publish (with status 'failed'), and:
--   * Fender worker task 2c847070 and Ledlenser wrench 4858570e action tick only pick runs with run_state = 'running'.
--   * command.fmic_ai_publish_run / ledlenser.ai_publish_run raise for any run_state other than completed or partial,
--     and the published_check constraints block is_published = true unless run_state is completed or partial.
--   * The current-run views read only published runs; the dashboard history reads only published completed/partial runs.
--   * Fender stall alert a7e26aad v3 treats completed_at IS NOT NULL (or live run_state 'failed') as closed and
--     posts "Run closed as 'failed' without publishing".
--
-- UNDO (restores each row's exact prior values; none of the closed_* metadata keys existed before):
--   UPDATE command.fmic_audit_runs SET run_state = 'running', status = 'running', completed_at = NULL,
--     metadata = metadata - 'closed_reason' - 'closed_by' - 'closed_approved_by' - 'closed_at'
--   WHERE id = '2ebdbdf4-a648-411f-b0ec-aa01a608c354';
--   UPDATE ledlenser.audit_runs SET run_state = 'running', status = 'running', completed_at = NULL,
--     metadata = metadata - 'closed_reason' - 'closed_by' - 'closed_approved_by' - 'closed_at'
--   WHERE id IN ('3308440d-9cef-4aa4-a470-b15ab2ffb737', 'c1f7d8fe-d75e-4962-a048-2c21e0881391');

UPDATE command.fmic_audit_runs
SET run_state = 'failed',
    status = 'failed',
    completed_at = now(),
    metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object(
      'closed_reason', 'Stuck: no answers saved since 1 Dec 2026 and past the 72 hour worker window; closed so it can never publish. Saved answer rows kept.',
      'closed_by', 'Brian Watson',
      'closed_approved_by', 'Brian Watson',
      'closed_at', now())
WHERE id = '2ebdbdf4-a648-411f-b0ec-aa01a608c354' AND run_state = 'running' AND NOT is_published;

UPDATE ledlenser.audit_runs
SET run_state = 'failed',
    status = 'failed',
    completed_at = now(),
    metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object(
      'closed_reason', 'Stuck: stopped saving answers and past the 40 hour tick window; closed so it can never publish. Saved answer rows kept.',
      'closed_by', 'Brian Watson',
      'closed_approved_by', 'Brian Watson',
      'closed_at', now())
WHERE id IN ('3308440d-9cef-4aa4-a470-b15ab2ffb737', 'c1f7d8fe-d75e-4962-a048-2c21e0881391')
  AND run_state = 'running' AND NOT is_published;
