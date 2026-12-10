-- Worker 38.31: change alerts, part 1. Lets the daily figures job write through the existing writer
-- login (score_snapshot_writer, SCORE_SNAPSHOT_DB_URL), so no second database secret is needed
-- (docs/change-alerts-spec.md 4.2).
--
-- Changes: grants EXECUTE on five functions from 20261210211011_change_alerts to score_snapshot_writer.
-- Each is SECURITY DEFINER with an empty search_path and touches only the change alert tables:
--   canvas_daily_save                 writes one client's day of figures and listing lines
--   canvas_change_alert_upsert        writes one alert
--   canvas_change_alerts_recent       reads a client's alerts that may still be open
--   canvas_change_alert_posted_today  counts today's #operations notes (the Slack cap)
--   canvas_change_alert_post_log      logs one #operations note
-- The login still has no table, view or other function grants. No existing grant or row changes.
--
-- A PERMISSIONS CHANGE: Brian Watson applies or approves it (AGENTS.md). Apply after 20261210211011;
-- if the functions do not exist, this file raises an error and changes nothing.
--
-- Check after applying (should list canvas_score_snapshot_save and the five functions above):
--   select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--   where n.nspname = 'public' and has_function_privilege('score_snapshot_writer', p.oid, 'EXECUTE')
--     and p.proname like 'canvas_%' order by 1;
--
-- Undo:
--   revoke execute on function public.canvas_daily_save(text, date, jsonb, jsonb, boolean),
--     public.canvas_change_alert_upsert(jsonb), public.canvas_change_alerts_recent(text, timestamptz),
--     public.canvas_change_alert_posted_today(text),
--     public.canvas_change_alert_post_log(text, text, text, boolean, text, timestamptz)
--   from score_snapshot_writer;
--
-- Status: APPLIED 10 Dec 2026 21:10 UTC, approved by Brian Watson, recorded as version 20261210211031.

do $$
begin
  if to_regprocedure('public.canvas_daily_save(text, date, jsonb, jsonb, boolean)') is null then
    raise exception 'public.canvas_daily_save does not exist; apply 20261210211011_change_alerts first';
  end if;
  if not exists (select 1 from pg_roles where rolname = 'score_snapshot_writer') then
    raise exception 'score_snapshot_writer does not exist; apply 20261116210000_score_snapshot_writer_role first';
  end if;
end
$$;

grant execute on function public.canvas_daily_save(text, date, jsonb, jsonb, boolean) to score_snapshot_writer;
grant execute on function public.canvas_change_alert_upsert(jsonb) to score_snapshot_writer;
grant execute on function public.canvas_change_alerts_recent(text, timestamptz) to score_snapshot_writer;
grant execute on function public.canvas_change_alert_posted_today(text) to score_snapshot_writer;
grant execute on function public.canvas_change_alert_post_log(text, text, text, boolean, text, timestamptz) to score_snapshot_writer;
