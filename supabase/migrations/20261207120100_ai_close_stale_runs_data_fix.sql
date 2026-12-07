-- Build Audit #5 M10 data fix: close the five AI runs that still read "running" (Marc Savy,
-- #operations, 4 Dec 2026, https://intofocusai.slack.com/archives/C0BVA02U8PK/p1796367131157239).
--
-- STATUS: NOT APPLIED. It CHANGES EXISTING ROWS, so Brian Watson applies it, AFTER
-- 20261207120000_ai_current_run_by_capture_window.sql (which adds the 'superseded' and 'abandoned'
-- states; without it the updates below fail the run_state check and nothing changes).
--
-- Rows read from production on 7 Dec 2026 (answer rows counted in the simulations tables):
--   Fender    2ebdbdf4  ai_simulation  started 29 Nov  348 of 819 rows, last write 1 Dec 05:04
--             -> superseded by 6ac76fca (started 1 Dec, published)
--   Fender    f9a88ed1  ai_subchat     started 27 Oct  0 rows  -> abandoned (no newer running run;
--             later sub-chat runs completed but are never published, so it is not "superseded")
--   Ledlenser 9e0b21ab  ai_simulation  started 11 Nov  366 rows, never finalized, last write 12 Nov
--             -> superseded by 47f42038 (started 13 Nov, published)
--   Ledlenser 3308440d  ai_simulation  started 27 Nov  363 rows, last write 28 Nov
--             -> superseded by 5544ba8b (started 2 Dec, published)
--   Ledlenser c1f7d8fe  ai_simulation  started 30 Nov  321 of 366 rows, last write 2 Dec
--             -> superseded by 5544ba8b
--   These are exactly the rows command.fmic_ai_close_stale_runs / ledlenser.ai_close_stale_runs
--   close (checked on a local copy of these rows); the ids are pinned here so the fix does not
--   depend on when it runs.
--
-- What it does:
--   (a) Backs up every AI run row of both clients (all columns) into
--       command.fmic_audit_runs_backup_20261207 and ledlenser.audit_runs_backup_20261207
--       (RLS on, no policy, no grants to anon or authenticated: owner only).
--   (b) Sets run_state and status to 'superseded' or 'abandoned' on the five rows above, completed_at
--       to the close time (the stall alert treats a run with completed_at as closed and posts one
--       Resolved for 2ebdbdf4 instead of a standing problem), and adds
--       closed_at, closed_reason, superseded_by and closed_by to metadata. Only rows still
--       'running' and unpublished change. Answer rows are not touched; no run is published or
--       unpublished.
--   (c) The current run. With 20261207120000 applied the dashboard reads the newest published run
--       by start time. On 7 Dec that is Fender 0cb59a7d (started 6 Dec, partial, 799 of 819
--       answered) and Ledlenser 3bd9b38e (started 7 Dec, partial, 360 of 363); both are already
--       current, so no row changes for (c). Run 6ac76fca (1 Dec, 819/819) stays published: it is
--       a complete capture of its own window and belongs in history, and with the history order
--       fix it now sorts before 72183820. The final check raises if either current run is not the
--       newest started published run.
--       Decision for Brian Watson / Brian Magazu: "complete" here means finished and published
--       (completed OR partial). If the dashboard should only show runs with every call answered
--       (run_state 'completed'), the current runs would be Fender 72183820 (3 Dec) and Ledlenser
--       5544ba8b (2 Dec); that needs a view filter change, not a data change.
--
-- Undo (one transaction; restores the five rows from the backup, then drops the backups):
--   update command.fmic_audit_runs r set run_state = b.run_state, status = b.status, completed_at = b.completed_at, metadata = b.metadata
--     from command.fmic_audit_runs_backup_20261207 b
--    where r.id = b.id and r.id in ('2ebdbdf4-a648-411f-b0ec-aa01a608c354', 'f9a88ed1-95de-4071-97a1-2cf261732d6d');
--   update ledlenser.audit_runs r set run_state = b.run_state, status = b.status, completed_at = b.completed_at, metadata = b.metadata
--     from ledlenser.audit_runs_backup_20261207 b
--    where r.id = b.id and r.id in ('9e0b21ab-fda2-4e1a-a09e-0cad0b375c3f', '3308440d-9cef-4aa4-a470-b15ab2ffb737',
--                                   'c1f7d8fe-d75e-4962-a048-2c21e0881391');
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
  'Backup of Fender AI run rows before 20261207120100_ai_close_stale_runs_data_fix. Drop when no longer needed.';
