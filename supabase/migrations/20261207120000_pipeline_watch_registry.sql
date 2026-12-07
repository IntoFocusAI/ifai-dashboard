-- Pipeline watch registry: which Toolbelt jobs each client has, and how the watchdog judges them.
--
-- STATUS: APPLIED to production 7 Dec 2026 16:17:12 UTC (version 20261207161712) by Claude for Brian Watson ("just go ahead", 7 Dec 2026),
-- with Toolbelt apply_migration (Fender assistant), name pipeline_watch_registry, without the begin/commit
-- lines (apply_migration runs in its own transaction). Not applied to the SANDBOX, MIRROR or CLAUDE copies:
-- the copy drift checks already report other command tables missing there, so their open drift alerts do
-- not change. Seed rows are in 20261207120100_pipeline_watch_seed_ledlenser.sql.
--
-- ADDITIVE ONLY. Two new tables in command. No existing table, view, function, policy, grant or row is
-- changed. Nothing reads these except the client_pipeline_watchdog wrench (docs/toolbelt/).
--
-- Why: Brian Magazu, 3 Dec 2026: "make sure we have a protocol for all future clients ... an indefinite
-- number of clients." A new client is one row in command.pipeline_watchers plus one row per job in
-- command.pipeline_jobs; the watchdog code is the same for every client. Protocol:
-- docs/toolbelt/pipeline-watch-protocol.md.
--
-- What it adds:
--   1. command.pipeline_watchers: one row per client Toolbelt assistant. Keyed by client_key
--      (FK to command.client_organizations). Holds the assistant id, the Slack channel, the watchdog's own
--      workflow id (so the hub can check that each watchdog is running), and the client's AI battery check
--      settings (battery_check jsonb; null = no battery).
--   2. command.pipeline_jobs: one row per scheduled job (Toolbelt workflow or scheduled task):
--      stale_after_hours, severity, the operator-language "what this affects", and an optional freshness
--      source (a job_state key or a max(timestamp) column) that the job writes itself.
--   Both: RLS on, no policies, no grants to anon or authenticated. Toolbelt reads them with its service
--   connection. Only staff edit rows (a migration file).
--
-- Core migration (decided 18 Nov 2026): when core lands, these become core.pipeline_watchers /
-- core.pipeline_jobs with tenant_id in place of client_key. The columns map one to one.
--
-- Check after applying:
--   select to_regclass('command.pipeline_watchers'), to_regclass('command.pipeline_jobs');  -- both set
--   select has_table_privilege('anon', 'command.pipeline_jobs', 'select');                   -- false
--   select has_table_privilege('authenticated', 'command.pipeline_watchers', 'select');      -- false
--
-- Undo (pause the watchdog workflows that read these first, or they alert "Watchdog check failed"):
--   drop table if exists command.pipeline_jobs;
--   drop table if exists command.pipeline_watchers;

begin;

create table command.pipeline_watchers (
  client_key text primary key references command.client_organizations (client_key),
  assistant_id uuid not null unique,
  assistant_name text not null,
  slack_channel text not null default 'C0CGQ6EBL5V',
  watchdog_workflow_id uuid,
  is_hub boolean not null default false,
  battery_check jsonb,
  is_active boolean not null default true,
  notes text,
  updated_at timestamptz not null default now()
);
create unique index pipeline_watchers_one_hub on command.pipeline_watchers (is_hub) where is_hub;
comment on table command.pipeline_watchers is
  'One row per client Toolbelt assistant that runs a pipeline watchdog. The hub watchdog also checks that every other active watchdog is running.';
comment on column command.pipeline_watchers.battery_check is
  'AI battery stall rules for this client, or null. Keys: runs_table, answers_table (schema.table), start_dows (0=Sun..6), start_hour_utc, publish_window_h, quiet_h, subchat (bool), ref (text for the alert footer).';

create table command.pipeline_jobs (
  client_key text not null references command.pipeline_watchers (client_key),
  job_key text not null,
  display_name text not null,
  source_kind text not null check (source_kind in ('workflow', 'scheduled_task')),
  toolbelt_id uuid not null,
  stale_after_hours numeric not null check (stale_after_hours > 0),
  severity text not null default 'red' check (severity in ('red', 'orange')),
  affects text not null,
  freshness jsonb,
  check_outputs boolean not null default true,
  ignore_error_regex text,
  is_active boolean not null default true,
  notes text,
  updated_at timestamptz not null default now(),
  primary key (client_key, job_key),
  unique (client_key, toolbelt_id)
);
comment on table command.pipeline_jobs is
  'One row per scheduled Toolbelt job a client watchdog watches. A scheduled job missing from this table raises "Unregistered job" so the list cannot silently fall behind.';
comment on column command.pipeline_jobs.freshness is
  'Optional record the job writes itself, used as its last run when newer than Toolbelt history. {"kind":"job_state","table":"ledlenser.job_state","key":"spec_readiness"} or {"kind":"max_column","table":"ledlenser.listing_content","column":"content_checked_at"}.';

alter table command.pipeline_watchers enable row level security;
alter table command.pipeline_jobs enable row level security;
revoke all on command.pipeline_watchers, command.pipeline_jobs from anon, authenticated;

commit;
