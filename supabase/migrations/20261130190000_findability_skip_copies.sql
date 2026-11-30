-- D-09: the Fender Findability skip table on the sandbox, mirror and claude COPIES.
--
-- STATUS: NOT APPLIED. ADDITIVE. Brian Watson applies it on the three copies.
-- Target: the sandbox, mirror and claude Supabase copies that fender_findability_recheck (Toolbelt wrench
-- ac814a8b) mirrors its writes to. Production already has this table from
-- 20261130160000_findability_unchecked_reasons.sql. Every statement here is "if not exists", so running it
-- on production by mistake changes nothing.
--
-- Why: fmic_sandbox_drift_check compares every table in the command schema between production and the
-- copies, and the wrench's write() mirrors each insert. Without this table on a copy, the drift check
-- reports it and each mirrored skip insert lands in command.fmic_dual_write_errors.
-- See docs/toolbelt/d09-skip-logging.md.
--
-- Same columns, check, index, RLS and grants as production. The client_read policy is created only where
-- command.can_read_client_key exists.
--
-- Check after applying, on each copy:
--   select count(*) from command.fmic_spec_findability_skip;   -- 0 before the v5 wrench runs
--
-- Undo, on each copy:
--   drop table if exists command.fmic_spec_findability_skip;

begin;

create table if not exists command.fmic_spec_findability_skip (
  id bigint generated always as identity primary key,
  asin varchar not null,
  skipped_at timestamptz not null default now(),
  reason text not null check (reason ~ '^[a-z][a-z0-9_]*$'),
  detail text,
  collector_version text not null
);
create index if not exists fmic_spec_findability_skip_asin_at
  on command.fmic_spec_findability_skip (asin, skipped_at desc);
comment on table command.fmic_spec_findability_skip is
  'D-09: one row each time the Findability collector skips a listing without saving an attempt. reason is a code (batch_aborted, time_budget, no_identifier, out_of_scope, site_blocked).';
alter table command.fmic_spec_findability_skip enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'command' and tablename = 'fmic_spec_findability_skip'
                 and policyname = 'fmic_spec_findability_skip_service_all')
     and exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'create policy fmic_spec_findability_skip_service_all on command.fmic_spec_findability_skip
             for all to service_role using (true) with check (true)';
    execute 'grant all on command.fmic_spec_findability_skip to service_role';
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'command' and tablename = 'fmic_spec_findability_skip'
                 and policyname = 'client_read')
     and exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname = 'command' and p.proname = 'can_read_client_key')
     and exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'create policy client_read on command.fmic_spec_findability_skip
             for select to authenticated using ((select command.can_read_client_key(''fender''::text)))';
    execute 'grant select on command.fmic_spec_findability_skip to authenticated';
  end if;
end $$;

commit;
