-- Core data fixes (Phase 4b/5): item condition, retailer lists, and R-15 price-match searches and results in core,
-- so the core_read retail views stop reading legacy tables (docs/core-migration.md, "Gaps found").
--
-- ADDITIVE (approved by Brian Watson, 9 Dec 2026, as one of the core data fixes). Changes:
--   1. core.price_observation gets a nullable column `condition` (the store's item condition: "new", "Brand New"...).
--      Backfilled from command.retail_price_observations and ledlenser_private.retail_price_observations: only
--      R-15 price-search rows carry a condition (197 rows on 9 Dec), so this fills the new column on those
--      existing core rows; no other column or row changes.
--   2. New table core.retailer (each tenant's retailer list: slug, display name, domains, MAP channel, active,
--      sort order), backfilled from command.retailers (Fender) and ledlenser.retailers (Ledlenser).
--      core.record_retailers(client) copies the client's legacy list again (adds new slugs, refreshes changed ones,
--      marks slugs no longer listed inactive). The legacy lists change only by migration: a migration that edits
--      one ends with `select core.record_retailers('<client>');`. No trigger on the legacy tables.
--   3. New tables core.price_match_check (one row per R-15 search) and core.price_match_result (one row per kept
--      match, pointing at the core.price_observation row of the store price, not a legacy observation id), and
--      core.record_price_matches(client, run id): copies that R-15 run's searches and results from the client's
--      legacy tables (all runs when run id is null), first sending any of the run's price-search observations that
--      core lacks through core.record_retail_checks. Re-runnable: rows already copied (by legacy id) are skipped.
--      The R-15 wrench calls core.record_retail_checks for its price-search rows and then this function, after its
--      legacy writes. All existing searches and results are copied here.
--   4. core.retail_channel(tenant, retailer, domain): the channel mapping record_retail_checks uses (retailer slug
--      without '-', else the tenant's retailer whose domain matches, else the domain), now read from the tenant's
--      own core.retailer list instead of command.retailers (same result for every existing row: no Ledlenser row
--      without a retailer has a domain on Fender's list).
--   5. create or replace core.record_retail_checks (same signature): stores `condition`; a row counts as already in
--      core only when listing, channel, time, URL, price, seller and title all match (two price-search offers on
--      one store can share listing, channel and time; the old rule dropped the second).
--   6. create or replace core_read.canvas_retailers, _retail_check (condition now from core),
--      canvas_price_match_checks and canvas_price_matches: read core only (no legacy table). check_id stays the
--      legacy search id (core.price_match_check.legacy_id) so the column keeps its type and value.
--
-- Applied to prod 9 Dec 2026 15:50 UTC by Claude for Brian Watson (version 20261209155021; shorter header in the
-- applied text). Backfill results: Fender 5 retailers, 163 searches, 192 results, 192 conditions; Ledlenser 1, 14,
-- 5, 5 (all equal to legacy).
--
-- Undo (in this order):
--   re-apply the view definitions of canvas_retailers, _retail_check, canvas_price_match_checks and
--     canvas_price_matches from 20261209153645_core_read_retail.sql;
--   re-apply core.record_retail_checks from 20261208193408_core_record_retail_checks.sql;
--   re-save the R-15 wrenches' previous versions;
--   drop function core.record_price_matches(text, text), core.record_retailers(text),
--     core.retail_channel(uuid, text, text);
--   drop table core.price_match_result, core.price_match_check, core.retailer;
--   alter table core.price_observation drop column condition;

-- ===== 1. Item condition =====
alter table core.price_observation add column condition text;
comment on column core.price_observation.condition is
  'Item condition the store states (R-15 price search: "new", or the marketplace''s own value such as "Brand New"). Null when not read.';

-- ===== 2. Retailer lists =====
create table core.retailer (
  tenant_id uuid not null references core.tenant(id),
  slug text not null,
  display_name text not null,
  domains text[] not null default '{}',
  map_channel boolean not null default false,
  active boolean not null default true,
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (tenant_id, slug)
);
comment on table core.retailer is
  'Retailers each tenant watches besides Amazon (slug lowercase with hyphens; price_observation.channel is the slug without hyphens). Copied from the legacy lists by core.record_retailers.';

alter table core.retailer enable row level security;
create policy retailer_read on core.retailer for select to authenticated
  using (tenant_id in (select t.id from core.tenant t where command.can_read_organization(t.org_id)));
revoke all on core.retailer from public, anon, authenticated, service_role;
grant select on core.retailer to authenticated;
grant select, insert, update on core.retailer to service_role;

create or replace function core.record_retailers(p_client text,
  out added integer, out refreshed integer, out deactivated integer)
language plpgsql set search_path = '' as $$
declare
  v_tenant uuid;
begin
  select id into strict v_tenant from core.tenant where client_key = p_client;
  drop table if exists pg_temp._rr;
  create temp table _rr (slug text, display_name text, domains text[], map_channel boolean, active boolean,
                         sort_order integer, created_at timestamptz) on commit drop;
  if p_client = 'fender' then
    insert into _rr select slug, display_name, domains, map_channel, active, sort_order, created_at from command.retailers;
  elsif p_client = 'ledlenser' then
    insert into _rr select slug, display_name, domains, map_channel, active, sort_order, created_at from ledlenser.retailers;
  else
    raise exception 'no legacy retailer list for client %', p_client;
  end if;

  update core.retailer r
     set display_name = x.display_name, domains = x.domains, map_channel = x.map_channel, active = x.active,
         sort_order = x.sort_order, updated_at = now()
    from _rr x
   where r.tenant_id = v_tenant and r.slug = x.slug
     and (r.display_name, r.domains, r.map_channel, r.active, r.sort_order)
         is distinct from (x.display_name, x.domains, x.map_channel, x.active, x.sort_order);
  get diagnostics refreshed = row_count;

  insert into core.retailer (tenant_id, slug, display_name, domains, map_channel, active, sort_order, created_at)
  select v_tenant, x.slug, x.display_name, x.domains, x.map_channel, x.active, x.sort_order, x.created_at
  from _rr x
  where not exists (select 1 from core.retailer r where r.tenant_id = v_tenant and r.slug = x.slug);
  get diagnostics added = row_count;

  update core.retailer r set active = false, updated_at = now()
   where r.tenant_id = v_tenant and r.active and not exists (select 1 from _rr x where x.slug = r.slug);
  get diagnostics deactivated = row_count;
  drop table _rr;
end $$;
revoke all on function core.record_retailers(text) from public, anon, authenticated;
grant execute on function core.record_retailers(text) to service_role;
comment on function core.record_retailers(text) is
  'Copies a client''s legacy retailer list to core.retailer (adds, refreshes, marks removed slugs inactive). Call at the end of any migration that edits command.retailers or ledlenser.retailers.';

select core.record_retailers(client_key) from core.tenant where client_key in ('fender', 'ledlenser');

-- ===== 4. Channel mapping =====
create or replace function core.retail_channel(p_tenant uuid, p_retailer text, p_domain text)
returns text language sql stable set search_path = '' as $$
  select coalesce(replace(nullif(p_retailer, ''), '-', ''),
                  (select replace(x.slug, '-', '') from core.retailer x
                   where x.tenant_id = p_tenant
                     and regexp_replace(lower(p_domain), '^www\.', '') = any(x.domains) order by x.slug limit 1),
                  regexp_replace(lower(p_domain), '^www\.', ''))
$$;
revoke all on function core.retail_channel(uuid, text, text) from public, anon;
grant execute on function core.retail_channel(uuid, text, text) to authenticated, service_role;
comment on function core.retail_channel(uuid, text, text) is
  'price_observation.channel for a retailer check: retailer slug without hyphens, else the tenant''s retailer owning the domain, else the domain.';

-- ===== 1b. Backfill condition on existing core rows (only the new column; matched on every stored field) =====
do $$
declare v_tenant uuid; v_src text; n integer;
begin
  foreach v_src in array array['fender:command.retail_price_observations',
                               'ledlenser:ledlenser_private.retail_price_observations'] loop
    select id into strict v_tenant from core.tenant where client_key = split_part(v_src, ':', 1);
    execute format($q$
      update core.price_observation p set condition = o.condition
      from %s o
      join core.listing l on l.tenant_id = $1 and l.retailer = 'amazon' and l.external_id = o.asin
      where o.condition is not null and p.condition is null and p.tenant_id = $1 and p.listing_id = l.id
        and p.observed_at = o.observed_at and p.channel = core.retail_channel($1, o.retailer, o.domain)
        and p.url is not distinct from o.url and p.price_cents is not distinct from o.item_cents
        and p.store_seller_name is not distinct from o.seller and p.store_title is not distinct from o.title
    $q$, split_part(v_src, ':', 2)) using v_tenant;
    get diagnostics n = row_count;
    raise notice 'condition backfill %: % rows', v_src, n;
  end loop;
end $$;

-- ===== 5. record_retail_checks: condition, and a stricter "already in core" rule =====
create or replace function core.record_retail_checks(p_client text, p_run_key text, p_rows jsonb,
  out received integer, out written integer, out already integer, out unlisted integer)
language plpgsql set search_path = '' as $$
declare
  v_tenant uuid;
  v_run uuid;
  v_key text;
begin
  select id into strict v_tenant from core.tenant where client_key = p_client;
  if p_run_key is null or p_run_key = '' then raise exception 'run key required'; end if;
  v_key := coalesce(case p_client when 'fender' then 'command.retail_price_observations'
                                  when 'ledlenser' then 'ledlenser_private.retail_price_observations' end,
                    'retail_price_observations') || ':' || p_run_key;

  drop table if exists pg_temp._rrc;
  create temp table _rrc on commit drop as
  select l.id as listing_id, r->>'asin' as asin,
         (r->>'observed_at')::timestamptz as observed_at,
         core.retail_channel(v_tenant, r->>'retailer', r->>'domain') as channel,
         nullif(r->>'status', '') as status,
         (nullif(r->>'item_cents', ''))::numeric::integer as item_cents,
         (nullif(r->>'shipping_cents', ''))::numeric::integer as shipping_cents,
         (nullif(r->>'msrp_cents', ''))::numeric::integer as msrp_cents,
         nullif(r->>'url', '') as url, nullif(r->>'title', '') as title, nullif(r->>'seller', '') as seller,
         nullif(r->>'condition', '') as condition,
         (nullif(r->>'match_confidence', ''))::numeric(4,3) as match_confidence,
         coalesce(nullif(r->>'collector', ''), nullif(r->>'source', '')) as source
  from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) r
  left join core.listing l on l.tenant_id = v_tenant and l.retailer = 'amazon' and l.external_id = r->>'asin';

  if exists (select 1 from _rrc where observed_at is null or channel is null) then
    raise exception 'every row needs observed_at and a retailer or domain';
  end if;

  received := (select count(*) from _rrc);
  unlisted := (select count(*) from _rrc where listing_id is null);
  delete from _rrc where listing_id is null;
  delete from _rrc c where exists (select 1 from core.price_observation p
    where p.listing_id = c.listing_id and p.channel = c.channel and p.observed_at = c.observed_at
      and p.url is not distinct from c.url and p.price_cents is not distinct from c.item_cents
      and p.store_seller_name is not distinct from c.seller and p.store_title is not distinct from c.title);
  already := received - unlisted - (select count(*) from _rrc)::integer;

  if not exists (select 1 from _rrc) then
    written := 0; drop table _rrc; return;
  end if;

  -- One reading_run per collector run, even when calls overlap.
  perform pg_advisory_xact_lock(hashtext('core.record_retail_checks:' || p_client || ':' || p_run_key));
  select id into v_run from core.reading_run
  where tenant_id = v_tenant and source = 'retail_price_check' and legacy_run_key = v_key
  order by started_at limit 1;
  if v_run is null then
    insert into core.reading_run (tenant_id, source, workflow_name, trigger_type, started_at, status, legacy_run_key,
                                  rows_read, detail)
    values (v_tenant, 'retail_price_check', (select min(source) from _rrc), 'collector',
            coalesce((select min(observed_at) from _rrc), now()), 'running', v_key, 0,
            jsonb_build_object('phase', '4', 'legacy_run_id', p_run_key))
    returning id into v_run;
  end if;

  insert into core.price_observation (tenant_id, listing_id, reading_run_id, observed_at, channel, match_status,
    price_cents, shipping_cents, msrp_cents, url, store_title, store_seller_name, match_confidence, source, condition)
  select v_tenant, c.listing_id, v_run, c.observed_at, c.channel, c.status, c.item_cents, c.shipping_cents,
         c.msrp_cents, c.url, c.title, c.seller, c.match_confidence, c.source, c.condition
  from _rrc c;
  get diagnostics written = row_count;

  update core.reading_run
     set rows_read = coalesce(rows_read, 0) + received, finished_at = now(), status = 'completed'
   where id = v_run;
  drop table _rrc;
end $$;

revoke all on function core.record_retail_checks(text, text, jsonb) from public, anon, authenticated;
grant execute on function core.record_retail_checks(text, text, jsonb) to service_role;
comment on function core.record_retail_checks(text, text, jsonb) is
  'Phase 4: retailer checkers and the R-15 price search write their checks to core (same rows as the legacy retail_price_observations insert, condition included). Skips rows already in core.';

-- ===== 3. Price-match searches and results =====
create table core.price_match_check (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references core.tenant(id),
  listing_id uuid not null references core.listing(id),
  reading_run_id uuid references core.reading_run(id),
  searched_at timestamptz not null,
  run_id text,
  collector text,
  benchmark_cents integer not null,
  provider text not null,
  query_type text not null,
  query text,
  status text not null,
  result_count integer,
  exact_count integer,
  kept_count integer,
  different_count integer,
  error text,
  legacy_id bigint,
  unique (tenant_id, legacy_id)
);
create index price_match_check_listing on core.price_match_check (listing_id, searched_at desc);
create index price_match_check_run on core.price_match_check (reading_run_id);
comment on table core.price_match_check is
  'R-15: one row per price-match search for a withheld Amazon listing (benchmark = the competitive price threshold at search time). legacy_id is the legacy price_match_checks id. Append-only.';

create table core.price_match_result (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references core.tenant(id),
  check_id uuid not null references core.price_match_check(id),
  price_observation_id uuid not null,
  price_observed_at timestamptz not null,
  match_kind text not null,
  verdict text not null,
  verdict_reason text,
  verdict_by text not null,
  confidence numeric(4,3),
  created_at timestamptz not null default now(),
  legacy_id bigint,
  unique (tenant_id, legacy_id),
  foreign key (price_observation_id, price_observed_at) references core.price_observation (id, observed_at)
);
create index price_match_result_check on core.price_match_result (check_id);
create index price_match_result_observation on core.price_match_result (price_observation_id, price_observed_at);
comment on table core.price_match_result is
  'R-15: one row per kept match of a search (same or unsure; "different" is dropped), pointing at the store price in core.price_observation. legacy_id is the legacy price_match_results id. Append-only.';

do $$
declare t text;
begin
  foreach t in array array['price_match_check', 'price_match_result'] loop
    execute format('alter table core.%I enable row level security', t);
    execute format($p$create policy %I on core.%I for select to authenticated
      using (tenant_id in (select t.id from core.tenant t where command.can_read_organization(t.org_id)))$p$,
      t || '_read', t);
    execute format('revoke all on core.%I from public, anon, authenticated, service_role', t);
    execute format('grant select on core.%I to authenticated', t);
    execute format('grant select, insert on core.%I to service_role', t);
  end loop;
end $$;

create or replace function core.record_price_matches(p_client text, p_run_id text default null,
  out checks_read integer, out checks_written integer, out results_read integer, out results_written integer,
  out observations_written integer, out unlisted integer, out unmatched integer)
language plpgsql set search_path = '' as $$
declare
  v_tenant uuid;
  v_checks text; v_results text; v_obs text;
  k record; r record;
begin
  select id into strict v_tenant from core.tenant where client_key = p_client;
  if p_client = 'fender' then
    v_checks := 'command.price_match_checks'; v_results := 'command.price_match_results';
    v_obs := 'command.retail_price_observations';
  elsif p_client = 'ledlenser' then
    v_checks := 'ledlenser_private.price_match_checks'; v_results := 'ledlenser_private.price_match_results';
    v_obs := 'ledlenser_private.retail_price_observations';
  else
    raise exception 'no legacy price-match tables for client %', p_client;
  end if;
  perform pg_advisory_xact_lock(hashtext('core.record_price_matches:' || p_client));

  -- Searches of the run (every run when p_run_id is null).
  drop table if exists pg_temp._pmc;
  execute format($q$
    create temp table _pmc on commit drop as
    select x.*, l.id as listing_id from %s x
    left join core.listing l on l.tenant_id = $1 and l.retailer = 'amazon' and l.external_id = x.asin
    where $2::text is null or x.run_id = $2
  $q$, v_checks) using v_tenant, p_run_id;
  checks_read := (select count(*) from _pmc);
  unlisted := (select count(*) from _pmc where listing_id is null);
  delete from _pmc c where c.listing_id is null
    or exists (select 1 from core.price_match_check p where p.tenant_id = v_tenant and p.legacy_id = c.id);

  -- One reading_run per R-15 run.
  insert into core.reading_run (tenant_id, source, workflow_name, trigger_type, started_at, finished_at, status,
                                legacy_run_key, rows_read, detail)
  select v_tenant, 'price_match_search', min(c.collector), 'collector', min(c.searched_at), max(c.searched_at),
         'completed', v_checks || ':' || c.run_id, count(*), jsonb_build_object('legacy_run_id', c.run_id)
  from _pmc c
  where c.run_id is not null
    and not exists (select 1 from core.reading_run rr where rr.tenant_id = v_tenant
                    and rr.source = 'price_match_search' and rr.legacy_run_key = v_checks || ':' || c.run_id)
  group by c.run_id;

  insert into core.price_match_check (tenant_id, listing_id, reading_run_id, searched_at, run_id, collector,
    benchmark_cents, provider, query_type, query, status, result_count, exact_count, kept_count, different_count,
    error, legacy_id)
  select v_tenant, c.listing_id,
         (select rr.id from core.reading_run rr where rr.tenant_id = v_tenant and rr.source = 'price_match_search'
            and rr.legacy_run_key = v_checks || ':' || c.run_id order by rr.started_at limit 1),
         c.searched_at, c.run_id, c.collector, c.benchmark_cents, c.provider, c.query_type, c.query, c.status,
         c.result_count, c.exact_count, c.kept_count, c.different_count, c.error, c.id
  from _pmc c;
  get diagnostics checks_written = row_count;

  -- Results of the run's searches (also of searches copied earlier) not yet in core, with their observations.
  drop table if exists pg_temp._pmr;
  execute format($q$
    create temp table _pmr on commit drop as
    select x.id as legacy_id, x.match_kind, x.verdict, x.verdict_reason, x.verdict_by, x.confidence, x.created_at,
           pc.id as check_id, to_jsonb(o) as obs, o.run_id as obs_run_id, o.observed_at,
           l.id as listing_id, core.retail_channel($1, o.retailer, o.domain) as channel,
           o.url, o.item_cents, o.seller, o.title, null::uuid as price_observation_id
    from %s x
    join %s c on c.id = x.check_id
    join core.price_match_check pc on pc.tenant_id = $1 and pc.legacy_id = c.id
    join %s o on o.id = x.observation_id
    left join core.listing l on l.tenant_id = $1 and l.retailer = 'amazon' and l.external_id = o.asin
    where ($2::text is null or c.run_id = $2)
      and not exists (select 1 from core.price_match_result p where p.tenant_id = $1 and p.legacy_id = x.id)
  $q$, v_results, v_checks, v_obs) using v_tenant, p_run_id;
  results_read := (select count(*) from _pmr);

  -- Observations core lacks go through record_retail_checks (it skips the ones already there).
  observations_written := 0;
  for k in select coalesce(nullif(obs_run_id, ''), 'day:' || (observed_at at time zone 'UTC')::date) as run_key,
                  jsonb_agg(obs) as rows
           from _pmr where listing_id is not null group by 1 loop
    select * into r from core.record_retail_checks(p_client, k.run_key, k.rows);
    observations_written := observations_written + r.written;
  end loop;

  update _pmr m set price_observation_id = (
    select p.id from core.price_observation p
    where p.tenant_id = v_tenant and p.listing_id = m.listing_id and p.channel = m.channel
      and p.observed_at = m.observed_at and p.url is not distinct from m.url
      and p.price_cents is not distinct from m.item_cents and p.store_seller_name is not distinct from m.seller
      and p.store_title is not distinct from m.title
    order by p.id limit 1);
  unmatched := (select count(*) from _pmr where price_observation_id is null);

  insert into core.price_match_result (tenant_id, check_id, price_observation_id, price_observed_at, match_kind,
    verdict, verdict_reason, verdict_by, confidence, created_at, legacy_id)
  select v_tenant, m.check_id, m.price_observation_id, m.observed_at, m.match_kind, m.verdict, m.verdict_reason,
         m.verdict_by, m.confidence, m.created_at, m.legacy_id
  from _pmr m where m.price_observation_id is not null;
  get diagnostics results_written = row_count;

  drop table _pmc; drop table _pmr;
end $$;
revoke all on function core.record_price_matches(text, text) from public, anon, authenticated;
grant execute on function core.record_price_matches(text, text) to service_role;
comment on function core.record_price_matches(text, text) is
  'R-15: copies a price-match run''s searches and kept matches (all runs when run id is null) from the client''s legacy tables to core, sending missing store prices through record_retail_checks first. Skips rows already copied.';

-- Backfill every existing search and result.
select core.record_price_matches(client_key) from core.tenant where client_key in ('fender', 'ledlenser');

-- ===== 6. core_read views: core only =====
create or replace view core_read.canvas_retailers with (security_invoker = true) as
select t.client_key, r.slug, r.display_name, r.domains, r.map_channel, r.active, r.sort_order
from core.retailer r join core.tenant t on t.id = r.tenant_id;
comment on view core_read.canvas_retailers is 'Phase 5: retailers each client watches (core.retailer).';

create or replace view core_read._retail_check with (security_invoker = true) as
select p.tenant_id, t.client_key, p.id, p.listing_id, l.external_id::varchar(12) as asin, r.slug as retailer,
       coalesce(lower(regexp_replace(substring(p.url from '^https?://([^/?#]+)'), '^www\.', '')), r.domains[1],
                p.channel) as domain,
       p.observed_at, rr.detail->>'legacy_run_id' as run_id, p.source as collector, p.match_status as status,
       p.price_cents as item_cents, p.shipping_cents, p.msrp_cents, p.url, p.store_title as title,
       p.store_seller_name as seller, p.condition, p.match_confidence,
       case when p.source ~ 'price_search' then 'price_search'
            when p.source ~ 'backfill' then 'backfill'
            else 'retailer_checker' end as source
from core.price_observation p
join core.reading_run rr on rr.id = p.reading_run_id and rr.source = 'retail_price_check'
join core.tenant t on t.id = p.tenant_id
join core.listing l on l.id = p.listing_id
left join core.retailer r on r.tenant_id = p.tenant_id and replace(r.slug, '-', '') = p.channel;

create or replace view core_read.canvas_price_match_checks with (security_invoker = true) as
with searches as (
  select t.client_key, x.id as core_id, x.legacy_id as id, l.external_id::varchar(12) as asin, x.listing_id,
         x.searched_at, x.benchmark_cents, x.provider, x.query_type, x.status, x.result_count, x.exact_count,
         x.kept_count, x.different_count
  from core.price_match_check x
  join core.tenant t on t.id = x.tenant_id
  join core.listing l on l.id = x.listing_id
), latest as (
  select distinct on (s.client_key, s.asin) s.* from searches s where s.status = 'searched'
  order by s.client_key, s.asin, s.searched_at desc, s.id desc
), attempts as (
  select distinct on (s.client_key, s.asin) s.client_key, s.asin, s.listing_id, s.searched_at as last_attempt_at,
         s.status as last_attempt_status
  from searches s order by s.client_key, s.asin, s.searched_at desc, s.id desc
)
select a.client_key, a.asin, l.id as check_id, l.searched_at, a.last_attempt_at, a.last_attempt_status,
       l.benchmark_cents as search_benchmark_cents, b.competitive_price_threshold_cents as current_benchmark_cents,
       coalesce(l.benchmark_cents is distinct from b.competitive_price_threshold_cents, false) and l.id is not null
         as benchmark_changed,
       l.provider, l.query_type, l.result_count, l.exact_count, l.kept_count, l.different_count
from attempts a
left join latest l on l.client_key = a.client_key and l.asin::text = a.asin::text
left join core_read._latest_offer b on b.listing_id = a.listing_id;
comment on view core_read.canvas_price_match_checks is
  'Phase 5: latest completed R-15 search per listing and the last attempt (core.price_match_check). check_id is the legacy search id.';

create or replace view core_read.canvas_price_matches with (security_invoker = true) as
select c.client_key, c.asin, c.check_id, c.searched_at, c.search_benchmark_cents, c.current_benchmark_cents,
       c.benchmark_changed, o.retailer, rt.display_name as retailer_name, o.domain, o.url, o.title, o.seller,
       o.item_cents, o.shipping_cents,
       case when o.shipping_cents is not null then o.item_cents + o.shipping_cents end as landed_cents,
       x.match_kind, x.verdict, x.verdict_reason, x.verdict_by, x.confidence, o.observed_at
from core_read.canvas_price_match_checks c
join core.tenant t on t.client_key = c.client_key
join core.price_match_check pc on pc.tenant_id = t.id and pc.legacy_id = c.check_id
join core.price_match_result x on x.check_id = pc.id
join core_read._retail_check o on o.id = x.price_observation_id and o.observed_at = x.price_observed_at
left join core.retailer rt on rt.tenant_id = t.id and rt.slug = o.retailer;
comment on view core_read.canvas_price_matches is
  'Phase 5: kept R-15 matches of each listing''s latest search, with the store price from core.price_observation.';

do $$
declare v text;
begin
  foreach v in array array['canvas_retailers', '_retail_check', 'canvas_price_match_checks', 'canvas_price_matches'] loop
    execute format('revoke all on core_read.%I from public, anon', v);
    execute format('grant select on core_read.%I to authenticated, service_role', v);
  end loop;
end $$;
