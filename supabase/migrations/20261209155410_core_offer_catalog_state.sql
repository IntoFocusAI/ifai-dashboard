-- Core migration Phase 4/5 fixes, "offers" group: listing MAP kept in step, Featured Offer check fields, catalog-harvest
-- fields and seller names now live in core, so the retail read views stop reading legacy catalog and seller tables
-- (docs/core-migration.md, Phase 5 "Gaps found").
--
-- ADDITIVE, with two listed exceptions approved for this task (Brian Watson, 9 Dec 2026):
--   * core.record_offers keeps core.product_price_rule in step with the MAP staff edit: a changed or cleared MAP
--     sets effective_to on the open listing rule (an update of existing core rows), then a changed MAP adds a new rule;
--   * core.seller gets a read policy and SELECT for authenticated (it had none: backend only).
--
-- 1. MAP. core._sync_listing_map(tenant, source table, map rows): for each map row whose ASIN is a core listing, the
--    open listing rule from that source (listing_id set, product_id null, effective_to null) is closed with
--    effective_to = yesterday when the row's map_price differs or is null, and a new rule (effective_from today,
--    supplied_by 'staff (MAP editor)') is added when the row has a MAP and no open rule equals it. core.record_offers
--    calls it with every map row, so the hourly omnichannel sync (which passes the whole map table) carries MAP edits
--    into core within the hour. core_read._listing_map is unchanged (the rule in force today).
-- 2. Featured Offer check fields. New table core.listing_offer_check, one row per listing, upserted from every map row
--    on every record_offers call (only when a value changed): model name, channels, Buy Box share, Competitive External
--    Price and its state, Featured Offer source, checked and attempted times, last error, observed shipping, and the
--    map row's updated_at. Offer history (core.offer_observation) is unchanged: a row is still added only when the
--    Phase 3 fingerprint changes, so the history stays comparable with the Phase 3 copy and is not padded by hourly
--    timestamps. core_read._latest_offer takes these fields from the check row when there is one.
-- 3. Catalog-harvest fields. New table core.listing_catalog_state, one row per listing: current and list price
--    (cents), Buy Box seller id, FBA flag, Buy Box check time, new-offer count, sales rank, monthly sold, Amazon stock,
--    extracted_at, and the withheld-offer seller ids, landed cents and check time. Written from catalog rows exactly as
--    the legacy catalog table holds them (to_jsonb of the row; a missing key keeps the stored value) by
--    core._record_catalog_state, called by
--      - core.record_catalog_content (catalog harvesters: current/list price, sales rank, monthly sold, stock,
--        extracted_at, Buy Box seller when Keepa gives one), and
--      - the new overload core.record_offers(client, run key, map rows, seller rows, catalog rows) (Buy Box seller
--        harvesters: buybox_seller, buybox_is_fba, offer_count_new, buybox_checked_at and the withheld_offer_* columns).
--    Backfilled once from command.fmic_electric_catalog and ledlenser.catalog. New helper view
--    core_read._listing_catalog reads it; core_read._legacy_catalog now reads core (kept for its column list; nothing
--    in core_read reads it). core_read._spec_listing: only has_featured_seller (Buy Box seller id is not null) and
--    has_live_offer (current price > 0) change, matching the legacy catalog rule.
-- 4. Sellers. core.seller holds Amazon seller id, name, Amazon-retail and FBA flags and rating only (no tenant column,
--    no client data), so signed-in users may read it (policy using true). core_read._legacy_seller now reads core.seller
--    (kept for its column list); canvas_retail_listings and canvas_withheld_offer_sellers join core.seller directly.
--    The seller rows of both legacy seller tables are sent through core.record_offers once, so names match.
--
-- After this, no core_read view in this group reads command.fmic_electric_catalog, ledlenser.catalog,
-- command.fmic_sellers or ledlenser.sellers.
--
-- Applied to prod 9 Dec 2026 15:54 UTC by Claude for Brian Watson (version 20261209155410). The backfill found MAP
-- already in step (no rule opened or closed), wrote 4,801 catalog states, and the latest check of every map row.
--
-- Undo (views first, then functions, then tables):
--   re-run the view definitions of 20261209153645_core_read_retail.sql (_latest_offer, _legacy_catalog,
--     _legacy_seller, canvas_retail_listings, canvas_withheld_offer_sellers) and 20261209153339_core_read_spec.sql
--     (_spec_listing) with create or replace; drop view core_read._listing_catalog;
--   re-run 20261208195145_core_record_offers.sql and 20261208194718_core_record_catalog_content.sql;
--   drop function core.record_offers(text, text, jsonb, jsonb, jsonb), core._sync_listing_map(uuid, text, jsonb),
--     core._record_offer_checks(uuid, jsonb), core._record_catalog_state(uuid, jsonb);
--   drop table core.listing_offer_check, core.listing_catalog_state;
--   drop policy seller_read on core.seller; revoke select on core.seller from authenticated;
--   MAP rules this added: select * from core.product_price_rule where loaded_at >= '2026-12-09 15:54+00' and listing_id
--     is not null (delete them and set effective_to = null on the rules closed at that time to undo).

set statement_timeout = '10min';

-- ===== Tables =====
create table core.listing_offer_check (
  listing_id uuid primary key references core.listing(id),
  tenant_id uuid not null references core.tenant(id),
  model_name text,
  channels text,
  buybox_share_pct numeric,
  competitive_price_threshold_cents integer,
  competitive_external_price_state text,
  featured_offer_source text,
  featured_offer_checked_at timestamptz,
  featured_offer_attempted_at timestamptz,
  featured_offer_last_error text,
  featured_offer_observed_shipping_cents integer,
  row_updated_at timestamptz,
  recorded_at timestamptz not null default now()
);
create index listing_offer_check_tenant on core.listing_offer_check (tenant_id);
comment on table core.listing_offer_check is
  'Latest Featured Offer check per listing (times, Competitive External Price, source, channels, last error), refreshed on every Buy Box sync. Offer changes themselves are history in offer_observation.';

