-- Core multi-tenant migration, Phase 1: the empty `core` schema (docs/core-migration.md).
--
-- ADDITIVE ONLY. Creates two new schemas (`core`, `migration`), their tables, indexes, row-level
-- security policies, monthly partitions for the observation series, one helper function and one
-- pg_cron job that adds future partitions. No existing table, view, function, grant or row changes.
-- Nothing reads or writes these tables yet: the dashboard and every collector still use
-- command.*, ledlenser.* and sandbox.*. Phase 2 (20261208171000_core_reference_backfill.sql) copies
-- reference data in; observations stay empty until Phase 3.
--
-- Design (plan §3, with the decisions in docs/core-migration.md):
--   * One schema for every client. `tenant_id` on every client table; no brand-named columns.
--     Product-type specifics (lumens, pickups, IP rating) live in `attributes jsonb`.
--   * D1: a tenant is a client organization in command.organizations (the dashboard login model).
--   * D3: observation tables are partitioned by month on observed_at (13 months kept raw later).
--   * Channels are rows (`channel` = buybox, walmart, musiciansfriend, ...), never column prefixes.
--   * Every observation points at the reading_run that produced it.
--   * MAP leakage is never stored: it is price minus the product_price_rule in force.
--
-- Access:
--   * anon: nothing (no schema usage, no table grants).
--   * authenticated: SELECT on tenant data, limited by RLS to tenants whose organization the
--     caller can read (command.can_read_organization: IntoFocus staff see every client, members
--     see their own). member_scope, seller, migration.* are backend-only.
--   * service_role: reads, inserts, and updates reference tables; observation tables are
--     insert-only (append-only). No DELETE or TRUNCATE for anyone but the owner.
--
-- Check after applying:
--   select relkind, count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
--     where n.nspname = 'core' and relkind in ('r','p') group by 1;   -- p 5 (series parents), r 126 (21 tables + 105 partitions)
--   select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
--     where n.nspname = 'core' and c.relkind in ('r','p') and not c.relrowsecurity;  -- no rows
--   set role anon; select * from core.tenant;                                      -- permission denied
--   select * from cron.job where jobname = 'core_month_partitions';               -- one row
--
-- Applied: 8 Dec 2026 ~16:01 UTC by Claude for Brian Watson, via Toolbelt apply_migration (recorded as version
-- 20261208160050; the file is named with it). Checked after applying: p 5, r 126, RLS off on none, no anon or
-- PUBLIC grants, no direct grants on partitions, cron job core_month_partitions active.
--
-- Undo (nothing else depends on these objects):
--   select cron.unschedule('core_month_partitions');
--   drop schema if exists migration cascade;
--   drop schema if exists core cascade;
--   notify pgrst, 'reload schema';

create schema if not exists core;
create schema if not exists migration;
comment on schema core is 'Multi-tenant product data: one schema for every client, tenant_id on every row (docs/core-migration.md).';
comment on schema migration is 'Core migration bookkeeping: crosswalk from legacy rows to core rows, backfill checks. Backend only.';

revoke all on schema core from public;
revoke all on schema migration from public;
grant usage on schema core to authenticated, service_role;

-- ===== Tenancy =====

create table core.tenant (
  id uuid primary key default gen_random_uuid(),
  client_key text not null unique,
  org_id uuid not null unique references command.organizations(id),
  name text not null,
  legal_name text,
  seller_type text not null check (seller_type in ('brand_led', 'partner_led', 'hybrid')),
  brand_site_domain text,
  client_config jsonb not null default '{}'::jsonb,
  legacy_schema text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table core.tenant is 'One row per client brand. org_id is the client organization in command.organizations (D1). client_config holds the client settings (today also in data/clients/<key>.json, which the app still reads until Phase 5).';
comment on column core.tenant.legacy_schema is 'Where this client''s data lives before the migration (public/command for fender, ledlenser for ledlenser). Informational only.';

create table core.member_scope (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references core.tenant(id),
  user_id uuid not null references auth.users(id),
  scope_kind text not null check (scope_kind in ('all', 'products', 'listings', 'divisions')),
  filter jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  created_by uuid
);
comment on table core.member_scope is 'D2: row scopes below a tenant for external users (for example a dealer who sees only their listings). Not enforced yet: login and permission screens come later. Backend only.';

create table core.competitor_brand (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references core.tenant(id),
  name text not null,
  is_client_brand boolean not null default false,
  match_terms text[] not null default '{}',
  domains text[] not null default '{}',
  created_at timestamptz not null default now()
);
create unique index competitor_brand_tenant_name on core.competitor_brand (tenant_id, lower(name));
comment on table core.competitor_brand is 'Brands an AI answer can pick for a tenant: its own brand family (is_client_brand) and its tracked competitors.';

-- ===== Catalog spine =====

create table core.product (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references core.tenant(id),
  sku text not null,
  title text,
  brand text,
  manufacturer text,
  model_number text,
  division text,
  family text,
  category_path text[] not null default '{}',
  status text,
  description text,
  attributes jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, sku)
);
comment on table core.product is 'The brand''s own products (its catalog or dealer sheet), one row per SKU. Product-type specifics go in attributes.';

