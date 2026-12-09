-- Core migration Phase 5 (20261209153339): the catalog, content, spec readiness and findability views in
-- core_read map core rows to the canvas columns (brand-neutral names), apply the tenant's listing scope and
-- catalog category settings from client_config, keep the latest reading, give each organization only its own
-- tenant's rows, refuse anon, and run as the caller. Rolled back at the end.
\set ON_ERROR_STOP 1
begin;

create temporary table actor (who text primary key, role text, uid uuid);
insert into actor values
  ('anon', 'anon', null),
  ('a_member', 'authenticated', '00000000-0000-0000-0000-0000000000a2'),
  ('b_admin', 'authenticated', '00000000-0000-0000-0000-0000000000b1'),
  ('staff', 'authenticated', '00000000-0000-0000-0000-0000000000c1');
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

-- ===== Fixtures =====
-- Ledlenser keeps only listings on the brand sheet or naming its own brand; Fender's category comes from a product attribute.
update core.tenant set client_config = client_config || '{"listing_scope": "client_brand"}' where client_key = 'ledlenser';
update core.tenant set client_config = client_config
  || '{"catalog_category_attribute": "product_subtype", "catalog_group_source": "division"}' where client_key = 'fender';
insert into core.competitor_brand (tenant_id, name, is_client_brand, match_terms)
select id, 'TestBrandL', true, array['led lenser'] from core.tenant where client_key = 'ledlenser'
on conflict do nothing;

-- L1 on the brand sheet, L2 names the brand ("Led-Lenser"), L3 neither; L4 has no live offer; F1 is Fender's.
insert into core.listing (tenant_id, retailer, external_id, title, category, first_seen_at)
select t.id, 'amazon', v.asin, v.title, 'Lights', '2026-01-02 00:00+00'
from core.tenant t join (values ('ledlenser', 'BTSPEC0L1', 'Sheet lamp'), ('ledlenser', 'BTSPEC0L2', 'Led-Lenser P7 torch'),
  ('ledlenser', 'BTSPEC0L3', 'Other torch'), ('ledlenser', 'BTSPEC0L4', 'Ledlenser out of stock'),
  ('fender', 'BTSPEC0F1', 'Test guitar')) v(ck, asin, title) on v.ck = t.client_key;
insert into core.product (tenant_id, sku, title, division, category_path, attributes)
select t.id, v.sku, v.title, v.division, v.path, v.attrs
from core.tenant t join (values
  ('ledlenser', 'TSKU-L1', ' Sheet Lamp ', 'Lanterns', array['Lanterns', 'ML Series'], '{}'::jsonb),
  ('fender', 'TSKU-F1', 'Test Strat', 'Guitars', array['Guitars', 'Electric Guitars', 'Player'], '{"product_subtype": "Electric Guitars"}'::jsonb)
) v(ck, sku, title, division, path, attrs) on v.ck = t.client_key;
insert into core.listing_product (listing_id, product_id, tenant_id, match_method)
select l.id, p.id, l.tenant_id, 'test' from core.listing l join core.product p on p.tenant_id = l.tenant_id
where (l.external_id, p.sku) in (('BTSPEC0L1', 'TSKU-L1'), ('BTSPEC0F1', 'TSKU-F1'));

insert into core.seller (marketplace, seller_key) values ('amazon', 'TESTSPECSELLER') on conflict do nothing;
insert into core.offer_observation (tenant_id, listing_id, observed_at, offer_status, seller_id)
select l.tenant_id, l.id, now() - interval '1 hour',
       case when l.external_id = 'BTSPEC0L4' then 'No Active Offer' else '3P Confirmed' end,
       case when l.external_id <> 'BTSPEC0L4' then (select id from core.seller where seller_key = 'TESTSPECSELLER') end
from core.listing l where l.external_id like 'BTSPEC0%';
-- The flags read the catalog state (20261209155410): Buy Box seller id and current price, as the legacy catalog.
insert into core.listing_catalog_state (listing_id, tenant_id, buybox_seller_key, current_price_cents)
select l.id, l.tenant_id, case when l.external_id <> 'BTSPEC0L4' then 'TESTSPECSELLER' end,
       case when l.external_id <> 'BTSPEC0L4' then 4999 end
from core.listing l where l.external_id like 'BTSPEC0%';