create table core.listing_catalog_state (
  listing_id uuid primary key references core.listing(id),
  tenant_id uuid not null references core.tenant(id),
  current_price_cents integer,
  list_price_cents integer,
  buybox_seller_key text,
  buybox_is_fba boolean,
  buybox_checked_at timestamptz,
  offer_count_new integer,
  sales_rank integer,
  monthly_sold integer,
  amazon_stock text,
  extracted_at timestamptz,
  withheld_offer_seller_ids text[],
  withheld_offer_landed_cents integer,
  withheld_offer_checked_at timestamptz,
  row_updated_at timestamptz,
  recorded_at timestamptz not null default now()
);
create index listing_catalog_state_tenant on core.listing_catalog_state (tenant_id);
comment on table core.listing_catalog_state is
  'Latest catalog-harvest and Buy Box seller-harvest values per listing (current price in cents, Buy Box seller id, FBA, offer count, rank, monthly sold, withheld-offer sellers). Written by record_catalog_content and record_offers.';

do $$
declare t text;
begin
  foreach t in array array['listing_offer_check', 'listing_catalog_state'] loop
    execute format('alter table core.%I enable row level security', t);
    execute format($p$create policy %I on core.%I for select to authenticated
      using (tenant_id in (select t.id from core.tenant t where command.can_read_organization(t.org_id)))$p$,
      t || '_read', t);
    execute format('revoke all on core.%I from public, anon, authenticated, service_role', t);
    execute format('grant select on core.%I to authenticated', t);
    execute format('grant select, insert, update on core.%I to service_role', t);
  end loop;
end $$;

-- Sellers: shared marketplace data (seller id, name, flags, rating), no tenant column.
create policy seller_read on core.seller for select to authenticated using (true);
grant select on core.seller to authenticated;

-- ===== 1. MAP rules from the map rows =====
create or replace function core._sync_listing_map(p_tenant uuid, p_src text, p_map jsonb,
  out opened integer, out closed integer)
language plpgsql set search_path = '' as $$
begin
  with x as (
    select distinct on (l.id) l.id as listing_id, (nullif(m->>'map_price', ''))::numeric(12,2) as map_price
    from jsonb_array_elements(coalesce(p_map, '[]'::jsonb)) m
    join core.listing l on l.tenant_id = p_tenant and l.retailer = 'amazon' and l.external_id = m->>'asin'
    where m ? 'map_price'
    order by l.id, m->>'updated_at' desc nulls last
  ), o as (
    select r.id, r.listing_id, r.map_price
    from core.product_price_rule r join x on x.listing_id = r.listing_id
    where r.tenant_id = p_tenant and r.product_id is null and r.source = p_src and r.effective_to is null
  ), cl as (
    update core.product_price_rule r set effective_to = current_date - 1
      from o join x on x.listing_id = o.listing_id
     where r.id = o.id and o.map_price is distinct from x.map_price
    returning r.id
  ), ins as (
    insert into core.product_price_rule (tenant_id, listing_id, map_price, effective_from, source, supplied_by)
    select p_tenant, x.listing_id, x.map_price, current_date, p_src, 'staff (MAP editor)'
    from x
    where x.map_price is not null
      and not exists (select 1 from o where o.listing_id = x.listing_id and o.map_price = x.map_price)
    returning 1
  )
  select (select count(*) from ins), (select count(*) from cl) into opened, closed;
end $$;

-- ===== 2. Featured Offer check fields from the map rows =====
create or replace function core._record_offer_checks(p_tenant uuid, p_map jsonb)
returns integer
language plpgsql set search_path = '' as $$
declare v_n integer;
begin
  with x as (
    select distinct on (l.id) l.id as listing_id, m as d
    from jsonb_array_elements(coalesce(p_map, '[]'::jsonb)) m
    join core.listing l on l.tenant_id = p_tenant and l.retailer = 'amazon' and l.external_id = m->>'asin'
    order by l.id, m->>'updated_at' desc nulls last
  ), up as (
    insert into core.listing_offer_check as c (listing_id, tenant_id, model_name, channels, buybox_share_pct,
      competitive_price_threshold_cents, competitive_external_price_state, featured_offer_source,
      featured_offer_checked_at, featured_offer_attempted_at, featured_offer_last_error,
      featured_offer_observed_shipping_cents, row_updated_at, recorded_at)
    select x.listing_id, p_tenant, x.d->>'model_name', x.d->>'channels', (nullif(x.d->>'buybox_share_pct', ''))::numeric,
           (nullif(x.d->>'competitive_price_threshold_cents', ''))::numeric::integer,
           x.d->>'competitive_external_price_state', x.d->>'featured_offer_source',
           (nullif(x.d->>'featured_offer_checked_at', ''))::timestamptz,
           (nullif(x.d->>'featured_offer_attempted_at', ''))::timestamptz,
           x.d->>'featured_offer_last_error',
           (nullif(x.d->>'featured_offer_observed_shipping_cents', ''))::numeric::integer,
           (nullif(x.d->>'updated_at', ''))::timestamptz, now()
    from x
    on conflict (listing_id) do update set
      model_name = excluded.model_name, channels = excluded.channels, buybox_share_pct = excluded.buybox_share_pct,
      competitive_price_threshold_cents = excluded.competitive_price_threshold_cents,
      competitive_external_price_state = excluded.competitive_external_price_state,
      featured_offer_source = excluded.featured_offer_source,
      featured_offer_checked_at = excluded.featured_offer_checked_at,
      featured_offer_attempted_at = excluded.featured_offer_attempted_at,
      featured_offer_last_error = excluded.featured_offer_last_error,
      featured_offer_observed_shipping_cents = excluded.featured_offer_observed_shipping_cents,
      row_updated_at = excluded.row_updated_at, recorded_at = now()
    where (c.model_name, c.channels, c.buybox_share_pct, c.competitive_price_threshold_cents,
           c.competitive_external_price_state, c.featured_offer_source, c.featured_offer_checked_at,
           c.featured_offer_attempted_at, c.featured_offer_last_error, c.featured_offer_observed_shipping_cents,
           c.row_updated_at)
          is distinct from
          (excluded.model_name, excluded.channels, excluded.buybox_share_pct, excluded.competitive_price_threshold_cents,
           excluded.competitive_external_price_state, excluded.featured_offer_source,
           excluded.featured_offer_checked_at, excluded.featured_offer_attempted_at,
           excluded.featured_offer_last_error, excluded.featured_offer_observed_shipping_cents,
           excluded.row_updated_at)
    returning 1
  )
  select count(*) into v_n from up;
  return v_n;