create table core.product_identifier (
  tenant_id uuid not null references core.tenant(id),
  kind text not null check (kind in ('sku', 'model_number', 'upc', 'ean', 'gtin', 'mpn')),
  value text not null,
  product_id uuid not null references core.product(id),
  created_at timestamptz not null default now(),
  primary key (tenant_id, kind, value)
);
create index product_identifier_product on core.product_identifier (product_id);
comment on table core.product_identifier is 'Every identifier a product is known by. One value names one product per tenant; a second product claiming the same value is reported in migration.backfill_check instead of stored.';

create table core.product_price_rule (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references core.tenant(id),
  product_id uuid references core.product(id),
  listing_id uuid,
  map_price numeric(12,2),
  msrp numeric(12,2),
  currency text not null default 'USD',
  effective_from date not null,
  effective_to date,
  source text not null,
  supplied_by text,
  loaded_at timestamptz not null default now(),
  check (product_id is not null or listing_id is not null)
);
create index product_price_rule_product on core.product_price_rule (product_id, effective_from desc);
create index product_price_rule_listing on core.product_price_rule (listing_id, effective_from desc);
create index product_price_rule_tenant on core.product_price_rule (tenant_id);
comment on table core.product_price_rule is 'MAP and MSRP by date. Product-level rules come from the brand''s sheet; listing-level rules (listing_id set) are the per-ASIN MAP staff keep today in retail_buybox_map. Leakage is computed from these, never stored.';

-- ===== Listings and sellers =====

create table core.listing (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references core.tenant(id),
  retailer text not null,
  external_id text not null,
  parent_external_id text,
  title text,
  brand text,
  manufacturer text,
  color text,
  category text,
  is_bundle boolean,
  url text,
  first_seen_at timestamptz,
  last_harvested_at timestamptz,
  attributes jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (tenant_id, retailer, external_id)
);
alter table core.product_price_rule
  add constraint product_price_rule_listing_fk foreign key (listing_id) references core.listing(id);
comment on table core.listing is 'A retailer listing a tenant watches. external_id is the retailer''s own id (the ASIN on Amazon). Prices, offers, ranks and content are observations, not columns here.';

create table core.listing_product (
  listing_id uuid not null references core.listing(id),
  product_id uuid not null references core.product(id),
  tenant_id uuid not null references core.tenant(id),
  match_method text not null,
  match_confidence numeric(4,3),
  confirmed_by text,
  created_at timestamptz not null default now(),
  primary key (listing_id, product_id)
);
create index listing_product_product on core.listing_product (product_id);
create index listing_product_tenant on core.listing_product (tenant_id);
comment on table core.listing_product is 'Which product a listing sells. Many-to-many: a bundle maps to several products. match_method says how the match was made (part_number, part_number_core, upc, amazon_model, brand_sku, ...).';

create table core.seller (
  id uuid primary key default gen_random_uuid(),
  marketplace text not null,
  seller_key text not null,
  name text,
  is_marketplace_retail boolean,
  ships_with_marketplace boolean,
  attributes jsonb not null default '{}'::jsonb,
  first_seen_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (marketplace, seller_key)
);
comment on table core.seller is 'Marketplace sellers, shared by every tenant (the same Amazon seller can sell several brands). seller_key is the marketplace''s seller id. Backend only; tenant views expose sellers in Phase 5.';

