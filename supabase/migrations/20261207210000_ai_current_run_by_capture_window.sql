-- Build Audit #5 M9 and M10 (Marc Savy, #operations, 4 Dec 2026,
-- https://intofocusai.slack.com/archives/C0BVA02U8PK/p1796367131157239): the current AI run is the
-- newest capture, and unfinished runs are closed instead of left "running".
--
-- STATUS: NOT APPLIED. It ALTERS existing objects (two views, two functions, two check constraints),
-- so Brian Watson applies it. Apply it BEFORE 20261207210100_ai_close_stale_runs_data_fix.sql and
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
-- closed by 20261207210100).
--
-- What it changes, for both clients (Fender: command / canvas_private; Ledlenser: ledlenser /
-- ledlenser_private):
--   "Fully answered" (Brian Watson, 7 Dec 2026: the current run is the newest COMPLETE run, meaning
--   every call answered): run_state = 'completed' AND answered_calls = expected_calls AND
--   error_calls = 0, from the run row's stored counts. Partial runs stay published and stay in
--   history and trends; they are just never the current run.
--   Not counted here: A-13's engine-error marks (command.ai_engine_error_marks). Fender 72183820 has 1
--   marked answer and Ledlenser 5544ba8b has 3, so if marked answers were treated as missing, neither
--   would be fully answered: Fender would fall back to 6ac76fca (1 Dec) and Ledlenser would have no
--   current run. Left out on purpose; Brian Watson to decide.
--   1. run_state check constraint: adds 'superseded' (a newer capture was published complete, or
--      started, while this run was unfinished) and 'abandoned' (its window passed with nothing newer).
--   2. ai_current_run view: the newest fully answered published run by started_at (capture window),
--      not the latest published_at. Same columns; filter is_published, run_kind = 'ai_simulation',
--      plus fully answered. Live check 7 Dec, after apply: Fender 72183820 (started 3 Dec, 819/819,
--      today 0cb59a7d, 6 Dec, partial 799/819) and Ledlenser 5544ba8b (started 2 Dec, 363/363, today
--      3bd9b38e, 7 Dec, partial 360/363). No newer fully answered run exists for either client.
--      Watch: the dashboard marks AI figures stale 6 days after the current run was published
--      (lib/ai-search/stale.ts), so Ledlenser (5544ba8b published 3 Dec) reads stale from 9 Dec and
--      Fender (72183820) from 9 Dec unless a fully answered run publishes first. Only three published
--      runs have ever been fully answered (Fender 6ac76fca and 72183820, Ledlenser 5544ba8b). If a
--      client has no fully answered published run at all, its view returns no row.
--   3. publish function: also refuses a run when a fully answered published run of the same kind
--      started after it ("run X is superseded by Y"). Only complete runs count here, the same rule
--      as the view: an older run may still publish after a newer PARTIAL run (it goes into history
--      in start order and could become current if it is fully answered), but never after a newer
--      run that the dashboard already shows. Everything else in the function is unchanged.
--   4. NEW function close_stale_runs (one per client): marks unpublished 'running' runs as
--      'superseded' (a fully answered published run, or another running run, of the same kind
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
--   (Undoing the views also removes the fully-answered filter: both dashboards go back to the latest
--   published run, partial or not.)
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

-- 2. Current run = newest capture -------------------------------------------------------------------
CREATE OR REPLACE VIEW canvas_private.ai_current_run AS
 SELECT r.id, r.run_state, r.collector_version, r.prompt_set_hash, r.expected_calls, r.attempted_calls,
        r.answered_calls, r.error_calls, r.started_at, r.completed_at, r.published_at
   FROM command.fmic_audit_runs r
  WHERE r.is_published AND r.run_kind = 'ai_simulation'
    AND r.run_state = 'completed' AND r.answered_calls = r.expected_calls AND r.error_calls = 0
  ORDER BY r.started_at DESC, r.id DESC
  LIMIT 1;

CREATE OR REPLACE VIEW ledlenser_private.ai_current_run AS
 SELECT r.id, r.run_state, r.collector_version, r.prompt_set_hash, r.expected_calls, r.attempted_calls,
        r.answered_calls, r.error_calls, r.started_at, r.completed_at, r.published_at
   FROM ledlenser.audit_runs r
  WHERE r.is_published AND r.run_kind = 'ai_simulation'
    AND r.run_state = 'completed' AND r.answered_calls = r.expected_calls AND r.error_calls = 0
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
   WHERE p.is_published AND p.run_state = 'completed' AND p.answered_calls = p.expected_calls AND p.error_calls = 0
     AND p.run_kind IS NOT DISTINCT FROM r.run_kind AND p.started_at > r.started_at
   ORDER BY p.started_at DESC LIMIT 1;
  IF newer IS NOT NULL THEN
    RAISE EXCEPTION 'run % is superseded by fully answered published run %, which started later; close it with fmic_ai_close_stale_runs', p_run_id, newer;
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
   WHERE p.is_published AND p.run_state = 'completed' AND p.answered_calls = p.expected_calls AND p.error_calls = 0
     AND p.run_kind IS NOT DISTINCT FROM r.run_kind AND p.started_at > r.started_at
   ORDER BY p.started_at DESC LIMIT 1;
  IF newer IS NOT NULL THEN
    RAISE EXCEPTION 'run % is superseded by fully answered published run %, which started later; close it with ai_close_stale_runs', p_run_id, newer;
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
-- superseded: a fully answered published run, or a running run, of the same kind started after it.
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
               AND ((p.is_published AND p.run_state = 'completed' AND p.answered_calls = p.expected_calls AND p.error_calls = 0)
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
               AND ((p.is_published AND p.run_state = 'completed' AND p.answered_calls = p.expected_calls AND p.error_calls = 0)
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

-- Check after applying (read only). Expect Fender 72183820 and Ledlenser 5544ba8b (unless a newer
-- fully answered run has published since 7 Dec), and both functions present:
--   select 'fender', audit_run_id, started_at from public.canvas_ai_current_run
--   union all select 'ledlenser', audit_run_id, started_at from ledlenser.canvas_ai_current_run;
--   select to_regprocedure('command.fmic_ai_close_stale_runs(text,interval)'),
--          to_regprocedure('ledlenser.ai_close_stale_runs(text,interval)');
