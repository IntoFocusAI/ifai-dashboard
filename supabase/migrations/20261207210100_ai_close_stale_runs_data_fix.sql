-- Build Audit #5 M10 data fix: close the AI runs that still read "running" (Marc Savy,
-- #operations, 4 Dec 2026, https://intofocusai.slack.com/archives/C0BVA02U8PK/p1796367131157239).
--
-- STATUS: NOT APPLIED. It CHANGES EXISTING ROWS, so Brian Watson applies it, AFTER
-- 20261207210000_ai_current_run_by_capture_window.sql (which adds the 'superseded' and 'abandoned'
-- states; without it the updates below fail the run_state check and nothing changes).
--
-- Five runs read "running" on 3-7 Dec. Three were closed on 7 Dec at 16:16 UTC by another session for
-- Brian Watson, as run_state 'failed' (file 20261207200000_close_stuck_battery_runs.sql, local branch
-- watson/close-stuck-battery-runs, not pushed when this was written; no migration history row):
--   Fender 2ebdbdf4, Ledlenser 3308440d, Ledlenser c1f7d8fe. This file leaves them as they are.
-- Still "running" when re-read at about 21:00 UTC on 7 Dec, and closed here:
--   Fender    f9a88ed1  ai_subchat     started 27 Oct  0 rows  -> abandoned (no newer running run;
--             later sub-chat runs completed but are never published, so it is not "superseded")
--   Ledlenser 9e0b21ab  ai_simulation  started 11 Nov  366 rows, never finalized, last write 12 Nov
--             -> superseded by 5544ba8b (started 2 Dec, the first fully answered published run after it)
--   These are exactly the rows command.fmic_ai_close_stale_runs / ledlenser.ai_close_stale_runs
--   close today (checked on a local copy of these rows); the ids are pinned here so the fix does not
--   depend on when it runs.
--
-- What it does:
--   (a) Backs up every AI run row of both clients (all columns) into
--       command.fmic_audit_runs_backup_20261207 and ledlenser.audit_runs_backup_20261207
--       (RLS on, no policy, no grants to anon or authenticated: owner only).
--   (b) Sets run_state and status to 'superseded' or 'abandoned' on the two rows above, completed_at
--       to the close time (the stall alert treats a run with completed_at as closed), and adds
--       closed_at, closed_reason, superseded_by and closed_by to metadata. Only rows still
--       'running' and unpublished change. Answer rows are not touched; no run is published or
--       unpublished.
--   (c) The current run. With 20261207210000 applied the dashboard reads the newest fully answered
--       published run by start time (Brian Watson, 7 Dec: complete = every call answered). On 7 Dec
--       that is Fender 72183820 (started 3 Dec, 819/819) and Ledlenser 5544ba8b (started 2 Dec,
--       363/363). The view does this; no row changes for (c). Partial runs (Fender 0cb59a7d, Ledlenser
--       3bd9b38e and others) stay published and stay in history. Run 6ac76fca (1 Dec, 819/819) stays
--       published too: it is a full capture of its own window, and with the history order fix it sorts
--       before 72183820. The final check raises if either current run is not the newest started,
--       fully answered, published run.
--
-- Undo (one transaction; restores the two rows from the backup, then drops the backups):
--   update command.fmic_audit_runs r set run_state = b.run_state, status = b.status, completed_at = b.completed_at, metadata = b.metadata
--     from command.fmic_audit_runs_backup_20261207 b
--    where r.id = b.id and r.id = 'f9a88ed1-95de-4071-97a1-2cf261732d6d';
--   update ledlenser.audit_runs r set run_state = b.run_state, status = b.status, completed_at = b.completed_at, metadata = b.metadata
--     from ledlenser.audit_runs_backup_20261207 b
--    where r.id = b.id and r.id = '9e0b21ab-fda2-4e1a-a09e-0cad0b375c3f';
--   drop table command.fmic_audit_runs_backup_20261207;   -- once nobody needs it
--   drop table ledlenser.audit_runs_backup_20261207;

begin;