create table core.seller_auth (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references core.tenant(id),
  seller_id uuid not null references core.seller(id),
  status text not null check (status in ('brand', 'authorized', 'unauthorized')),
  effective_from date not null default current_date,
  effective_to date,
  source text not null,
  supplied_by text,
  loaded_at timestamptz not null default now()
);
create index seller_auth_tenant on core.seller_auth (tenant_id, seller_id);
create index seller_auth_seller on core.seller_auth (seller_id);
comment on table core.seller_auth is 'Which sellers a tenant counts as its own (brand) or as authorized partners, by date (X-40 gap C).';

-- ===== Run lineage =====

create table core.reading_run (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references core.tenant(id),
  source text not null,
  workflow_name text,
  workflow_execution_id text,
  trigger_type text,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running',
  expected_count integer,
  rows_read integer,
  legacy_run_key text,
  detail jsonb not null default '{}'::jsonb
);
create index reading_run_tenant_source on core.reading_run (tenant_id, source, started_at desc);
comment on table core.reading_run is 'One collection run. expected_count keeps "not read" apart from "read, zero found". Every observation carries its run id.';

-- ===== Observation series (partitioned by month on observed_at; D3) =====

create table core.price_observation (
  id uuid not null default gen_random_uuid(),
  tenant_id uuid not null references core.tenant(id),
  listing_id uuid not null references core.listing(id),
  reading_run_id uuid references core.reading_run(id),
  observed_at timestamptz not null,
  channel text not null,
  match_status text,
  price_cents integer,
  shipping_cents integer,
  msrp_cents integer,
  currency text not null default 'USD',
  url text,
  store_title text,
  store_seller_name text,
  match_confidence numeric(4,3),
  source text,
  primary key (id, observed_at)
) partition by range (observed_at);
create index price_observation_listing on core.price_observation (listing_id, channel, observed_at desc);
create index price_observation_tenant on core.price_observation (tenant_id, observed_at desc);
create index price_observation_run on core.price_observation (reading_run_id);
comment on table core.price_observation is 'Every price seen for a listing, one row per channel per reading (Buy Box, new offer, Walmart, Musician''s Friend, dealer...). Append-only.';

create table core.offer_observation (
  id uuid not null default gen_random_uuid(),
  tenant_id uuid not null references core.tenant(id),
  listing_id uuid not null references core.listing(id),
  reading_run_id uuid references core.reading_run(id),
  observed_at timestamptz not null,
  offer_status text,
  featured_offer_withheld boolean,
  offer_price_cents integer,
  shipping_cents integer,
  seller_id uuid references core.seller(id),
  seller_class text,
  ships_with_marketplace boolean,
  offer_count_new integer,
  benchmark_price_cents integer,
  stock_state text,
  detail jsonb not null default '{}'::jsonb,
  primary key (id, observed_at)
) partition by range (observed_at);
create index offer_observation_listing on core.offer_observation (listing_id, observed_at desc);
create index offer_observation_tenant on core.offer_observation (tenant_id, observed_at desc);
create index offer_observation_run on core.offer_observation (reading_run_id);
create index offer_observation_seller on core.offer_observation (seller_id);
comment on table core.offer_observation is 'Featured Offer (Buy Box) state per reading: who holds it, at what price, whether it is withheld. Append-only.';

create table core.rank_rating_observation (
  id uuid not null default gen_random_uuid(),
  tenant_id uuid not null references core.tenant(id),
  listing_id uuid not null references core.listing(id),
  reading_run_id uuid references core.reading_run(id),
  observed_at timestamptz not null,
  sales_rank integer,
  sales_rank_min integer,
  sales_rank_avg integer,
  monthly_sold integer,
  rating numeric(3,2),
  review_count integer,
  source text,
  primary key (id, observed_at)
) partition by range (observed_at);
create index rank_rating_observation_listing on core.rank_rating_observation (listing_id, observed_at desc);
create index rank_rating_observation_tenant on core.rank_rating_observation (tenant_id, observed_at desc);
create index rank_rating_observation_run on core.rank_rating_observation (reading_run_id);
comment on table core.rank_rating_observation is 'Sales rank, units and rating per reading (Keepa daily and catalog harvests). Append-only.';

