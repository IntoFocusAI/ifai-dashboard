-- command.ai_engine_error_marks (A-13) is in production but not in the 2026-11-18 snapshot. Same columns as
-- production (8 Dec 2026), for the A-12 queue function's error-mark check. Structure only, no rows.
create table if not exists command.ai_engine_error_marks (
  client_key text not null,
  simulation_id uuid not null primary key,
  audit_run_id uuid,
  sim_id integer,
  engine text,
  stored_at timestamptz,
  pattern_key text not null,
  marked_at timestamptz not null default now(),
  marked_by text not null
);
alter table command.ai_engine_error_marks enable row level security;
revoke all on command.ai_engine_error_marks from public, anon, authenticated;
create policy client_read on command.ai_engine_error_marks
  for select to authenticated using ((select command.can_read_client_key(ai_engine_error_marks.client_key)));