-- Spec readiness: an older and a newer Amazon reading for L1; a brand-site reading only with the newer one.
insert into core.spec_observation (tenant_id, listing_id, observed_at, surface, page_url, page_found, fields_found, fields, completeness, detail)
select l.tenant_id, l.id, v.t::timestamptz, v.surface, v.url, v.found, v.ff, v.fields, v.c, v.detail
from core.listing l join (values
  ('BTSPEC0L1', '2026-12-01 10:00+00', 'amazon', null, true, array['lumens'], '{"lumens": "100"}'::jsonb, 0.2500,
   '{"title": "old", "fields_found": 1, "fields_expected": 4, "missing_fields": "a;b;c"}'::jsonb),
  ('BTSPEC0L1', '2026-12-05 10:00+00', 'amazon', null, true, array['lumens', 'weight'], '{"lumens": "200", "weight": "90 g"}'::jsonb, 0.5000,
   '{"title": "Sheet lamp", "category": "Lights", "fields_found": 2, "fields_expected": 4, "missing_fields": "ip_rating;battery",
     "collector_version": "test_v1", "gtin": "123", "aplus_state": "present", "bullet_count": 5, "image_count": 7}'::jsonb),
  ('BTSPEC0L1', '2026-12-05 10:00+00', 'brand_site', 'https://brand.example/l1', true, array['lumens'], '{"lumens": "200"}'::jsonb, 0.7500,
   '{"fields_found": 3, "fields_expected": 4, "missing_fields": "battery", "page_source": "search", "rating_markup": true}'::jsonb),
  ('BTSPEC0L3', '2026-12-05 10:00+00', 'amazon', null, true, null, '{}'::jsonb, 0.1000, '{"title": "Other torch"}'::jsonb),
  ('BTSPEC0F1', '2026-12-05 10:00+00', 'amazon', null, true, null, '{}'::jsonb, 1.0000, '{"title": "Test guitar"}'::jsonb)
) v(asin, t, surface, url, found, ff, fields, c, detail) on v.asin = l.external_id;

-- Findability: L1 succeeded first, then its latest attempt found nothing; L2 never checked.
insert into core.spec_observation (tenant_id, listing_id, observed_at, surface, page_url, page_found, fields, detail)
select l.tenant_id, l.id, v.t::timestamptz, 'web_page', v.url, v.found, '{}'::jsonb, v.detail
from core.listing l join (values
  ('BTSPEC0L1', '2026-12-02 10:00+00', 'https://brand.example/l1', true,
   '{"findability_state": "exact_official_product", "canonical_url": "https://brand.example/l1c", "match_explanation": "sku on page",
     "catalog_identity_hash": "h1", "schema_fields_present": ["name"]}'::jsonb),
  ('BTSPEC0L1', '2026-12-06 10:00+00', 'https://brand.example/search', false,
   '{"findability_state": "completed_not_found", "browser_outcome": "tried search", "catalog_identity_hash": "h1", "http_status": 200}'::jsonb)
) v(asin, t, url, found, detail) on v.asin = l.external_id;

-- Content: two snapshots for L1 (latest wins), one for L4 (no live offer).
insert into core.content_snapshot (tenant_id, listing_id, observed_at, content_hash, title, image_count, video_count, aplus_state, attributes)
select l.tenant_id, l.id, v.t::timestamptz, v.h, 'x', v.ic, 0, v.aplus, v.attrs
from core.listing l join (values
  ('BTSPEC0L1', '2026-11-20 10:00+00', 'h-old', 3, null, '{"bullet_count": 2}'::jsonb),
  ('BTSPEC0L1', '2026-12-03 10:00+00', 'h-new', 6, 'absent', '{"bullet_count": 4, "video_state": "absent", "product_type_name": " FLASHLIGHT ", "item_type_keyword": ""}'::jsonb),
  ('BTSPEC0L4', '2026-12-03 10:00+00', 'h-l4', 1, null, '{}'::jsonb)
) v(asin, t, h, ic, aplus, attrs) on v.asin = l.external_id;