create table core.spec_observation (
  id uuid not null default gen_random_uuid(),
  tenant_id uuid not null references core.tenant(id),
  listing_id uuid not null references core.listing(id),
  reading_run_id uuid references core.reading_run(id),
  observed_at timestamptz not null,
  surface text not null check (surface in ('amazon', 'brand_site', 'web_page')),
  page_url text,
  page_found boolean,
  fields_expected text[],
  fields_found text[],
  fields jsonb not null default '{}'::jsonb,
  completeness numeric(5,4),
  detail jsonb not null default '{}'::jsonb,
  primary key (id, observed_at)
) partition by range (observed_at);
create index spec_observation_listing on core.spec_observation (listing_id, surface, observed_at desc);
create index spec_observation_tenant on core.spec_observation (tenant_id, observed_at desc);
create index spec_observation_run on core.spec_observation (reading_run_id);
comment on table core.spec_observation is 'Spec completeness per listing per surface (the Amazon listing, the brand''s own page, a web page). Replaces the fender_*/amazon_* column pairs. Append-only.';

create table core.content_snapshot (
  id uuid not null default gen_random_uuid(),
  tenant_id uuid not null references core.tenant(id),
  listing_id uuid not null references core.listing(id),
  reading_run_id uuid references core.reading_run(id),
  observed_at timestamptz not null,
  content_hash text not null,
  title text,
  bullets text[],
  description text,
  image_count integer,
  video_count integer,
  aplus_state text,
  attributes jsonb not null default '{}'::jsonb,
  primary key (id, observed_at)
) partition by range (observed_at);
create index content_snapshot_listing on core.content_snapshot (listing_id, observed_at desc);
create index content_snapshot_tenant on core.content_snapshot (tenant_id, observed_at desc);
comment on table core.content_snapshot is 'Listing content, written only when content_hash changes. Append-only.';

-- ===== AI layer =====

create table core.prompt (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references core.tenant(id),
  prompt_key text not null,
  category text,
  question_type text,
  prompt_kind text,
  probe_mode text,
  probe_slots integer,
  is_active boolean not null default true,
  current_rev integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, prompt_key)
);
comment on table core.prompt is 'A question asked of AI engines for a tenant. The wording lives in prompt_revision, stored once per version.';

create table core.prompt_revision (
  id uuid primary key default gen_random_uuid(),
  prompt_id uuid not null references core.prompt(id),
  tenant_id uuid not null references core.tenant(id),
  rev integer not null,
  prompt_text text not null,
  action text,
  changed text[],
  category text,
  question_type text,
  prompt_kind text,
  probe_mode text,
  probe_slots integer,
  is_active boolean,
  edited_at timestamptz not null default now(),
  edited_by uuid,
  source text,
  unique (prompt_id, rev)
);
create index prompt_revision_tenant on core.prompt_revision (tenant_id);

create table core.llm_run (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references core.tenant(id),
  reading_run_id uuid references core.reading_run(id),
  engine text not null,
  engine_model text,
  started_at timestamptz,
  finished_at timestamptz,
  detail jsonb not null default '{}'::jsonb
);
create index llm_run_tenant on core.llm_run (tenant_id, started_at desc);
create index llm_run_reading_run on core.llm_run (reading_run_id);

create table core.llm_answer (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references core.tenant(id),
  llm_run_id uuid not null references core.llm_run(id),
  prompt_revision_id uuid references core.prompt_revision(id),
  repeat_no integer not null default 1,
  answered_at timestamptz,
  answer_text text,
  outcome text,
  winner_brand_id uuid references core.competitor_brand(id),
  wrong_spec_flag boolean,
  wrong_spec_reason text,
  detail jsonb not null default '{}'::jsonb
);
create index llm_answer_tenant on core.llm_answer (tenant_id, answered_at desc);
create index llm_answer_run on core.llm_answer (llm_run_id);
create index llm_answer_revision on core.llm_answer (prompt_revision_id);
create index llm_answer_winner on core.llm_answer (winner_brand_id);
comment on table core.llm_answer is 'One AI engine answer. Win rate is computed from winner_brand_id, never stored.';

