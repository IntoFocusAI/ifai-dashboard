-- Worker 38.31: change alerts, part 1. Schedules the two jobs (docs/change-alerts-spec.md 4.2).
--
-- What: two pg_cron jobs.
--   daily_figures_dispatch  15:17 UTC daily. Asks GitHub to start .github/workflows/daily-figures.yml on
--                           main (workflow_dispatch), the same way 20261210151916_a12_reader_trigger starts
--                           the A-12 reader, because GitHub's own scheduler skipped most runs (PR 474). The
--                           workflow's own schedule stays as a backup; its concurrency group keeps one run.
--                           It uses the Vault secret a12_reader_github_token that PR 474 stored (a
--                           fine-grained token for this repository, Actions read and write).
--   change_alerts_hourly    :07 every hour. Runs public.canvas_change_alerts_hourly(true): the Buy Box
--                           check between daily saves, the 24-hour confirmation and the collector guard,
--                           and at 16:07 UTC the daily #operations digest (no separate job).
--                           true = shadow, the 7-day trial (decision 254): its alerts never reach a
--                           client screen. lib/alerts/config.ts says how to turn it off after the trial.
--
-- ADDITIVE: two new cron jobs. No existing object, row or permission is changed. pg_cron, pg_net and
-- Vault are already installed. Apply after 20261210211011_change_alerts.
--
-- Needs one new Vault secret, created by Brian Watson in the SQL editor (never in a migration or chat):
--   select vault.create_secret('<the #operations incoming webhook URL>', 'operations_slack_webhook');
-- Until it exists the hourly check runs and logs its notes (confirmed, grew, digest) in
-- public.canvas_change_alert_posts with sent = false; nothing is posted.
--
-- Check:
--   select jobname, schedule, active from cron.job where jobname in ('daily_figures_dispatch', 'change_alerts_hourly');
--   select * from cron.job_run_details where jobid in (select jobid from cron.job where jobname = 'change_alerts_hourly')
--     order by start_time desc limit 5;
--   select kind, sent, posted_at, text from public.canvas_change_alert_posts order by posted_at desc limit 10;
--
-- Undo:
--   select cron.unschedule('daily_figures_dispatch');
--   select cron.unschedule('change_alerts_hourly');
--   -- secret: delete from vault.secrets where name = 'operations_slack_webhook';
--
-- Status: NOT APPLIED. Additive: the PM applies it after review (decision 252).

select cron.schedule(
  'daily_figures_dispatch',
  '17 15 * * *',
  $job$
  select net.http_post(
    url     := 'https://api.github.com/repos/IntoFocusAI/ifai-dashboard/actions/workflows/daily-figures.yml/dispatches',
    headers := jsonb_build_object(
                 'Accept', 'application/vnd.github+json',
                 'X-GitHub-Api-Version', '2022-11-28',
                 'User-Agent', 'ifai-supabase-cron',
                 'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets
                                                 where name = 'a12_reader_github_token')),
    body    := '{"ref":"main"}'::jsonb,
    timeout_milliseconds := 10000
  );
  $job$
);

select cron.schedule(
  'change_alerts_hourly',
  '7 * * * *',
  $job$ select public.canvas_change_alerts_hourly(true); $job$
);