end $$;

-- ===== 3. Catalog-harvest fields from catalog rows (as the legacy catalog table holds them) =====
-- A key missing from a row keeps the stored value; a key present with null stores null (the legacy value).
create or replace function core._record_catalog_state(p_tenant uuid, p_rows jsonb)
returns integer
language plpgsql set search_path = '' as $$
declare v_n integer;
begin
  drop table if exists pg_temp._rcs;
  create temp table _rcs on commit drop as
  select distinct on (l.id) l.id as listing_id, c as d
  from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) c
  join core.listing l on l.tenant_id = p_tenant and l.retailer = 'amazon' and l.external_id = c->>'asin'
  order by l.id, c->>'updated_at' desc nulls last;

  insert into core.listing_catalog_state (listing_id, tenant_id, recorded_at)
  select r.listing_id, p_tenant, now() from _rcs r
  on conflict (listing_id) do nothing;

  with n as (
    select s.listing_id,
      case when d ? 'current_price' then round((nullif(d->>'current_price', ''))::numeric * 100)::integer else s.current_price_cents end as current_price_cents,
      case when d ? 'list_price' then round((nullif(d->>'list_price', ''))::numeric * 100)::integer else s.list_price_cents end as list_price_cents,
      case when d ? 'buybox_seller' then nullif(d->>'buybox_seller', '') else s.buybox_seller_key end as buybox_seller_key,
      case when d ? 'buybox_is_fba' then (d->>'buybox_is_fba')::boolean else s.buybox_is_fba end as buybox_is_fba,
      case when d ? 'buybox_checked_at' then (d->>'buybox_checked_at')::timestamptz else s.buybox_checked_at end as buybox_checked_at,
      case when d ? 'offer_count_new' then (d->>'offer_count_new')::numeric::integer else s.offer_count_new end as offer_count_new,
      case when d ? 'sales_rank' then (d->>'sales_rank')::numeric::integer else s.sales_rank end as sales_rank,
      case when d ? 'monthly_sold' then (d->>'monthly_sold')::numeric::integer else s.monthly_sold end as monthly_sold,
      case when d ? 'amazon_stock' then d->>'amazon_stock' else s.amazon_stock end as amazon_stock,
      case when d ? 'extracted_at' then (d->>'extracted_at')::timestamptz else s.extracted_at end as extracted_at,
      case when d ? 'withheld_offer_seller_ids' then
             case when jsonb_typeof(d->'withheld_offer_seller_ids') = 'array'
                  then array(select jsonb_array_elements_text(d->'withheld_offer_seller_ids')) end
           else s.withheld_offer_seller_ids end as withheld_offer_seller_ids,
      case when d ? 'withheld_offer_landed_cents' then (d->>'withheld_offer_landed_cents')::numeric::integer else s.withheld_offer_landed_cents end as withheld_offer_landed_cents,
      case when d ? 'withheld_offer_checked_at' then (d->>'withheld_offer_checked_at')::timestamptz else s.withheld_offer_checked_at end as withheld_offer_checked_at,
      case when d ? 'updated_at' then (d->>'updated_at')::timestamptz else s.row_updated_at end as row_updated_at
    from _rcs r join core.listing_catalog_state s on s.listing_id = r.listing_id
  ), up as (
    update core.listing_catalog_state s set
      current_price_cents = n.current_price_cents, list_price_cents = n.list_price_cents,
      buybox_seller_key = n.buybox_seller_key, buybox_is_fba = n.buybox_is_fba, buybox_checked_at = n.buybox_checked_at,
      offer_count_new = n.offer_count_new, sales_rank = n.sales_rank, monthly_sold = n.monthly_sold,
      amazon_stock = n.amazon_stock, extracted_at = n.extracted_at,
      withheld_offer_seller_ids = n.withheld_offer_seller_ids,
      withheld_offer_landed_cents = n.withheld_offer_landed_cents,
      withheld_offer_checked_at = n.withheld_offer_checked_at, row_updated_at = n.row_updated_at, recorded_at = now()
    from n
    where s.listing_id = n.listing_id
      and (s.current_price_cents, s.list_price_cents, s.buybox_seller_key, s.buybox_is_fba, s.buybox_checked_at,
           s.offer_count_new, s.sales_rank, s.monthly_sold, s.amazon_stock, s.extracted_at,
           s.withheld_offer_seller_ids, s.withheld_offer_landed_cents, s.withheld_offer_checked_at, s.row_updated_at)
          is distinct from
          (n.current_price_cents, n.list_price_cents, n.buybox_seller_key, n.buybox_is_fba, n.buybox_checked_at,
           n.offer_count_new, n.sales_rank, n.monthly_sold, n.amazon_stock, n.extracted_at,
           n.withheld_offer_seller_ids, n.withheld_offer_landed_cents, n.withheld_offer_checked_at, n.row_updated_at)
    returning 1
  )
  select count(*) into v_n from up;
  drop table _rcs;
  return v_n;
end $$;

revoke all on function core._sync_listing_map(uuid, text, jsonb) from public, anon, authenticated;
revoke all on function core._record_offer_checks(uuid, jsonb) from public, anon, authenticated;
revoke all on function core._record_catalog_state(uuid, jsonb) from public, anon, authenticated;
grant execute on function core._sync_listing_map(uuid, text, jsonb) to service_role;
grant execute on function core._record_offer_checks(uuid, jsonb) to service_role;
grant execute on function core._record_catalog_state(uuid, jsonb) to service_role;

