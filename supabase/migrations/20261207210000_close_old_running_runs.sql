-- Close 2 old runs still marked 'running' so they can never be resumed, finalized or published.
-- Approved by Brian Watson on 7 Dec 2026 ("sure"). Data change only: no schema, view or permission change.
-- Follows 20261207200000_close_stuck_battery_runs.sql (same values and reasoning).
--
-- Runs (run_state 'running', status 'running', completed_at NULL, is_published false):
--   command.fmic_audit_runs  f9a88ed1-95de-4071-97a1-2cf261732d6d  Fender AI sub-chat (run_kind 'ai_subchat'), started 27 Oct 20:05 UTC,
--                            0 rows in fmic_ai_simulations
--   ledlenser.audit_runs     9e0b21ab-fda2-4e1a-a09e-0cad0b375c3f  Ledlenser AI battery, started 11 Nov 08:00 UTC, 366 rows, last saved 12 Nov 06:35 UTC
--
-- Sets run_state 'failed', status 'failed', completed_at now(), and metadata closed_reason, closed_by,
-- closed_approved_by, closed_at. is_published stays false. No answer rows are touched.
--
-- UNDO (none of the closed_* metadata keys existed before):
--   UPDATE command.fmic_audit_runs SET run_state = 'running', status = 'running', completed_at = NULL,
--     metadata = metadata - 'closed_reason' - 'closed_by' - 'closed_approved_by' - 'closed_at'
--   WHERE id = 'f9a88ed1-95de-4071-97a1-2cf261732d6d';
--   UPDATE ledlenser.audit_runs SET run_state = 'running', status = 'running', completed_at = NULL,
--     metadata = metadata - 'closed_reason' - 'closed_by' - 'closed_approved_by' - 'closed_at'
--   WHERE id = '9e0b21ab-fda2-4e1a-a09e-0cad0b375c3f';

UPDATE command.fmic_audit_runs
SET run_state = 'failed',
    status = 'failed',
    completed_at = now(),
    metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object(
      'closed_reason', 'Abandoned: still running since 27 Oct 2026 with no saved answers; closed so it can never publish.',
      'closed_by', 'Brian Watson',
      'closed_approved_by', 'Brian Watson',
      'closed_at', now())
WHERE id = 'f9a88ed1-95de-4071-97a1-2cf261732d6d' AND run_state = 'running' AND NOT is_published;

UPDATE ledlenser.audit_runs
SET run_state = 'failed',
    status = 'failed',
    completed_at = now(),
    metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object(
      'closed_reason', 'Abandoned: no answers saved since 12 Nov 2026 and past the tick window; closed so it can never publish. Saved answer rows kept.',
      'closed_by', 'Brian Watson',
      'closed_approved_by', 'Brian Watson',
      'closed_at', now())
WHERE id = '9e0b21ab-fda2-4e1a-a09e-0cad0b375c3f' AND run_state = 'running' AND NOT is_published;