create table core.llm_citation (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references core.tenant(id),
  answer_id uuid not null references core.llm_answer(id),
  position integer,
  url text,
  domain text,
  title text,
  snippet text
);
create index llm_citation_answer on core.llm_citation (answer_id);
create index llm_citation_tenant_domain on core.llm_citation (tenant_id, domain);

create table core.probe_plan (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references core.tenant(id),
  llm_run_id uuid references core.llm_run(id),
  prompt_revision_id uuid references core.prompt_revision(id),
  listing_id uuid references core.listing(id),
  product_id uuid references core.product(id),
  repeat_no integer not null default 1,
  probe_kind text,
  detail jsonb not null default '{}'::jsonb
);
create index probe_plan_tenant on core.probe_plan (tenant_id);
create index probe_plan_run on core.probe_plan (llm_run_id);
create index probe_plan_revision on core.probe_plan (prompt_revision_id);
create index probe_plan_listing on core.probe_plan (listing_id);
create index probe_plan_product on core.probe_plan (product_id);

create table core.remediation (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references core.tenant(id),
  answer_id uuid references core.llm_answer(id),
  note text,
  status text,
  owner text,
  created_at timestamptz not null default now()
);
create index remediation_tenant on core.remediation (tenant_id);
create index remediation_answer on core.remediation (answer_id);

-- ===== Metrics and findings =====

create table core.metric_registry (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references core.tenant(id),
  registry_key text not null,
  registry_code text,
  name text not null,
  meaning text,
  unit text,
  population text,
  formula text,
  source_tables text[],
  owner text,
  confidence text,
  status_rule jsonb,
  notes text,
  unique (tenant_id, registry_key)
);

create table core.metric_value (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references core.tenant(id),
  metric_id uuid not null references core.metric_registry(id),
  reading_run_id uuid references core.reading_run(id),
  computed_at timestamptz not null default now(),
  dimension_name text,
  dimension_value text,
  numeric_value numeric,
  numerator integer,
  denominator integer
);
create index metric_value_metric on core.metric_value (metric_id, computed_at desc);
create index metric_value_tenant on core.metric_value (tenant_id, computed_at desc);
create index metric_value_run on core.metric_value (reading_run_id);

create table core.finding (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references core.tenant(id),
  kind text not null,
  narrative text not null,
  status text not null default 'open',
  reading_run_id uuid references core.reading_run(id),
  created_at timestamptz not null default now()
);
create index finding_tenant on core.finding (tenant_id, created_at desc);
create index finding_run on core.finding (reading_run_id);

-- ===== Migration bookkeeping (backend only) =====

create table migration.crosswalk (
  legacy_schema text not null,
  legacy_table text not null,
  legacy_pk text not null,
  new_table text not null,
  new_id uuid not null,
  tenant_id uuid references core.tenant(id),
  created_at timestamptz not null default now(),
  primary key (legacy_schema, legacy_table, legacy_pk, new_table)
);
create index crosswalk_new on migration.crosswalk (new_table, new_id);
comment on table migration.crosswalk is 'Legacy row -> core row. Makes every backfill re-runnable: a row already in the crosswalk is not copied again.';

create table migration.backfill_check (
  id bigint generated always as identity primary key,
  phase text not null,
  step text not null,
  client_key text,
  legacy_count bigint,
  core_count bigint,
  note text,
  checked_at timestamptz not null default now()
);
comment on table migration.backfill_check is 'Counts recorded by each backfill step: rows in the legacy source, rows in core, and what was skipped and why.';

-- ===== Partitions =====

create function core.ensure_month_partitions(p_from date, p_to date)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  t text;
  m date;
  made integer := 0;
  part text;
