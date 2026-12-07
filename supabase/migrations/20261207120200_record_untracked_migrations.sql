-- Build Audit #5 M8: five production changes since 27 Nov have no migration record (Marc Savy,
-- #operations, 4 Dec 2026, https://intofocusai.slack.com/archives/C0BVA02U8PK/p1796367131157239).
--
-- STATUS: NOT APPLIED. RECORD ONLY: it changes no table, view, function or data of the dashboard. It
-- adds rows to supabase_migrations.schema_migrations (the Supabase migration history), so Brian Watson
-- applies it. Order does not matter relative to the other 7 Dec files.
--
-- Found on 7 Dec 2026 by comparing supabase_migrations.schema_migrations with supabase/migrations and
-- with objects created in production since 27 Nov (pg_class / pg_proc / pg_policy / cron.job). All five
-- were applied on 30 Nov 2026 by Brian Watson in the Supabase SQL editor, which writes no history row:
--   20261117150000_amazon_required_fields          public.amazon_required_fields (+ read policy)
--   20261130150000_isolation_test_logins           three test-login membership rows (data only)
--   20261130160000_findability_unchecked_reasons   command.fmic_spec_findability_skip,
--                                                  ledlenser.spec_findability_skip,
--                                                  canvas_findability_unchecked_context (both clients)
--   20261130170000_findability_mismatch_reasons    canvas_spec_findability_reasons (both clients)
--   20261130180000_r09_map_violation_runs          command / ledlenser.mv_map_violation_runs, their
--                                                  private.mv__ readers, canvas_map_violation_runs (both
--                                                  clients), cron job 6 refresh_map_violation_runs.
--                                                  Its FILE IS NOT ON MAIN: it is only in open PR 315
--                                                  (watson/r10-step4-map-history). That PR also carries
--                                                  r10 step 4a/4b, which are NOT applied, so merge the
--                                                  r09 file on its own or note the state in PR 315.
-- The first four files are on main and already say "APPLIED ... (SQL editor)" in their headers; only
-- the history row is missing.
--
-- Not counted in the five, also worth knowing:
--   20261130120000_listing_catalog_category_view is recorded, but under version 20261130183728
--     (apply_migration stamps its own time). Leave as is; do not add a second row.
--   20261124120000 / 20261124130000 ops_status_alerts (24 Nov, before the audit window) also have no
--     history row (Build Audit #4). Included below so the record is complete.
--   canvas_private.ai_current_run in production filters run_kind = 'ai_simulation'; no repo file had
--     that filter. 20261207120000 now records the live definition.
--   20261207160258 ai_engine_error_marks (A-13) was applied today by Marc and is recorded, but no file
--     for it is on main yet.
--
-- Undo: delete from supabase_migrations.schema_migrations where version in (the seven versions below)
--   and created_by = 'record-only: Build Audit #5 M8';

insert into supabase_migrations.schema_migrations (version, name, statements, created_by)
values
  ('20261117150000', 'amazon_required_fields', null, 'record-only: Build Audit #5 M8'),
  ('20261124120000', 'ops_status_alerts', null, 'record-only: Build Audit #5 M8'),
  ('20261124130000', 'ops_status_alerts_logos', null, 'record-only: Build Audit #5 M8'),
  ('20261130150000', 'isolation_test_logins', null, 'record-only: Build Audit #5 M8'),
  ('20261130160000', 'findability_unchecked_reasons', null, 'record-only: Build Audit #5 M8'),
  ('20261130170000', 'findability_mismatch_reasons', null, 'record-only: Build Audit #5 M8'),
  ('20261130180000', 'r09_map_violation_runs', null, 'record-only: Build Audit #5 M8')
on conflict (version) do nothing;