-- ===== core.record_offers: five-argument overload (catalog rows), the four-argument one calls it =====
create or replace function core.record_offers(p_client text, p_run_key text, p_map jsonb, p_sellers jsonb,
  p_catalog jsonb,
  out new_sellers integer, out refreshed_sellers integer, out offer_changes integer, out unchanged integer,
  out unlisted integer, out map_rules_opened integer, out map_rules_closed integer, out offer_checks integer,
  out catalog_states integer)
language plpgsql set search_path = '' as $$
declare
  v_tenant uuid;
  v_src text := case p_client when 'fender' then 'command.fmic_retail_buybox_map' else p_client || '.retail_buybox_map' end;
  v_run uuid;
  v_n integer;
begin
  select id into strict v_tenant from core.tenant where client_key = p_client;
  if p_run_key is null or p_run_key = '' then raise exception 'run key required'; end if;
  perform pg_advisory_xact_lock(hashtext('core.record_offers:' || p_client || ':' || p_run_key));
  new_sellers := 0; refreshed_sellers := 0; offer_changes := 0; unchanged := 0; unlisted := 0;
  map_rules_opened := 0; map_rules_closed := 0; offer_checks := 0; catalog_states := 0;

  -- ----- Sellers -----
  drop table if exists pg_temp._ros;
  create temp table _ros on commit drop as
  select distinct on (s->>'seller_id') s->>'seller_id' as seller_key, nullif(s->>'seller_name', '') as name,
         (nullif(s->>'is_amazon', ''))::boolean as is_amazon, (nullif(s->>'is_fba', ''))::boolean as is_fba,
         jsonb_strip_nulls(jsonb_build_object('rating_pct', s->'rating_pct', 'rating_count', s->'rating_count')) as attrs,
         (nullif(s->>'first_seen', ''))::timestamptz as first_seen
  from jsonb_array_elements(coalesce(p_sellers, '[]'::jsonb)) s
  where nullif(btrim(s->>'seller_id'), '') is not null
  order by s->>'seller_id';

  with ins as (
    insert into core.seller (marketplace, seller_key, name, is_marketplace_retail, ships_with_marketplace, attributes,
                             first_seen_at, updated_at)
    select 'amazon', r.seller_key, r.name, r.is_amazon, r.is_fba, r.attrs, r.first_seen, now() from _ros r
    on conflict (marketplace, seller_key) do nothing
    returning 1
  )
  select count(*) into new_sellers from ins;
  update core.seller s
     set name = coalesce(r.name, s.name), is_marketplace_retail = coalesce(r.is_amazon, s.is_marketplace_retail),
         ships_with_marketplace = coalesce(r.is_fba, s.ships_with_marketplace), attributes = s.attributes || r.attrs,
         first_seen_at = least(s.first_seen_at, r.first_seen), updated_at = now()
    from _ros r
   where s.marketplace = 'amazon' and s.seller_key = r.seller_key
     and (s.name, s.is_marketplace_retail, s.ships_with_marketplace, s.attributes) is distinct from
         (coalesce(r.name, s.name), coalesce(r.is_amazon, s.is_marketplace_retail),
          coalesce(r.is_fba, s.ships_with_marketplace), s.attributes || r.attrs);
  get diagnostics refreshed_sellers = row_count;
  drop table _ros;

  -- ----- MAP rules and the latest Featured Offer check (every map row, every call) -----
  if p_map is not null then
    select s.opened, s.closed into map_rules_opened, map_rules_closed from core._sync_listing_map(v_tenant, v_src, p_map) s;
    offer_checks := core._record_offer_checks(v_tenant, p_map);
  end if;

  -- ----- Catalog-harvest fields (Buy Box seller harvester rows) -----
  if p_catalog is not null then
    catalog_states := core._record_catalog_state(v_tenant, p_catalog);
  end if;

  -- ----- Featured Offer state (history: only when the fingerprint changes) -----
  drop table if exists pg_temp._rom;
  create temp table _rom on commit drop as
  select distinct on (m->>'asin') l.id as listing_id, m as d,
         m->>'buybox_status' as status, m->>'buybox_winner' as winner,
         round((nullif(m->>'offer_price', ''))::numeric * 100)::integer as price_cents,
         (nullif(m->>'featured_offer_withheld', ''))::boolean as withheld,
         m->>'featured_offer_state' as fo_state,
         (nullif(m->>'featured_offer_observed_price_cents', ''))::numeric as fo_price,
         m->>'featured_offer_observed_seller' as fo_seller
  from jsonb_array_elements(coalesce(p_map, '[]'::jsonb)) m
  left join core.listing l on l.tenant_id = v_tenant and l.retailer = 'amazon' and l.external_id = m->>'asin'
  where nullif(btrim(m->>'asin'), '') is not null
  order by m->>'asin';

  unlisted := (select count(*) from _rom where listing_id is null);
  delete from _rom where listing_id is null;
  v_n := (select count(*) from _rom);
  delete from _rom r where exists (
    select 1 from (select o.* from core.offer_observation o where o.listing_id = r.listing_id
                   order by o.observed_at desc limit 1) o
    where o.offer_status is not distinct from r.status and o.detail->>'buybox_winner' is not distinct from r.winner
      and o.offer_price_cents is not distinct from r.price_cents
      and o.featured_offer_withheld is not distinct from r.withheld
      and o.detail->>'featured_offer_state' is not distinct from r.fo_state
      and (o.detail->>'featured_offer_observed_price_cents')::numeric is not distinct from r.fo_price
      and o.detail->>'featured_offer_observed_seller' is not distinct from r.fo_seller);
  unchanged := v_n - (select count(*) from _rom)::integer;

  if exists (select 1 from _rom) then
    insert into core.seller (marketplace, seller_key)
    select distinct 'amazon', r.winner from _rom r where r.winner ~ '^A[0-9A-Z]{8,20}$'
    on conflict (marketplace, seller_key) do nothing;

    select id into v_run from core.reading_run
    where tenant_id = v_tenant and source = 'buybox_history' and legacy_run_key = v_src || ':' || p_run_key
    order by started_at limit 1;
    if v_run is null then
      insert into core.reading_run (tenant_id, source, workflow_name, trigger_type, started_at, status, legacy_run_key,
                                    rows_read, detail)
      values (v_tenant, 'buybox_history', split_part(p_run_key, ':', 1), 'collector', now(), 'running',
              v_src || ':' || p_run_key, 0, jsonb_build_object('phase', '4', 'legacy_table', v_src))
      returning id into v_run;
    end if;

    insert into core.offer_observation (tenant_id, listing_id, reading_run_id, observed_at, offer_status,
      featured_offer_withheld, offer_price_cents, shipping_cents, seller_id, detail)
    select v_tenant, r.listing_id, v_run, now(), r.status, r.withheld, r.price_cents,
           (nullif(r.d->>'featured_offer_observed_shipping_cents', ''))::numeric::integer, s.id,
           jsonb_strip_nulls(jsonb_build_object(
             'buybox_winner', r.winner, 'buybox_share_pct', r.d->'buybox_share_pct',
             'featured_offer_state', r.fo_state, 'featured_offer_source', r.d->>'featured_offer_source',
             'featured_offer_last_error', r.d->>'featured_offer_last_error',
             'featured_offer_checked_at', r.d->>'featured_offer_checked_at',
             'featured_offer_observed_price_cents', r.d->'featured_offer_observed_price_cents',
             'featured_offer_observed_seller', r.fo_seller,
             'competitive_external_price_state', r.d->>'competitive_external_price_state',
             'competitive_price_threshold_cents', r.d->'competitive_price_threshold_cents',
             'channels', r.d->'channels'))
    from _rom r
    left join core.seller s on s.marketplace = 'amazon' and s.seller_key = r.winner;
    get diagnostics offer_changes = row_count;
    update core.reading_run
       set rows_read = coalesce(rows_read, 0) + v_n, finished_at = now(), status = 'completed'
     where id = v_run;
  end if;
  drop table _rom;