begin
  foreach t in array array['price_observation', 'offer_observation', 'rank_rating_observation',
                           'spec_observation', 'content_snapshot'] loop
    m := date_trunc('month', p_from)::date;
    while m < p_to loop
      part := format('%s_%s', t, to_char(m, 'YYYYMM'));
      if to_regclass(format('core.%I', part)) is null then
        execute format('create table core.%I partition of core.%I for values from (%L) to (%L)',
                       part, t, m::timestamptz, (m + interval '1 month')::timestamptz);
        -- Read through the parent only: RLS on, no direct grants.
        execute format('alter table core.%I enable row level security', part);
        execute format('revoke all on core.%I from public, anon, authenticated, service_role', part);
        made := made + 1;
      end if;
      m := (m + interval '1 month')::date;
    end loop;
    if to_regclass(format('core.%I', t || '_default')) is null then
      execute format('create table core.%I partition of core.%I default', t || '_default', t);
      execute format('alter table core.%I enable row level security', t || '_default');
      execute format('revoke all on core.%I from public, anon, authenticated, service_role', t || '_default');
      made := made + 1;
    end if;
  end loop;
  return made;
end $$;
revoke all on function core.ensure_month_partitions(date, date) from public;
comment on function core.ensure_month_partitions(date, date) is 'Creates any missing monthly partitions (and the default partition) for the core observation tables. Run monthly by pg_cron job core_month_partitions. Rows in a *_default partition mean a month was missed.';

-- 13 months back (D3 raw retention) through 6 months ahead.
select core.ensure_month_partitions(date '2025-11-01', date '2027-07-01');

-- Monthly at 00:10 UTC on the 1st. (Skipped where pg_cron is absent, as in the local test cluster.)
do $do$
begin
  if to_regnamespace('cron') is not null then
    perform cron.schedule('core_month_partitions', '10 0 1 * *',
      $$select core.ensure_month_partitions(current_date, (current_date + interval '7 months')::date)$$);
  end if;
end $do$;

-- ===== Row-level security and grants =====

alter table core.tenant enable row level security;
create policy tenant_read on core.tenant for select to authenticated
  using (command.can_read_organization(org_id));

do $$
declare t text;
begin
  -- Tenant data: members of the client's organization and IntoFocus staff read it.
  foreach t in array array['competitor_brand', 'product', 'product_identifier', 'product_price_rule',
    'listing', 'listing_product', 'seller_auth', 'reading_run', 'price_observation',
    'offer_observation', 'rank_rating_observation', 'spec_observation', 'content_snapshot',
    'prompt', 'prompt_revision', 'llm_run', 'llm_answer', 'llm_citation', 'probe_plan',
    'remediation', 'metric_registry', 'metric_value', 'finding'] loop
    execute format('alter table core.%I enable row level security', t);
    execute format($p$create policy %I on core.%I for select to authenticated
      using (tenant_id in (select t.id from core.tenant t where command.can_read_organization(t.org_id)))$p$,
      t || '_read', t);
  end loop;
  -- Backend only: RLS on, no policy, no grant.
  foreach t in array array['member_scope', 'seller'] loop
    execute format('alter table core.%I enable row level security', t);
  end loop;
end $$;
alter table migration.crosswalk enable row level security;
alter table migration.backfill_check enable row level security;

revoke all on all tables in schema core from public, anon, authenticated, service_role;
revoke all on all tables in schema migration from public, anon, authenticated, service_role;

grant select on core.tenant, core.competitor_brand, core.product, core.product_identifier,
  core.product_price_rule, core.listing, core.listing_product, core.seller_auth, core.reading_run,
  core.price_observation, core.offer_observation, core.rank_rating_observation,
  core.spec_observation, core.content_snapshot, core.prompt, core.prompt_revision, core.llm_run,
  core.llm_answer, core.llm_citation, core.probe_plan, core.remediation, core.metric_registry,
  core.metric_value, core.finding
  to authenticated;

-- Collectors (Phase 4) write as service_role: reference tables insert and update, observations insert only.
grant select, insert, update on core.tenant, core.member_scope, core.competitor_brand, core.product,
  core.product_identifier, core.product_price_rule, core.listing, core.listing_product, core.seller,
  core.seller_auth, core.reading_run, core.prompt, core.prompt_revision, core.llm_run,
  core.remediation, core.metric_registry, core.finding
  to service_role;
grant select, insert on core.price_observation, core.offer_observation,
  core.rank_rating_observation, core.spec_observation, core.content_snapshot, core.llm_answer,
  core.llm_citation, core.probe_plan, core.metric_value
  to service_role;

notify pgrst, 'reload schema';
