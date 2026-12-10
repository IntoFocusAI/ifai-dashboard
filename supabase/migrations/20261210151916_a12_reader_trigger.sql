-- A-12 answer brand reader: start it from Supabase every 30 minutes.
--
-- Applied to production 10 Dec 2026 15:19 UTC by an agent for Brian Watson (Supabase migration tool,
-- version 20261210151916). Additive.
--
-- Why: the reader runs in GitHub Actions (.github/workflows/a12-batch-reader.yml) on a "7,37 * * * *"
-- schedule, but GitHub's scheduler skips most of those runs (3 runs in the 24 hours to 10 Dec 2026), so
-- new AI answers sat unread for hours. Brian Watson chose this fix on 10 Dec 2026.
--
-- What: one pg_cron job, a12_reader_dispatch, at :12 and :42 each hour. It asks GitHub's API to start the
-- reader workflow on main, the same as pressing "Run workflow" (workflow_dispatch, default inputs). The
-- workflow's concurrency group keeps runs one at a time. GitHub's own schedule stays as a backup.
--
-- ADDITIVE: one new cron job. No existing object, row or permission is changed. pg_net and Vault are
-- already installed.
--
-- Needs one Vault secret, created by Brian Watson in the SQL editor (never in a migration or chat):
--   select vault.create_secret('<GitHub fine-grained token: this repo only, Actions read and write>',
--                              'a12_reader_github_token');
-- Until it exists the job runs and GitHub answers 401; nothing else happens.
--
-- Check after the secret exists:
--   select jobname, schedule, active from cron.job where jobname = 'a12_reader_dispatch';
--   select id, status_code, content from net._http_response order by id desc limit 5;  -- 204 = started
--   gh run list --workflow a12-batch-reader.yml   -- a workflow_dispatch run at :12 / :42
--
-- Undo:
--   select cron.unschedule('a12_reader_dispatch');
--   -- secret: delete from vault.secrets where name = 'a12_reader_github_token';

select cron.schedule(
  'a12_reader_dispatch',
  '12,42 * * * *',
  $job$
  select net.http_post(
    url     := 'https://api.github.com/repos/IntoFocusAI/ifai-dashboard/actions/workflows/a12-batch-reader.yml/dispatches',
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