comment on table ledlenser.audit_runs_backup_20261207 is
  'Backup of Ledlenser AI run rows before 20261207120100_ai_close_stale_runs_data_fix. Drop when no longer needed.';

-- (b) Close the five runs -------------------------------------------------------------------------------
with fix(id, state, newer) as (values
  ('2ebdbdf4-a648-411f-b0ec-aa01a608c354'::uuid, 'superseded', '6ac76fca-eee5-48e3-912e-39173adad800'::uuid),
  ('f9a88ed1-95de-4071-97a1-2cf261732d6d'::uuid, 'abandoned', null::uuid)
)
update command.fmic_audit_runs r
   set run_state = fix.state, status = fix.state, completed_at = coalesce(r.completed_at, now()),
       metadata = coalesce(r.metadata, '{}'::jsonb) || jsonb_build_object('closed_at', now(), 'closed_reason', fix.state,
         'superseded_by', fix.newer, 'closed_by', '20261207120100_ai_close_stale_runs_data_fix (Build Audit #5 M10)')
  from fix
 where r.id = fix.id and r.run_state = 'running' and not r.is_published;

with fix(id, state, newer) as (values
  ('9e0b21ab-fda2-4e1a-a09e-0cad0b375c3f'::uuid, 'superseded', '47f42038-e91a-4524-86e7-b6953c104082'::uuid),
  ('3308440d-9cef-4aa4-a470-b15ab2ffb737'::uuid, 'superseded', '5544ba8b-efa8-43c5-a552-c7a3e06870dd'::uuid),
  ('c1f7d8fe-d75e-4962-a048-2c21e0881391'::uuid, 'superseded', '5544ba8b-efa8-43c5-a552-c7a3e06870dd'::uuid)
)
update ledlenser.audit_runs r
   set run_state = fix.state, status = fix.state, completed_at = coalesce(r.completed_at, now()),
       metadata = coalesce(r.metadata, '{}'::jsonb) || jsonb_build_object('closed_at', now(), 'closed_reason', fix.state,
         'superseded_by', fix.newer, 'closed_by', '20261207120100_ai_close_stale_runs_data_fix (Build Audit #5 M10)')
  from fix
 where r.id = fix.id and r.run_state = 'running' and not r.is_published;

-- (c) Checks: nothing AI-related left "running" except a run started in the last 72 hours, and each
-- client's current run is its newest started published run.
do $$
declare stuck int; f uuid; l uuid;
begin
  select count(*) into stuck from (
    select id from command.fmic_audit_runs where run_kind in ('ai_simulation', 'ai_subchat') and run_state = 'running' and started_at < now() - interval '72 hours'
    union all
    select id from ledlenser.audit_runs where run_kind in ('ai_simulation', 'ai_subchat') and run_state = 'running' and started_at < now() - interval '72 hours') s;
  if stuck > 0 then raise exception '% AI runs older than 72 hours still read running', stuck; end if;

  select id into f from command.fmic_audit_runs where is_published and run_kind = 'ai_simulation' order by started_at desc, id desc limit 1;
  select id into l from ledlenser.audit_runs where is_published and run_kind = 'ai_simulation' order by started_at desc, id desc limit 1;
  if f is distinct from (select id from canvas_private.ai_current_run) then
    raise exception 'Fender current run is not the newest capture (%); apply 20261207120000 first', f;
  end if;
  if l is distinct from (select id from ledlenser_private.ai_current_run) then
    raise exception 'Ledlenser current run is not the newest capture (%); apply 20261207120000 first', l;
  end if;
end $$;

commit;