-- (a) Backups -----------------------------------------------------------------------------------------
create table command.fmic_audit_runs_backup_20261207 as
  select now() as backed_up_at, r.* from command.fmic_audit_runs r where r.run_kind in ('ai_simulation', 'ai_subchat');
create table ledlenser.audit_runs_backup_20261207 as
  select now() as backed_up_at, r.* from ledlenser.audit_runs r where r.run_kind in ('ai_simulation', 'ai_subchat');
alter table command.fmic_audit_runs_backup_20261207 enable row level security;
alter table ledlenser.audit_runs_backup_20261207 enable row level security;
revoke all on table command.fmic_audit_runs_backup_20261207 from public, anon, authenticated;
revoke all on table ledlenser.audit_runs_backup_20261207 from public, anon, authenticated;
comment on table command.fmic_audit_runs_backup_20261207 is
  'Backup of Fender AI run rows before 20261207210100_ai_close_stale_runs_data_fix. Drop when no longer needed.';
comment on table ledlenser.audit_runs_backup_20261207 is
  'Backup of Ledlenser AI run rows before 20261207210100_ai_close_stale_runs_data_fix. Drop when no longer needed.';

-- (b) Close the two runs -------------------------------------------------------------------------------
with fix(id, state, newer) as (values
  ('f9a88ed1-95de-4071-97a1-2cf261732d6d'::uuid, 'abandoned', null::uuid)
)
update command.fmic_audit_runs r
   set run_state = fix.state, status = fix.state, completed_at = coalesce(r.completed_at, now()),
       metadata = coalesce(r.metadata, '{}'::jsonb) || jsonb_build_object('closed_at', now(), 'closed_reason', fix.state,
         'superseded_by', fix.newer, 'closed_by', '20261207210100_ai_close_stale_runs_data_fix (Build Audit #5 M10)')
  from fix
 where r.id = fix.id and r.run_state = 'running' and not r.is_published;

with fix(id, state, newer) as (values
  ('9e0b21ab-fda2-4e1a-a09e-0cad0b375c3f'::uuid, 'superseded', '5544ba8b-efa8-43c5-a552-c7a3e06870dd'::uuid)
)
update ledlenser.audit_runs r
   set run_state = fix.state, status = fix.state, completed_at = coalesce(r.completed_at, now()),
       metadata = coalesce(r.metadata, '{}'::jsonb) || jsonb_build_object('closed_at', now(), 'closed_reason', fix.state,
         'superseded_by', fix.newer, 'closed_by', '20261207210100_ai_close_stale_runs_data_fix (Build Audit #5 M10)')
  from fix
 where r.id = fix.id and r.run_state = 'running' and not r.is_published;

-- (c) Checks: nothing AI-related left "running" except a run started in the last 72 hours, and each
-- client's current run is its newest started, fully answered, published run.
do $$
declare stuck int; f uuid; l uuid;
begin
  select count(*) into stuck from (
    select id from command.fmic_audit_runs where run_kind in ('ai_simulation', 'ai_subchat') and run_state = 'running' and started_at < now() - interval '72 hours'
    union all
    select id from ledlenser.audit_runs where run_kind in ('ai_simulation', 'ai_subchat') and run_state = 'running' and started_at < now() - interval '72 hours') s;
  if stuck > 0 then raise exception '% AI runs older than 72 hours still read running', stuck; end if;

  select id into f from command.fmic_audit_runs where is_published and run_kind = 'ai_simulation'
    and run_state = 'completed' and answered_calls = expected_calls and error_calls = 0 order by started_at desc, id desc limit 1;
  select id into l from ledlenser.audit_runs where is_published and run_kind = 'ai_simulation'
    and run_state = 'completed' and answered_calls = expected_calls and error_calls = 0 order by started_at desc, id desc limit 1;
  if f is distinct from (select id from canvas_private.ai_current_run) then
    raise exception 'Fender current run is not the newest fully answered capture (%); apply 20261207210000 first', f;
  end if;
  if l is distinct from (select id from ledlenser_private.ai_current_run) then
    raise exception 'Ledlenser current run is not the newest fully answered capture (%); apply 20261207210000 first', l;
  end if;
end $$;

commit;