-- ===== Mapping =====
do $$
declare r record;
begin
  -- Spec readiness: newest Amazon reading with the brand-site one taken at the same time; in-scope listings only.
  select * into strict r from core_read.canvas_spec_readiness where asin = 'BTSPEC0L1';
  if (r.client_key, r.title, r.amazon_fields_found, r.amazon_fields_expected, r.amazon_completeness_pct, r.amazon_missing_fields,
      r.brand_site_url, r.brand_site_found, r.brand_site_fields_found, r.brand_site_completeness_pct, r.brand_site_page_source,
      r.brand_site_rating_markup, r.checked_at, r.collector_version, r.amazon_gtin, r.amazon_bullet_count, r.amazon_spec_values)
     is distinct from ('ledlenser'::text, 'Sheet lamp'::text, 2, 4, 50::double precision, 'ip_rating;battery'::text,
      'https://brand.example/l1'::text, true, 3, 75::double precision, 'search'::text, true, '2026-12-05 10:00+00'::timestamptz,
      'test_v1'::text, '123'::text, 5, '{"lumens": "200", "weight": "90 g"}'::jsonb) then
    raise exception 'spec readiness mapping wrong: %', row_to_json(r);
  end if;
  if exists (select 1 from core_read.canvas_spec_readiness where asin = 'BTSPEC0L3') then
    raise exception 'out-of-scope Ledlenser listing shown';
  end if;
  -- No brand-site reading: found is false; a non-object spec value set reads as null.
  select * into strict r from core_read.canvas_spec_readiness where asin = 'BTSPEC0F1';
  if (r.client_key, r.brand_site_found, r.brand_site_url, r.amazon_spec_values, r.amazon_completeness_pct)
     is distinct from ('fender'::text, false, null::text, null::jsonb, 100::double precision) then
    raise exception 'fender spec readiness wrong: %', row_to_json(r);
  end if;

  -- Missing fields: Amazon and brand-site counts per tenant.
  if (select string_agg(source || ':' || field || ':' || sku_count, ',' order by source, field)
      from core_read.canvas_spec_missing_fields where client_key = 'ledlenser')
     is distinct from 'amazon:battery:1,amazon:ip_rating:1,brand_site:battery:1' then
    raise exception 'missing fields wrong: %', (select string_agg(source || ':' || field || ':' || sku_count, ',')
      from core_read.canvas_spec_missing_fields where client_key = 'ledlenser');
  end if;

  -- Findability: latest attempt, last success from the earlier one; L2 in scope but not checked; L3 out of scope.
  select * into strict r from core_read.canvas_spec_findability where asin = 'BTSPEC0L1';
  if (r.latest_state, r.latest_attempt_at, r.last_success_state, r.last_success_url, r.last_success_at,
      r.last_success_explanation, r.last_success_present_fields, r.counts_as_confirmed, r.prior_success_latest_completed_not_found,
      r.success_needs_review, r.counts_as_attempted, r.http_status, r.on_brand_sheet)
     is distinct from ('completed_not_found'::text, '2026-12-06 10:00+00'::timestamptz, 'exact_official_product'::text,
      'https://brand.example/l1c'::text, '2026-12-02 10:00+00'::timestamptz, 'sku on page'::text, '["name"]'::jsonb,
      false, true, true, true, 200, true) then
    raise exception 'findability mapping wrong: %', row_to_json(r);
  end if;
  select * into strict r from core_read.canvas_spec_findability where asin = 'BTSPEC0L2';
  if (r.latest_state, r.counts_as_unchecked, r.counts_as_attempted, r.on_brand_sheet)
     is distinct from ('not_checked'::text, true, false, false) then
    raise exception 'unchecked listing wrong: %', row_to_json(r);
  end if;
  if exists (select 1 from core_read.canvas_spec_findability where asin = 'BTSPEC0L3') then
    raise exception 'out-of-scope listing in findability';
  end if;
  if (select tried_pages || '|' || closest_page_url from core_read.canvas_spec_findability_reasons where asin = 'BTSPEC0L1')
     is distinct from 'tried search|https://brand.example/search' then
    raise exception 'findability reasons wrong';
  end if;
  if (select catalog_added_at from core_read.canvas_findability_unchecked_context where asin = 'BTSPEC0L2')
     is distinct from '2026-01-02 00:00+00'::timestamptz then
    raise exception 'unchecked context wrong';
  end if;

  -- Listing content: latest snapshot, live-page state from spec readiness wins; no live offer means no row.
  select * into strict r from core_read.canvas_listing_content where asin = 'BTSPEC0L1';
  if (r.client_key, r.title, r.bullet_count, r.image_count, r.aplus_state, r.aplus_source, r.video_state, r.video_source, r.content_checked_at)
     is distinct from ('ledlenser'::text, 'Sheet lamp'::text, 4, 6, 'present'::text, 'live_page'::text, 'absent'::text, 'keepa'::text,
      '2026-12-03 10:00+00'::timestamptz) then
    raise exception 'listing content wrong: %', row_to_json(r);
  end if;
  if exists (select 1 from core_read.canvas_listing_content where asin = 'BTSPEC0L4') then
    raise exception 'listing without a live offer in listing content';
  end if;
  if (select product_type || '|' || coalesce(item_type_keyword, 'null') from core_read.canvas_amazon_product_types where asin = 'BTSPEC0L1')
     is distinct from 'FLASHLIGHT|null' then
    raise exception 'product types wrong';
  end if;

  -- Catalog category: Ledlenser default (division, whole path); Fender from its settings (attribute, division).
  if (select catalog_category || '|' || catalog_group || '|' || catalog_ref || '|' || catalog_name
      from core_read.canvas_listing_catalog_category where asin = 'BTSPEC0L1')
     is distinct from 'Lanterns|Lanterns > ML Series|TSKU-L1|Sheet Lamp' then
    raise exception 'ledlenser catalog category wrong';
  end if;
  if (select catalog_category || '|' || catalog_group || '|' || catalog_ref
      from core_read.canvas_listing_catalog_category where asin = 'BTSPEC0F1')
     is distinct from 'Electric Guitars|Guitars|TSKU-F1' then
    raise exception 'fender catalog category wrong';
  end if;
