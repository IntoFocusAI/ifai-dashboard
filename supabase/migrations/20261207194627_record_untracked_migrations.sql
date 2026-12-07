-- Build Audit #5 M8: five production changes since 27 Nov have no migration record (Marc Savy,
-- #operations, 4 Dec 2026, https://intofocusai.slack.com/archives/C0BVA02U8PK/p1796367131157239).
--
-- STATUS: APPLIED to production 7 Dec 2026 at 19:46 UTC (history version 20261207194627), approved by
-- Brian Watson, applied by agent (Claude, PR 366). All seven rows present.
-- Originally: NOT APPLIED. RECORD ONLY: it changes no table, view, function or data of the dashboard. It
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
--     that filter. 20261207194510 now records the live definition.
--   A-13 ai_engine_error_marks was applied 7 Dec by the A-13 worker (Claude, for Brian Watson) with
--     apply_migration, recorded as 20261207160258. Its file is 20261207120000_ai_engine_error_marks.sql
--     in PR 365. (History shows created_by marc.s@, as for every recent apply_migration row; most likely the
--     login behind the Toolbelt Supabase connector.)
--   Also recorded on 7 Dec through the same connector, with no file on main or on any pushed branch
--     that I found: 20261207161609 site_type_fetch_failures, 20261207161712 pipeline_watch_registry,
--     20261207161730 pipeline_watch_seed_ledlenser, 20261207162225 pipeline_watch_ledlenser_watchdog_id.
--     Their owners should commit the files. Local commits exist on unpushed branches, with file versions that
--     do not match history: b00daf96 (watson/pipeline-watch-registry) uses 20261207120000 / 120100, and
--     20261207120000 is also A-13's version; b988ea2e (watson/site-type-fetch-failures) uses 20261207170000.
--     Renumber those files to their recorded versions before pushing.
--   Also applied 7 Dec at 16:16 UTC, data only, with no history row: 20261207200000_close_stuck_battery_runs
--     (closes Fender 2ebdbdf4 and Ledlenser 3308440d, c1f7d8fe as 'failed'), local branch
--     watson/close-stuck-battery-runs, not pushed. Not inserted here because its file is not on any pushed
--     branch; add its row once the file is committed.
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