end $$;

create or replace function core.record_offers(p_client text, p_run_key text, p_map jsonb, p_sellers jsonb,
  out new_sellers integer, out refreshed_sellers integer, out offer_changes integer, out unchanged integer,
  out unlisted integer)
language plpgsql set search_path = '' as $$
begin
  select r.new_sellers, r.refreshed_sellers, r.offer_changes, r.unchanged, r.unlisted
    into new_sellers, refreshed_sellers, offer_changes, unchanged, unlisted
  from core.record_offers(p_client, p_run_key, p_map, p_sellers, null::jsonb) r;
end $$;

revoke all on function core.record_offers(text, text, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function core.record_offers(text, text, jsonb, jsonb, jsonb) to service_role;
comment on function core.record_offers(text, text, jsonb, jsonb, jsonb) is
  'Buy Box collectors: sellers, Featured Offer changes (history), the latest Featured Offer check and listing MAP rules from map rows, and catalog-harvest fields from catalog rows (rows as the legacy tables hold them after the write).';
comment on function core.record_offers(text, text, jsonb, jsonb) is
  'Phase 4: same as the five-argument record_offers with no catalog rows.';

-- ===== core.record_catalog_content: also stores the catalog-harvest fields =====
create or replace function core.record_catalog_content(p_client text, p_run_key text, p_catalog jsonb, p_content jsonb,
  out new_listings integer, out refreshed_listings integer, out snapshots integer, out unchanged integer,
  out unlisted integer)
language plpgsql set search_path = '' as $$
declare
  v_tenant uuid;
  v_cat text := case p_client when 'fender' then 'fmic_electric_catalog' else 'catalog' end;
  v_cat_schema text := case p_client when 'fender' then 'command' else p_client end;
  v_src text := case p_client when 'fender' then 'command.fmic_listing_content' else p_client || '.listing_content' end;
  -- The history trigger's ignored columns (listing_content_history), then migration.bf_content's volatile list.
  v_ignore text[] := array['updated_at', 'checked_at', 'keepa_last_update', 'raw_payload_ref', 'collector_version',
    'content_checked_at', 'content_payload_ref'];
  v_volatile text[] := array['new_oos_pct_90', 'amazon_oos_pct_90', 'amazon_oos_count_30', 'amazon_oos_count_90',
    'last_price_change_at', 'last_rating_update_at', 'suggested_lower_price', 'competitive_price_threshold',
    'referral_fee_pct', 'fba_pick_pack_fee', 'sales_rank_reference', 'availability_amazon_delay', 'has_reviews',
    'rating_state', 'tracking_since', 'source', 'checked_at', 'raw_payload_ref', 'keepa_last_update'];
  v_run uuid;
begin
  select id into strict v_tenant from core.tenant where client_key = p_client;
  if p_run_key is null or p_run_key = '' then raise exception 'run key required'; end if;
  perform pg_advisory_xact_lock(hashtext('core.record_catalog_content:' || p_client || ':' || p_run_key));
  new_listings := 0; refreshed_listings := 0; snapshots := 0; unchanged := 0; unlisted := 0;

  -- ----- Catalog rows -> core.listing -----
  drop table if exists pg_temp._rcl;
  create temp table _rcl on commit drop as
  select distinct on (c->>'asin') c->>'asin' as asin, nullif(c->>'parent_asin', '') as parent_asin, c->>'title' as title,
         c->>'brand' as brand, c->>'manufacturer' as manufacturer, c->>'color' as color, c->>'category' as category,
         (nullif(c->>'is_bundle', ''))::boolean as is_bundle, c->>'product_url' as url,
         (nullif(c->>'created_at', ''))::timestamptz as created_at,
         coalesce((nullif(c->>'extracted_at', ''))::timestamptz, (nullif(c->>'updated_at', ''))::timestamptz) as harvested_at,
         jsonb_strip_nulls(jsonb_build_object('model_number', c->>'model_number', 'upc', c->>'upc', 'ean', c->>'ean',
           'brand_sku', c->>'brand_sku')) as attrs
  from jsonb_array_elements(coalesce(p_catalog, '[]'::jsonb)) c
  where nullif(btrim(c->>'asin'), '') is not null
  order by c->>'asin';

  with ins as (
    insert into core.listing (tenant_id, retailer, external_id, parent_external_id, title, brand, manufacturer, color,
                              category, is_bundle, url, first_seen_at, last_harvested_at, attributes)
    select v_tenant, 'amazon', r.asin, r.parent_asin, r.title, r.brand, r.manufacturer, r.color, r.category, r.is_bundle,
           r.url, r.created_at, r.harvested_at, r.attrs
    from _rcl r
    on conflict (tenant_id, retailer, external_id) do nothing
    returning id, external_id
  ), cw as (
    insert into migration.crosswalk (legacy_schema, legacy_table, legacy_pk, new_table, new_id, tenant_id)
    select v_cat_schema, v_cat, ins.external_id, 'listing', ins.id, v_tenant from ins
    on conflict do nothing
    returning 1
  )
  select count(*) into new_listings from ins;

  update core.listing l
     set parent_external_id = r.parent_asin, title = r.title, brand = r.brand, manufacturer = r.manufacturer,
         color = r.color, category = r.category, is_bundle = r.is_bundle, url = r.url,
         last_harvested_at = greatest(l.last_harvested_at, r.harvested_at), attributes = l.attributes || r.attrs
    from _rcl r
   where l.tenant_id = v_tenant and l.retailer = 'amazon' and l.external_id = r.asin
     and (l.parent_external_id, l.title, l.brand, l.manufacturer, l.color, l.category, l.is_bundle, l.url, l.attributes)
         is distinct from
         (r.parent_asin, r.title, r.brand, r.manufacturer, r.color, r.category, r.is_bundle, r.url, l.attributes || r.attrs);
  get diagnostics refreshed_listings = row_count;
  drop table _rcl;

  -- ----- Catalog rows -> the latest catalog-harvest fields (price, rank, Buy Box seller, ...) -----
  perform core._record_catalog_state(v_tenant, p_catalog);

  -- ----- Content rows -> core.content_snapshot when the content changed -----
  drop table if exists pg_temp._rcc;
  create temp table _rcc on commit drop as
  select l.id as listing_id, d, md5((d - v_volatile)::text) as ch, md5(d::text) as row_hash
  from (select distinct on (c->>'asin') c->>'asin' as asin, c - v_ignore as d
        from jsonb_array_elements(coalesce(p_content, '[]'::jsonb)) c
        where nullif(btrim(c->>'asin'), '') is not null
        order by c->>'asin') x
  left join core.listing l on l.tenant_id = v_tenant and l.retailer = 'amazon' and l.external_id = x.asin;

  unlisted := (select count(*) from _rcc where listing_id is null);
  delete from _rcc where listing_id is null;
  unchanged := (select count(*) from _rcc c where c.ch = (select s.content_hash from core.content_snapshot s
                where s.listing_id = c.listing_id order by s.observed_at desc limit 1));
  delete from _rcc c where c.ch is not distinct from (select s.content_hash from core.content_snapshot s
                where s.listing_id = c.listing_id order by s.observed_at desc limit 1);

  if exists (select 1 from _rcc) then
    select id into v_run from core.reading_run
    where tenant_id = v_tenant and source = 'listing_content' and legacy_run_key = v_src || ':' || p_run_key
    order by started_at limit 1;
    if v_run is null then
      insert into core.reading_run (tenant_id, source, workflow_name, trigger_type, started_at, status, legacy_run_key,
                                    rows_read, detail)
      values (v_tenant, 'listing_content', split_part(p_run_key, ':', 1), 'collector', now(), 'running',
              v_src || ':' || p_run_key, 0, jsonb_build_object('phase', '4', 'legacy_table', v_src))
      returning id into v_run;
    end if;

    insert into core.content_snapshot (tenant_id, listing_id, reading_run_id, observed_at, content_hash, title,
      bullets, description, image_count, video_count, aplus_state, attributes)
    select v_tenant, c.listing_id, v_run, now(), c.ch, c.d->>'title',
           case when jsonb_typeof(c.d->'bullets') = 'array' then array(select jsonb_array_elements_text(c.d->'bullets')) end,
           c.d->>'description',
           (nullif(c.d->>'image_count', ''))::numeric::integer,
           (nullif(c.d->>'video_count', ''))::numeric::integer,
           c.d->>'aplus_state',
           jsonb_strip_nulls(c.d - array['title', 'bullets', 'description', 'image_count', 'video_count', 'aplus_state'])
             || jsonb_build_object('legacy_row_hash', c.row_hash)
    from _rcc c;
    get diagnostics snapshots = row_count;
    update core.reading_run
       set rows_read = coalesce(rows_read, 0) + snapshots + unchanged, finished_at = now(), status = 'completed'
     where id = v_run;
  end if;
  drop table _rcc;
end $$;

-- ===== Read views =====
create view core_read._listing_catalog with (security_invoker = true) as
select t.client_key, s.tenant_id, s.listing_id, l.external_id as asin,
       (s.current_price_cents::numeric / 100)::numeric(12,2) as current_price, s.current_price_cents,
       s.list_price_cents, s.buybox_seller_key as buybox_seller, s.buybox_is_fba, s.buybox_checked_at,
       s.offer_count_new, s.sales_rank, s.monthly_sold, s.amazon_stock, s.extracted_at,
       s.withheld_offer_seller_ids, s.withheld_offer_landed_cents, s.withheld_offer_checked_at
from core.listing_catalog_state s
join core.listing l on l.id = s.listing_id
join core.tenant t on t.id = s.tenant_id;
comment on view core_read._listing_catalog is
  'Latest catalog-harvest fields per listing (current price, Buy Box seller, FBA, offer count, rank, monthly sold, withheld-offer sellers), from core.listing_catalog_state.';

-- Kept for its column list; reads core now (nothing in core_read reads it).
create or replace view core_read._legacy_catalog with (security_invoker = true) as
select c.tenant_id, c.client_key, c.asin, c.buybox_seller, c.buybox_is_fba, c.offer_count_new, c.sales_rank,
       c.monthly_sold, c.extracted_at, c.withheld_offer_seller_ids, c.withheld_offer_landed_cents,
       c.withheld_offer_checked_at
from core_read._listing_catalog c;

-- Kept for its column list; reads core.seller now (sellers are shared by every tenant).
create or replace view core_read._legacy_seller with (security_invoker = true) as
select t.id as tenant_id, s.seller_key as seller_id, s.name as seller_name
from core.seller s cross join core.tenant t
where s.marketplace = 'amazon';

-- Latest Featured Offer reading; check fields from the latest check when there is one.
create or replace view core_read._latest_offer with (security_invoker = true) as
select distinct on (o.listing_id) o.tenant_id, o.listing_id, o.observed_at, o.offer_status,
       o.featured_offer_withheld, o.offer_price_cents,
       case when c.listing_id is null then o.shipping_cents else c.featured_offer_observed_shipping_cents end as shipping_cents,
       o.detail->>'buybox_winner' as buybox_winner,
       case when c.listing_id is null then o.detail->>'channels' else c.channels end as channels,
       o.detail->>'featured_offer_state' as featured_offer_state,
       case when c.listing_id is null then o.detail->>'featured_offer_source' else c.featured_offer_source end
         as featured_offer_source,
       case when c.listing_id is null then (o.detail->>'featured_offer_checked_at')::timestamptz
            else c.featured_offer_checked_at end as featured_offer_checked_at,
       case when c.listing_id is null then o.detail->>'featured_offer_last_error' else c.featured_offer_last_error end
         as featured_offer_last_error,
       case when c.listing_id is null then o.detail->>'competitive_external_price_state'
            else c.competitive_external_price_state end as competitive_external_price_state,
       case when c.listing_id is null then (o.detail->>'competitive_price_threshold_cents')::numeric::integer
            else c.competitive_price_threshold_cents end as competitive_price_threshold_cents,
       (o.detail->>'featured_offer_observed_price_cents')::numeric::integer as featured_offer_observed_price_cents,
       o.detail->>'featured_offer_observed_seller' as featured_offer_observed_seller,
       c.featured_offer_attempted_at, c.model_name, c.row_updated_at as map_updated_at
from core.offer_observation o
left join core.listing_offer_check c on c.listing_id = o.listing_id
order by o.listing_id, o.observed_at desc;

-- canvas_retail_listings: catalog fields and the Buy Box seller from core; check fields from the latest check.
create or replace view core_read.canvas_retail_listings with (security_invoker = true) as
with chk as (
  select c.listing_id, c.retailer, c.status, c.item_cents, c.url, c.seller, c.match_confidence, c.observed_at, c.id,
         count(*) filter (where c.status = 'no_match') over (partition by c.listing_id, c.retailer
           order by c.observed_at desc, c.id desc rows between unbounded preceding and 1 preceding) as misses_after
  from core_read._retail_check c
  where c.retailer in ('walmart', 'musicians-friend') and c.source <> 'price_search'
), kept as (
  select distinct on (c.listing_id, c.retailer) c.* from chk c where c.status = 'priced'
  order by c.listing_id, c.retailer, c.observed_at desc, c.id desc
), last_check as (
  select c.listing_id, c.retailer, max(c.observed_at) as checked_at from chk c
  where c.status in ('priced', 'no_match') group by 1, 2
), rank as (
  select distinct on (r.listing_id) r.listing_id, r.review_count
  from core.rank_rating_observation r where r.review_count is not null
  order by r.listing_id, r.observed_at desc
), base as (
  select t.client_key, l.id as listing_id, l.external_id, l.title, l.category, l.is_bundle, l.parent_external_id,
         l.url, m.map_price, (o.offer_price_cents::numeric / 100)::numeric(10,2) as offer_price, o.observed_at,
         o.offer_status, o.featured_offer_withheld, o.shipping_cents, o.buybox_winner, o.channels,
         o.featured_offer_state, o.featured_offer_source, o.featured_offer_checked_at, o.featured_offer_last_error,
         o.competitive_external_price_state, o.competitive_price_threshold_cents,
         o.featured_offer_observed_price_cents, o.featured_offer_observed_seller,
         o.featured_offer_attempted_at, o.model_name as map_model_name, o.map_updated_at,
         (w.item_cents::numeric / 100)::numeric(10,2) as wmt_price, w.url as wmt_url, w.seller as wmt_seller,
         w.match_confidence as wmt_match_conf, wc.checked_at as wmt_checked_at,
         (f.item_cents::numeric / 100)::numeric(10,2) as mf_price, fc.checked_at as mf_checked_at,
         rk.review_count, lc.buybox_seller, lc.buybox_is_fba, lc.offer_count_new, lc.sales_rank, lc.monthly_sold,
         lc.extracted_at, s.name as seller_name
  from core_read._latest_offer o
  join core.listing l on l.id = o.listing_id
  join core.tenant t on t.id = l.tenant_id
  left join core_read._listing_map m on m.listing_id = l.id
  left join kept w on w.listing_id = l.id and w.retailer = 'walmart' and w.misses_after < 2
  left join last_check wc on wc.listing_id = l.id and wc.retailer = 'walmart'
  left join kept f on f.listing_id = l.id and f.retailer = 'musicians-friend' and f.misses_after < 2
  left join last_check fc on fc.listing_id = l.id and fc.retailer = 'musicians-friend'
  left join rank rk on rk.listing_id = l.id
  left join core_read._listing_catalog lc on lc.listing_id = l.id
  left join core.seller s on s.marketplace = 'amazon' and s.seller_key = lc.buybox_seller
), calc as (
  select b.*, (b.offer_price - b.map_price)::numeric(10,2) as amz_leakage, b.wmt_price - b.map_price as wmt_leakage,
         (b.mf_price - b.map_price)::numeric(11,2) as mf_leakage
  from base b
)
select c.client_key, c.external_id::varchar(12) as asin,
       coalesce(c.map_model_name, left(c.title, 150))::varchar(150) as model_name, c.title,
       c.category::varchar as category, c.is_bundle, c.parent_external_id::varchar as parent_asin,
       c.url as product_url, c.map_price, c.offer_price, c.amz_leakage, c.offer_status::varchar(50) as buybox_status,
       c.buybox_winner::varchar(100) as buybox_winner, c.buybox_seller::varchar as buybox_seller_id,
       c.seller_name as buybox_seller_name, c.buybox_is_fba, c.offer_count_new, c.sales_rank, c.monthly_sold,
       c.review_count as reviews_count, c.channels::varchar(50) as channels, null::varchar(255) as bundle_name,
       c.wmt_price, c.wmt_leakage, c.wmt_url, c.wmt_seller, c.wmt_match_conf::numeric as wmt_match_conf,
       c.wmt_checked_at, c.mf_price, c.mf_leakage, c.mf_checked_at,
       least(c.amz_leakage, c.wmt_leakage, c.mf_leakage) as worst_leakage,
       coalesce(c.amz_leakage, 0::numeric) < 0::numeric or coalesce(c.wmt_leakage, 0::numeric) < 0::numeric
         or coalesce(c.mf_leakage, 0::numeric) < 0::numeric as is_map_violation,
       coalesce(c.map_updated_at, greatest(c.observed_at, c.wmt_checked_at, c.mf_checked_at)) as updated_at,
       c.competitive_price_threshold_cents, c.featured_offer_withheld,
       c.featured_offer_state = 'withheld' and c.competitive_external_price_state = 'present'
         and c.competitive_price_threshold_cents is not null and c.competitive_price_threshold_cents > 0
         and c.featured_offer_observed_price_cents is not null and c.featured_offer_observed_price_cents > 0
         and c.featured_offer_source = 'keepa' and c.featured_offer_checked_at is not null
         and (c.featured_offer_observed_price_cents + coalesce(c.shipping_cents, 0)) > c.competitive_price_threshold_cents
         as competitive_offer_suppressed,
       c.featured_offer_state, c.featured_offer_source, c.featured_offer_checked_at,
       c.featured_offer_attempted_at, c.featured_offer_last_error,
       c.competitive_external_price_state, c.featured_offer_observed_price_cents,
       c.shipping_cents as featured_offer_observed_shipping_cents, c.featured_offer_observed_seller,
       c.extracted_at as catalog_checked_at
from calc c;

-- canvas_withheld_offer_sellers: the withheld-offer seller read and seller names from core.
create or replace view core_read.canvas_withheld_offer_sellers with (security_invoker = true) as
select c.client_key, c.asin, c.withheld_offer_seller_ids as seller_ids,
       array(select nullif(btrim(s.name), '')
             from unnest(c.withheld_offer_seller_ids) with ordinality u(seller_id, ord)
             left join core.seller s on s.marketplace = 'amazon' and s.seller_key = u.seller_id
             order by u.ord) as seller_names,
       c.withheld_offer_landed_cents as landed_cents, c.withheld_offer_checked_at as checked_at,
       o.featured_offer_state, o.featured_offer_observed_price_cents
from core_read._listing_catalog c
left join core_read._latest_offer o on o.listing_id = c.listing_id
where c.withheld_offer_checked_at is not null;

-- _spec_listing: only the two flags change (legacy rule: buybox_seller is not null; current_price > 0).
create or replace view core_read._spec_listing with (security_invoker = true) as
select t.client_key, l.tenant_id, l.id as listing_id, l.external_id, l.title, l.category, l.first_seen_at,
       cs.buybox_seller_key is not null as has_featured_seller,
       coalesce(cs.current_price_cents > 0, false) as has_live_offer,
       exists (select 1 from core.listing_product lp where lp.listing_id = l.id) as on_brand_sheet,
       case coalesce(t.client_config->>'listing_scope', 'all')
         when 'client_brand' then
           exists (select 1 from core.listing_product lp where lp.listing_id = l.id)
           or exists (select 1 from core.competitor_brand b cross join unnest(b.match_terms) m(term)
                      where b.tenant_id = l.tenant_id and b.is_client_brand
                        and regexp_replace(lower(m.term), '[^a-z0-9]', '', 'g') <> ''
                        and strpos(regexp_replace(lower(coalesce(l.title, '')), '[^a-z0-9]', '', 'g'),
                                   regexp_replace(lower(m.term), '[^a-z0-9]', '', 'g')) > 0)
         else true
       end as in_scope
from core.listing l
join core.tenant t on t.id = l.tenant_id
left join core.listing_catalog_state cs on cs.listing_id = l.id
where l.retailer = 'amazon';

revoke all on core_read._listing_catalog from public, anon;
grant select on core_read._listing_catalog to authenticated, service_role;

-- ===== One-time backfill from the legacy tables (current values) =====
-- Sellers first (names for the views), then catalog state, then the latest check and MAP rules.
do $$
declare v_run text := 'core_offer_catalog_state_backfill:' || to_char(now(), 'YYYY-MM-DD"T"HH24:MI:SS');
begin
  perform core.record_offers('fender', v_run, null,
    (select jsonb_agg(to_jsonb(s)) from command.fmic_sellers s),
    (select jsonb_agg(to_jsonb(c)) from command.fmic_electric_catalog c));
  perform core.record_offers('ledlenser', v_run, null,
    (select jsonb_agg(to_jsonb(s)) from ledlenser.sellers s),
    (select jsonb_agg(to_jsonb(c)) from ledlenser.catalog c));
  perform core._sync_listing_map(t.id, 'command.fmic_retail_buybox_map', (select jsonb_agg(to_jsonb(m)) from command.fmic_retail_buybox_map m))
  from core.tenant t where t.client_key = 'fender';
  perform core._record_offer_checks(t.id, (select jsonb_agg(to_jsonb(m)) from command.fmic_retail_buybox_map m))
  from core.tenant t where t.client_key = 'fender';
  perform core._sync_listing_map(t.id, 'ledlenser.retail_buybox_map', (select jsonb_agg(to_jsonb(m)) from ledlenser.retail_buybox_map m))
  from core.tenant t where t.client_key = 'ledlenser';
  perform core._record_offer_checks(t.id, (select jsonb_agg(to_jsonb(m)) from ledlenser.retail_buybox_map m))
  from core.tenant t where t.client_key = 'ledlenser';
end $$;

notify pgrst, 'reload schema';
