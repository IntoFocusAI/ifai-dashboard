-- NOT APPLIED. Draft for Brian Magazu's review (proposal of 3 Dec 2026: save the Priorities list
-- when an AI run publishes). Branch watson/priorities-store.
--
-- What it adds: one saved Priorities list per dashboard client. The dashboard's own plan code
-- builds it on the server (lib/priorities/refresh.ts, route /dashboard/priorities/refresh) after an
-- AI run publishes and hourly after that. The Priorities, Action Items and Roadmap screens show it
-- while their live reads load, and the Action Items CSV downloads it, instead of waiting on about
-- 20 AI run reads. Nothing reads it until NEXT_PUBLIC_PRIORITIES_STORE=on; without the table the
-- app reads live, as it does today.
--
-- ADDITIVE ONLY. It creates one table and one policy and changes nothing that exists:
--   1. table command.priorities_snapshots: one row per client_key (command.client_organizations).
--        plan            the ranked list with each card's figures, findings, held items, the 30-day
--                        window summaries and the own-pages reason (lib/priorities/store.ts
--                        StoredPlanRead), as jsonb. Capped at 5 MB.
--        ai_inputs_gzip  the slow AI inputs the hourly rebuild reuses (current window read, the
--                        newest run with the 2 earlier runs used for sources, both 30-day windows),
--                        gzipped JSON in base64. Capped at 50 MB. Server only: not granted to
--                        signed-in users.
--        store_version   the saved shape (PRIORITIES_STORE_VERSION); another version reads as none.
--        focus_key       "brand" or "category:<key>", the staff focus the list was built for.
--        source_run_id   the published AI run the list was built from.
--        built_at        when the list was built; ai_built_at when the AI inputs were read;
--        build_ms        how long the build took.
--   2. policy client_read: the same rule as the 23 Nov lockdown (command.can_read_client_key, from
--      20261123120000_client_organizations.sql; the rule behind command.my_clients()): staff read
--      every client's row, a signed-in Org Lead or Org User reads only their own client's row.
--      anon reads nothing. No write policy: only the server writes, with the service-role key.
--
-- Grants: everything revoked from PUBLIC, anon and authenticated. authenticated gets SELECT on the
-- viewer columns only (every column but ai_inputs_gzip and build_ms). service_role gets SELECT,
-- INSERT, UPDATE, DELETE.
--
-- Check after applying (expect: f, f, t, f, f, t):
--   select has_table_privilege('anon', 'command.priorities_snapshots', 'select'),
--          has_column_privilege('authenticated', 'command.priorities_snapshots', 'ai_inputs_gzip', 'select'),
--          has_column_privilege('authenticated', 'command.priorities_snapshots', 'plan', 'select'),
--          has_table_privilege('authenticated', 'command.priorities_snapshots', 'insert'),
--          has_table_privilege('authenticated', 'command.priorities_snapshots', 'update'),
--          (select relrowsecurity from pg_class where oid = 'command.priorities_snapshots'::regclass);
--   Then, as staff in the browser: POST /dashboard/priorities/refresh?client=fender returns ok, and
--   select client_key, source_run_id, built_at, jsonb_array_length(plan->'plan') from command.priorities_snapshots;
--
-- Undo (nothing depends on it; the app falls back to live reads when the table is gone):
--   drop table if exists command.priorities_snapshots;
--   notify pgrst, 'reload schema';

begin;

create table command.priorities_snapshots (
  client_key text primary key references command.client_organizations (client_key),
  store_version integer not null check (store_version > 0),
  focus_key text not null check (focus_key ~ '^(brand|category:[A-Za-z0-9_ &/-]{1,80})$'),
  plan jsonb not null check (jsonb_typeof(plan) = 'object' and octet_length(plan::text) <= 5242880),
  ai_inputs_gzip text check (ai_inputs_gzip is null or octet_length(ai_inputs_gzip) <= 52428800),
  source_run_id text,
  built_at timestamptz not null default now(),
  ai_built_at timestamptz,
  build_ms integer check (build_ms is null or build_ms >= 0)
);

comment on table command.priorities_snapshots is
  'The saved Priorities list per client, built by the dashboard plan code (lib/priorities/refresh.ts) on AI-run publish and hourly. Read by staff and the client''s own logins (command.can_read_client_key).';
comment on column command.priorities_snapshots.ai_inputs_gzip is
  'Gzipped JSON (base64) of the AI inputs the hourly list rebuild reuses. Server only.';

alter table command.priorities_snapshots enable row level security;

revoke all on table command.priorities_snapshots from public, anon, authenticated;
grant select (client_key, store_version, focus_key, plan, source_run_id, built_at, ai_built_at)
  on table command.priorities_snapshots to authenticated;
grant select, insert, update, delete on table command.priorities_snapshots to service_role;

create policy client_read on command.priorities_snapshots
  for select to authenticated
  using (command.can_read_client_key(client_key));

commit;

notify pgrst, 'reload schema';