end $$;

-- Without the scope setting every listing with a Buy Box seller counts.
do $$
begin
  update core.tenant set client_config = client_config - 'listing_scope' where client_key = 'ledlenser';
  if not exists (select 1 from core_read.canvas_spec_findability where asin = 'BTSPEC0L3') then
    raise exception 'listing_scope absent should keep every listing';
  end if;
  update core.tenant set client_config = client_config || '{"listing_scope": "client_brand"}' where client_key = 'ledlenser';
end $$;

-- ===== Access =====
do $$
declare
  r record; got text; v text;
  q text := 'select coalesce(string_agg(asin, '','' order by asin), '''') from %s where asin like ''BTSPEC0%%''';
begin
  for r in select * from (values
      ('anon', null),
      ('a_member', 'BTSPEC0F1'),
      ('b_admin', 'BTSPEC0L1,BTSPEC0L2'),
      ('staff', 'BTSPEC0F1,BTSPEC0L1,BTSPEC0L2')) x(who, expected) loop
    got := pg_temp.query_as(r.who, format(q, 'core_read.canvas_spec_findability'));
    if got is distinct from r.expected then raise exception '% findability: expected %, got %', r.who, r.expected, got; end if;
  end loop;
  if pg_temp.query_as('a_member', format(q, 'core_read.canvas_spec_readiness')) is distinct from 'BTSPEC0F1' then
    raise exception 'fender member spec readiness';
  end if;
  if pg_temp.query_as('b_admin', format(q, 'core_read.canvas_listing_content')) is distinct from 'BTSPEC0L1' then
    raise exception 'ledlenser admin listing content';
  end if;
  -- Every view is security_invoker, closed to anon, open to authenticated and service_role.
  foreach v in array array['_spec_listing', '_spec_latest', '_findability_current', 'canvas_listing_content',
    'canvas_listing_catalog_category', 'canvas_amazon_product_types', 'canvas_spec_readiness', 'canvas_spec_missing_fields',
    'canvas_spec_findability', 'canvas_spec_findability_reasons', 'canvas_findability_unchecked_context'] loop
    if not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
                   where n.nspname = 'core_read' and c.relname = v and 'security_invoker=true' = any (c.reloptions)) then
      raise exception 'core_read.% is not security_invoker', v;
    end if;
    if has_table_privilege('anon', 'core_read.' || v, 'select') then raise exception 'anon can read core_read.%', v; end if;
    if not has_table_privilege('authenticated', 'core_read.' || v, 'select')
       or not has_table_privilege('service_role', 'core_read.' || v, 'select') then
      raise exception 'core_read.% missing grants', v;
    end if;
    if pg_temp.query_as('anon', format('select count(*)::text from core_read.%I', v)) is not null then
      raise exception 'anon read core_read.%', v;
    end if;
  end loop;
end $$;

rollback;
