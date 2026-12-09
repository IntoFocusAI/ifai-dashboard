-- Core migration Phase 1 (20261208160050) and Phase 2 (20261208161211): the core schema is closed
-- to anon, every core table (partitions included) has row-level security, backend-only tables are
-- closed to signed-in users, and tenant rows are seen only by their own organization's members and
-- by IntoFocus staff. Accounts come from fixtures/40_command_accounts.sql and 90_test_accounts.sql:
-- org A is "fender", org B is "ledlenser". Rolled back at the end.
\set ON_ERROR_STOP 1
begin;

create temporary table actor (who text primary key, role text, uid uuid);
insert into actor values
  ('anon', 'anon', null),
  ('a_admin', 'authenticated', '00000000-0000-0000-0000-0000000000a1'),
  ('a_member', 'authenticated', '00000000-0000-0000-0000-0000000000a2'),
  ('a_removed', 'authenticated', '00000000-0000-0000-0000-0000000000a3'),
  ('b_admin', 'authenticated', '00000000-0000-0000-0000-0000000000b1'),
  ('staff', 'authenticated', '00000000-0000-0000-0000-0000000000c1'),
  ('no_account', 'authenticated', '00000000-0000-0000-0000-0000000000d1');
grant select on actor to anon, authenticated;

create function pg_temp.query_as(p_who text, p_sql text) returns text
language plpgsql as $$
declare v text; a record;
begin
  select * into a from pg_temp.actor where who = p_who;
  perform set_config('request.jwt.claims',
    jsonb_build_object('role', a.role, 'sub', coalesce(a.uid::text, ''))::text, true);
  set session authorization authenticator;
  execute format('set role %I', a.role);
  begin
    execute p_sql into v;
  exception when insufficient_privilege then v := null;
  end;
  reset role;
  reset session authorization;
  return v;
end $$;

-- Both tenants exist (Phase 2 copies them from command.client_organizations).
do $$
begin
  if (select count(*) from core.tenant where client_key in ('fender', 'ledlenser')) <> 2 then
    raise exception 'expected fender and ledlenser tenants, got %', (select string_agg(client_key, ',') from core.tenant);
  end if;
end $$;

-- One made-up listing, product, run and observation per tenant, so every check has rows to see.
insert into core.listing (tenant_id, retailer, external_id, title)
select id, 'amazon', 'TEST-' || client_key, 'test listing' from core.tenant where client_key in ('fender', 'ledlenser');
insert into core.product (tenant_id, sku) select id, 'TEST-' || client_key from core.tenant where client_key in ('fender', 'ledlenser');
insert into core.price_observation (tenant_id, listing_id, observed_at, channel, price_cents)
select l.tenant_id, l.id, now(), 'buybox', 1000 from core.listing l where l.external_id like 'TEST-%';
insert into core.seller (marketplace, seller_key) values ('amazon', 'TESTSELLER') on conflict do nothing;

-- Every core and migration table has RLS on, partitions included.
do $$
declare bad text;
begin
  select string_agg(n.nspname || '.' || c.relname, ', ') into bad
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname in ('core', 'migration') and c.relkind in ('r', 'p') and not c.relrowsecurity;
  if bad is not null then raise exception 'RLS off: %', bad; end if;
  -- No grant to anon anywhere in core or migration, and no schema usage.
  if has_schema_privilege('anon', 'core', 'usage') or has_schema_privilege('anon', 'migration', 'usage') then
    raise exception 'anon has usage on core or migration';
  end if;
  select string_agg(table_schema || '.' || table_name || ':' || privilege_type, ', ') into bad
  from information_schema.role_table_grants
  where table_schema in ('core', 'migration') and grantee in ('anon', 'PUBLIC');
  if bad is not null then raise exception 'anon or PUBLIC grants: %', bad; end if;
  -- Partitions are not readable directly.
  select string_agg(table_name, ', ') into bad
  from information_schema.role_table_grants
  where table_schema = 'core' and grantee in ('authenticated', 'service_role')
    and table_name ~ '_(\d{6}|default)$';
  if bad is not null then raise exception 'direct grants on partitions: %', bad; end if;
  -- Observation tables are append-only for service_role.
  if has_table_privilege('service_role', 'core.price_observation', 'update')
     or has_table_privilege('service_role', 'core.price_observation', 'delete') then
    raise exception 'service_role can update or delete observations';
  end if;
  -- Partitions exist for 13 months back and 6 ahead.
  if to_regclass('core.price_observation_202511') is null or to_regclass('core.price_observation_202706') is null
     or to_regclass('core.content_snapshot_default') is null then
    raise exception 'expected monthly partitions are missing';
  end if;
