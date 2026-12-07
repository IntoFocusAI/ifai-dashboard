-- Build Audit #5 M9 and M10 (Marc Savy, #operations, 4 Dec 2026,
-- https://intofocusai.slack.com/archives/C0BVA02U8PK/p1796367131157239): the current AI run is the
-- newest capture, and unfinished runs are closed instead of left "running".
--
-- STATUS: APPLIED to production 7 Dec 2026 at 19:45 UTC (history version 20261207194510), approved by
-- Brian Watson, applied by agent (Claude, PR 366) with apply_migration. Part 1 (the two constraints) also
-- applied 7 Dec to the SANDBOX (both tables), MIRROR and CLAUDE (command.fmic_audit_runs only; they have
-- no ledlenser.audit_runs) copies with temporary wrench zz_tmp_m9_run_state_on_copies (4ee21dc7).
-- WARNING: the CREATE OR REPLACE VIEW statements below dropped security_invoker from both views (Postgres
-- replaces view options), so for 12 minutes each client's members could read the other client's current
-- run row. 20261207230000_ai_current_run_client_check restored it. If you re-run these, add
-- WITH (security_invoker = true).
-- Originally: NOT APPLIED. It ALTERS existing objects (two views, two functions, two check constraints),
-- so Brian Watson applies it. Apply it BEFORE 20261207194625_ai_close_stale_runs_data_fix.sql and
-- before activating the battery wrench drafts in docs/toolbelt-wrenches (they write the new states).
-- Also apply part 1 (the two constraints) to the SANDBOX, MIRROR and CLAUDE copies: the Fender
-- wrench mirrors its run-row updates there, and a copy without the new states logs a dual-write error.
--
-- Why. On 3 Dec Fender run 6ac76fca (started 1 Dec, 819/819) was published at 21:31 UTC, an hour
-- after run 72183820 (started 3 Dec, 819/819, published 20:32). The current-run views picked the
-- latest published_at, so the dashboard showed the 1 Dec capture until run 0cb59a7d (6 Dec)
-- published. The worker takes the newest unpublished run under 72 hours old; once the 3 Dec run was
-- published, the 1 Dec run was the newest left, so the worker finished and published it. Runs that
-- never finished (Fender 2ebdbdf4, Ledlenser 9e0b21ab, 3308440d, c1f7d8fe) still read "running"
-- (2ebdbdf4, 3308440d and c1f7d8fe were closed as 'failed' on 7 Dec at 16:16 UTC; the other two are
-- closed by 20261207194625).
--
-- What it changes, for both clients (Fender: command / canvas_private; Ledlenser: ledlenser /
-- ledlenser_private):
--   "Complete" (Brian Watson, 7 Dec 2026, the "97%" rule): a finished run (run_state 'completed' or
--   'partial') with at least 97% of its expected calls answered, where calls A-13 marked as engine
--   errors (command.ai_engine_error_marks) do not count against it: they leave both the answered
--   count and the expected count. In numbers: answered_calls - marked >= 0.97 * (expected_calls -
--   marked), from the run row's stored counts. One function, command.ai_run_is_complete, holds the
--   rule; both current-run views, both publish guards and both close functions call it. Runs under
--   97% stay published and stay in history and trends; they are just never the current run.
--   (Every mark is on a row stored as answered, so subtracting it from answered_calls is exact.)
--   0. NEW function command.ai_run_is_complete(client_key, run_id, run_state, expected, answered).
--      SECURITY INVOKER, so a signed-in member counts only marks their client can read (the marks
--      table's client_read policy); staff and the owner see every mark.
--   1. run_state check constraint: adds 'superseded' (a newer capture was published complete, or
--      started, while this run was unfinished) and 'abandoned' (its window passed with nothing newer).
--   2. ai_current_run view: the newest complete published run by started_at (capture window), not
--      the latest published_at. Same columns; filter is_published, run_kind = 'ai_simulation', plus
--      complete. Live check 7 Dec about 18:50 UTC, after apply: Fender 0cb59a7d (started 6 Dec,
--      799/819, no marks, 97.56%) and Ledlenser 3bd9b38e (started 7 Dec, 360/363 with 16 marked,
--      344 of 347 = 99.14%), the same runs the dashboards show today. Runs at or over 97% in the last
--      20 days: Fender 0cb59a7d, 72183820, 6ac76fca, 50ecafcc (99.14%); Ledlenser 3bd9b38e, 1f8f2427
--      (97.27%), 5544ba8b. Under 97%: Fender 2325e8ec 95.48%, 4d83ae8c 94.75%, 1c34c91a 94.25%;
--      Ledlenser 18-25 Nov runs 77-81%. If a client has no complete published run, its view returns
--      no row.
--   3. publish function: also refuses a run when a complete published run of the same kind started
--      after it ("run X is superseded by Y"). Only complete runs count here, the same rule as the
--      view: an older run may still publish after a newer run under 97% (it goes into history in
--      start order and could become current if it is complete), but never after a newer run that
--      the dashboard already shows. Everything else in the function is unchanged.
--   4. NEW function close_stale_runs (one per client): marks unpublished 'running' runs as
--      'superseded' (a complete published run, or another running run, of the same kind
--      started after it)
--      or 'abandoned' (started before now() - p_window, nothing newer). It writes run_state, status,
--      completed_at (the close time, when empty; the stall alert reads it as "closed") and metadata
--      closed_at / closed_reason / superseded_by / closed_by, and returns the rows it
--      closed. Answer rows are not touched. The battery wrenches call it before picking a run.
--      Execute: service_role only (the wrenches connect as the database owner).
--
-- Undo (restores the live definitions read on 7 Dec 2026; run in one transaction). Runs already
-- closed as superseded/abandoned must be set back first, or the old constraint will not validate:
--   update command.fmic_audit_runs set run_state = 'running', status = 'running', completed_at = null
--     where run_state in ('superseded', 'abandoned');   -- or restore from the data-fix backup
--   update ledlenser.audit_runs set run_state = 'running', status = 'running', completed_at = null
--     where run_state in ('superseded', 'abandoned');
--   drop function if exists command.fmic_ai_close_stale_runs(text, interval);
--   drop function if exists ledlenser.ai_close_stale_runs(text, interval);
--   alter table command.fmic_audit_runs drop constraint fmic_audit_runs_run_state_check,
--     add constraint fmic_audit_runs_run_state_check check (run_state is null or run_state = any
--     (array['running','completed','partial','failed','historical']));
--   alter table ledlenser.audit_runs drop constraint audit_runs_run_state_check,
--     add constraint audit_runs_run_state_check check (run_state is null or run_state = any
--     (array['running','completed','partial','failed','historical']));
--   create or replace view canvas_private.ai_current_run as select id, run_state, collector_version,
--     prompt_set_hash, expected_calls, attempted_calls, answered_calls, error_calls, started_at,
--     completed_at, published_at from command.fmic_audit_runs r
--     where is_published and run_kind = 'ai_simulation' order by published_at desc, id desc limit 1;
--   create or replace view ledlenser_private.ai_current_run as (same, from ledlenser.audit_runs,
--     order by published_at desc, id desc limit 1);
--   drop function if exists command.ai_run_is_complete(text, uuid, text, integer, integer);
--     (after the views above are restored; they depend on it)
--   (Undoing the views also removes the 97% filter: both dashboards go back to the latest
--   published run, whatever its share answered.)
--   publish functions: re-run the two CREATE OR REPLACE FUNCTION blocks below without the
--     "superseded" check (the lines between "-- M9 guard" and "-- end M9 guard").

begin;

-- 1. New run states ---------------------------------------------------------------------------------
alter table command.fmic_audit_runs drop constraint fmic_audit_runs_run_state_check;
alter table command.fmic_audit_runs add constraint fmic_audit_runs_run_state_check
  check (run_state is null or run_state = any (array['running', 'completed', 'partial', 'failed', 'historical', 'superseded', 'abandoned']));

alter table ledlenser.audit_runs drop constraint audit_runs_run_state_check;
alter table ledlenser.audit_runs add constraint audit_runs_run_state_check
  check (run_state is null or run_state = any (array['running', 'completed', 'partial', 'failed', 'historical', 'superseded', 'abandoned']));

-- 0. The "complete" rule (97%, A-13 marks excluded) ---------------------------------------------------
CREATE OR REPLACE FUNCTION command.ai_run_is_complete(p_client_key text, p_run_id uuid, p_run_state text,
                                                     p_expected integer, p_answered integer)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SECURITY INVOKER
 SET search_path TO ''
AS $function$
  SELECT coalesce(p_run_state IN ('completed', 'partial') AND p_expected > 0
                  AND (p_answered - m.n) >= 0.97 * (p_expected - m.n), false)
    FROM (SELECT count(*)::integer AS n FROM command.ai_engine_error_marks k
           WHERE k.client_key = p_client_key AND k.audit_run_id = p_run_id) m
$function$;
COMMENT ON FUNCTION command.ai_run_is_complete(text, uuid, text, integer, integer) IS
  'Complete AI run (Brian Watson, 7 Dec 2026): completed or partial, and answered - A-13 marked >= 97% of expected - marked. Used by the current-run views, publish guards and close functions.';
REVOKE ALL ON FUNCTION command.ai_run_is_complete(text, uuid, text, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION command.ai_run_is_complete(text, uuid, text, integer, integer) TO authenticated, service_role;

-- 2. Current run = newest capture -------------------------------------------------------------------
CREATE OR REPLACE VIEW canvas_private.ai_current_run AS
 SELECT r.id, r.run_state, r.collector_version, r.prompt_set_hash, r.expected_calls, r.attempted_calls,
        r.answered_calls, r.error_calls, r.started_at, r.completed_at, r.published_at
   FROM command.fmic_audit_runs r
  WHERE r.is_published AND r.run_kind = 'ai_simulation'
    AND command.ai_run_is_complete('fender', r.id, r.run_state, r.expected_calls, r.answered_calls)
  ORDER BY r.started_at DESC, r.id DESC
  LIMIT 1;

CREATE OR REPLACE VIEW ledlenser_private.ai_current_run AS
 SELECT r.id, r.run_state, r.collector_version, r.prompt_set_hash, r.expected_calls, r.attempted_calls,
        r.answered_calls, r.error_calls, r.started_at, r.completed_at, r.published_at
   FROM ledlenser.audit_runs r
  WHERE r.is_published AND r.run_kind = 'ai_simulation'
    AND command.ai_run_is_complete('ledlenser', r.id, r.run_state, r.expected_calls, r.answered_calls)
  ORDER BY r.started_at DESC, r.id DESC
  LIMIT 1;

-- 3. Publish refuses an older capture ---------------------------------------------------------------
CREATE OR REPLACE FUNCTION command.fmic_ai_publish_run(p_run_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE r command.fmic_audit_runs%ROWTYPE; n integer; newer uuid;
BEGIN
  SELECT * INTO r FROM command.fmic_audit_runs WHERE id = p_run_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'run % not found', p_run_id; END IF;
  IF r.is_published THEN RETURN; END IF;
  IF r.run_state IS NULL OR r.run_state NOT IN ('completed', 'partial') THEN
    RAISE EXCEPTION 'run % has run_state %, only completed or partial runs can be published', p_run_id, r.run_state;
  END IF;
  -- M9 guard
  SELECT p.id INTO newer FROM command.fmic_audit_runs p
   WHERE p.is_published AND command.ai_run_is_complete('fender', p.id, p.run_state, p.expected_calls, p.answered_calls)
     AND p.run_kind IS NOT DISTINCT FROM r.run_kind AND p.started_at > r.started_at
   ORDER BY p.started_at DESC LIMIT 1;
  IF newer IS NOT NULL THEN
    RAISE EXCEPTION 'run % is superseded by complete published run %, which started later; close it with fmic_ai_close_stale_runs', p_run_id, newer;
  END IF;
  -- end M9 guard
  IF r.prompt_set_hash IS DISTINCT FROM command.fmic_ai_prompt_set_hash() THEN
    RAISE EXCEPTION 'run % prompt_set_hash does not match the active prompt set', p_run_id;
  END IF;
  SELECT count(*) INTO n FROM command.fmic_ai_simulations WHERE audit_run_id = p_run_id;
  IF r.expected_calls IS NULL OR r.attempted_calls IS DISTINCT FROM n OR n = 0 THEN
    RAISE EXCEPTION 'run % call counts do not reconcile (attempted %, rows %)', p_run_id, r.attempted_calls, n;
  END IF;
  UPDATE command.fmic_audit_runs SET is_published = true, published_at = now() WHERE id = p_run_id;
END $function$;

CREATE OR REPLACE FUNCTION ledlenser.ai_publish_run(p_run_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE r ledlenser.audit_runs%ROWTYPE; n integer; newer uuid;
BEGIN
  SELECT * INTO r FROM ledlenser.audit_runs WHERE id = p_run_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'run % not found', p_run_id; END IF;
  IF r.is_published THEN RETURN; END IF;
  IF r.run_state IS NULL OR r.run_state NOT IN ('completed', 'partial') THEN
    RAISE EXCEPTION 'run % has run_state %, only completed or partial runs can be published', p_run_id, r.run_state;
  END IF;
  -- M9 guard
  SELECT p.id INTO newer FROM ledlenser.audit_runs p
   WHERE p.is_published AND command.ai_run_is_complete('ledlenser', p.id, p.run_state, p.expected_calls, p.answered_calls)
     AND p.run_kind IS NOT DISTINCT FROM r.run_kind AND p.started_at > r.started_at
   ORDER BY p.started_at DESC LIMIT 1;
  IF newer IS NOT NULL THEN
    RAISE EXCEPTION 'run % is superseded by complete published run %, which started later; close it with ai_close_stale_runs', p_run_id, newer;
  END IF;
  -- end M9 guard
  IF r.prompt_set_hash IS DISTINCT FROM ledlenser.ai_prompt_set_hash() THEN
    RAISE EXCEPTION 'run % prompt_set_hash does not match the active prompt set', p_run_id;
  END IF;
  SELECT count(*) INTO n FROM ledlenser.ai_simulations WHERE audit_run_id = p_run_id;
  IF r.expected_calls IS NULL OR r.attempted_calls IS DISTINCT FROM n OR n = 0 THEN
    RAISE EXCEPTION 'run % call counts do not reconcile (attempted %, rows %)', p_run_id, r.attempted_calls, n;
  END IF;
  UPDATE ledlenser.audit_runs SET is_published = true, published_at = now() WHERE id = p_run_id;
END $function$;

-- 4. Close runs that will never be current ----------------------------------------------------------
-- superseded: a complete published run, or a running run, of the same kind started after it.
-- abandoned:  nothing newer, but it started before now() - p_window.
CREATE OR REPLACE FUNCTION command.fmic_ai_close_stale_runs(p_run_kind text DEFAULT 'ai_simulation', p_window interval DEFAULT '72 hours')
 RETURNS TABLE (id uuid, started_at timestamptz, closed_as text, superseded_by uuid)
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
  RETURN QUERY
  WITH cand AS (
    SELECT r.id, r.started_at,
           (SELECT p.id FROM command.fmic_audit_runs p
             WHERE p.run_kind IS NOT DISTINCT FROM r.run_kind AND p.started_at > r.started_at
               AND ((p.is_published AND command.ai_run_is_complete('fender', p.id, p.run_state, p.expected_calls, p.answered_calls))
                    OR (p.run_state = 'running' AND NOT p.is_published))
             ORDER BY p.is_published DESC, p.started_at ASC LIMIT 1) AS newer
      FROM command.fmic_audit_runs r
     WHERE r.run_kind IS NOT DISTINCT FROM p_run_kind AND r.run_state = 'running' AND NOT r.is_published
     FOR UPDATE OF r
  ), decided AS (
    SELECT c.id, c.started_at, c.newer,
           CASE WHEN c.newer IS NOT NULL THEN 'superseded' WHEN c.started_at < now() - p_window THEN 'abandoned' END AS state
      FROM cand c
  ), upd AS (
    UPDATE command.fmic_audit_runs u
       SET run_state = d.state, status = d.state, completed_at = coalesce(u.completed_at, now()),
           metadata = coalesce(u.metadata, '{}'::jsonb) || jsonb_build_object(
             'closed_at', now(), 'closed_reason', d.state, 'superseded_by', d.newer, 'closed_by', 'fmic_ai_close_stale_runs')
      FROM decided d
     WHERE u.id = d.id AND d.state IS NOT NULL
    RETURNING u.id, u.started_at, u.run_state, d.newer
  )
  SELECT upd.id, upd.started_at, upd.run_state, upd.newer FROM upd;
END $function$;

CREATE OR REPLACE FUNCTION ledlenser.ai_close_stale_runs(p_run_kind text DEFAULT 'ai_simulation', p_window interval DEFAULT '40 hours')
 RETURNS TABLE (id uuid, started_at timestamptz, closed_as text, superseded_by uuid)
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
  RETURN QUERY
  WITH cand AS (
    SELECT r.id, r.started_at,
           (SELECT p.id FROM ledlenser.audit_runs p
             WHERE p.run_kind IS NOT DISTINCT FROM r.run_kind AND p.started_at > r.started_at
               AND ((p.is_published AND command.ai_run_is_complete('ledlenser', p.id, p.run_state, p.expected_calls, p.answered_calls))
                    OR (p.run_state = 'running' AND NOT p.is_published))
             ORDER BY p.is_published DESC, p.started_at ASC LIMIT 1) AS newer
      FROM ledlenser.audit_runs r
     WHERE r.run_kind IS NOT DISTINCT FROM p_run_kind AND r.run_state = 'running' AND NOT r.is_published
     FOR UPDATE OF r
  ), decided AS (
    SELECT c.id, c.started_at, c.newer,
           CASE WHEN c.newer IS NOT NULL THEN 'superseded' WHEN c.started_at < now() - p_window THEN 'abandoned' END AS state
      FROM cand c
  ), upd AS (
    UPDATE ledlenser.audit_runs u
       SET run_state = d.state, status = d.state, completed_at = coalesce(u.completed_at, now()),
           metadata = coalesce(u.metadata, '{}'::jsonb) || jsonb_build_object(
             'closed_at', now(), 'closed_reason', d.state, 'superseded_by', d.newer, 'closed_by', 'ai_close_stale_runs')
      FROM decided d
     WHERE u.id = d.id AND d.state IS NOT NULL
    RETURNING u.id, u.started_at, u.run_state, d.newer
  )
  SELECT upd.id, upd.started_at, upd.run_state, upd.newer FROM upd;
END $function$;

REVOKE ALL ON FUNCTION command.fmic_ai_close_stale_runs(text, interval) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION ledlenser.ai_close_stale_runs(text, interval) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION command.fmic_ai_close_stale_runs(text, interval) TO service_role;
GRANT EXECUTE ON FUNCTION ledlenser.ai_close_stale_runs(text, interval) TO service_role;

commit;

-- Check after applying (read only). Expect Fender 0cb59a7d and Ledlenser 3bd9b38e (unless a newer
-- complete run has published since 7 Dec; Ledlenser 5a60087a, started 7 Dec 17:38 UTC, becomes
-- current once it publishes at 97% or more), and the functions present:
--   select 'fender', audit_run_id, started_at from public.canvas_ai_current_run
--   union all select 'ledlenser', audit_run_id, started_at from ledlenser.canvas_ai_current_run;
--   select to_regprocedure('command.fmic_ai_close_stale_runs(text,interval)'),
--          to_regprocedure('ledlenser.ai_close_stale_runs(text,interval)'),
--          to_regprocedure('command.ai_run_is_complete(text,uuid,text,integer,integer)');