end $$;

-- Who sees what.
do $$
declare
  r record;
  got text;
  fender uuid := (select id from core.tenant where client_key = 'fender');
  ledlenser uuid := (select id from core.tenant where client_key = 'ledlenser');
  q_tenants text := 'select coalesce(string_agg(client_key, '','' order by client_key), '''') from core.tenant';
  q_listings text := 'select coalesce(string_agg(external_id, '','' order by external_id), '''') from core.listing where external_id like ''TEST-%''';
  q_prices text := 'select count(*)::text from core.price_observation where listing_id in (select id from core.listing where external_id like ''TEST-%'')';
begin
  for r in select * from (values
      ('anon', null, null, null),
      ('a_admin', 'fender', 'TEST-fender', '1'),
      ('a_member', 'fender', 'TEST-fender', '1'),
      ('a_removed', '', '', '0'),
      ('b_admin', 'ledlenser', 'TEST-ledlenser', '1'),
      ('staff', 'fender,ledlenser', 'TEST-fender,TEST-ledlenser', '2'),
      ('no_account', '', '', '0')) v(who, tenants, listings, prices) loop
    got := pg_temp.query_as(r.who, q_tenants);
    if got is distinct from r.tenants then raise exception '% tenants: expected %, got %', r.who, r.tenants, got; end if;
    got := pg_temp.query_as(r.who, q_listings);
    if got is distinct from r.listings then raise exception '% listings: expected %, got %', r.who, r.listings, got; end if;
    got := pg_temp.query_as(r.who, q_prices);
    if got is distinct from r.prices then raise exception '% price rows: expected %, got %', r.who, r.prices, got; end if;
  end loop;
  -- Backend-only tables are refused to signed-in users, staff included.
  foreach got in array array['core.member_scope', 'migration.crosswalk', 'migration.backfill_check',
                             'core.price_observation_' || to_char(now(), 'YYYYMM')] loop
    if pg_temp.query_as('staff', format('select count(*)::text from %s', got)) is not null then
      raise exception 'staff can read backend-only %', got;
    end if;
  end loop;
  -- core.seller is shared marketplace data (20261209155410): every signed-in user reads it, anon does not.
  if pg_temp.query_as('no_account', 'select count(*)::text from core.seller') is null then
    raise exception 'signed-in user cannot read core.seller';
  end if;
  if pg_temp.query_as('anon', 'select count(*)::text from core.seller') is not null then
    raise exception 'anon can read core.seller';
  end if;
  -- Signed-in users cannot write.
  if pg_temp.query_as('staff', format('insert into core.listing (tenant_id, retailer, external_id) values (%L, ''amazon'', ''X'') returning 1', fender)) is not null then
    raise exception 'staff could insert into core.listing';
  end if;
end $$;

-- Phase 2 is re-runnable: running the backfill again adds nothing.
create temporary table _before as
select 'tenant' t, count(*) n from core.tenant union all select 'product', count(*) from core.product
union all select 'listing', count(*) from core.listing union all select 'rule', count(*) from core.product_price_rule
union all select 'seller_auth', count(*) from core.seller_auth union all select 'crosswalk', count(*) from migration.crosswalk
union all select 'prompt_revision', count(*) from core.prompt_revision;
\ir ../migrations/20261208161211_core_reference_backfill.sql
do $$
declare bad text;
begin
  select string_agg(b.t || ' ' || b.n || '->' || a.n, ', ') into bad
  from _before b join (
    select 'tenant' t, count(*) n from core.tenant union all select 'product', count(*) from core.product
    union all select 'listing', count(*) from core.listing union all select 'rule', count(*) from core.product_price_rule
    union all select 'seller_auth', count(*) from core.seller_auth union all select 'crosswalk', count(*) from migration.crosswalk
    union all select 'prompt_revision', count(*) from core.prompt_revision) a using (t)
  where a.n <> b.n;
  if bad is not null then raise exception 'second backfill run added rows: %', bad; end if;
end $$;

rollback;
