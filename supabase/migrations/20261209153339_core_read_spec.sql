-- Core migration Phase 5: catalog, content, spec readiness and findability read views over core
-- (docs/core-migration.md, Phase 5).
--
-- ADDITIVE ONLY. Adds 3 helper views and 8 dashboard views in core_read. No existing object changes.
-- Applied to prod 9 Dec 2026 15:33 UTC by Claude for Brian Watson (version 20261209153339).
--
-- Every view is security_invoker (core RLS decides which tenants a signed-in user sees), readable by
-- authenticated and service_role only, starts with client_key, then the columns of the current canvas
-- view under the brand-neutral (Ledlenser) names and types.
--
--   core_read._spec_listing            one row per Amazon listing with the flags the canvas views filter on
--   core_read._spec_latest             latest spec readiness per listing (Amazon + brand-site observation)
--   core_read._findability_current     latest findability attempt per listing plus its last success
--   core_read.canvas_listing_content, canvas_listing_catalog_category, canvas_amazon_product_types,
--   canvas_spec_readiness, canvas_spec_missing_fields, canvas_spec_findability,
--   canvas_spec_findability_reasons, canvas_findability_unchecked_context
--
-- Rules that replace legacy columns core does not hold (see the Phase 5 report):
--   * "Has a Buy Box seller" (legacy catalog.buybox_seller is not null) = the listing's latest
--     core.offer_observation has a seller. "Has a price" (legacy catalog.current_price > 0) = the latest
--     offer's status is not 'No Active Offer'.
--   * Listing scope per tenant: client_config.listing_scope = 'client_brand' keeps only listings matched to
--     a product (on the brand sheet) or whose title names one of the tenant's own brands
--     (core.competitor_brand.is_client_brand match_terms, compared without spaces or punctuation).
--     Absent or 'all' keeps every listing.
--   * Catalog category per tenant: client_config.catalog_category_attribute names the product attribute
--     used as catalog_category (absent: product.division); client_config.catalog_group_source = 'division'
--     uses product.division as catalog_group (absent: the category path joined with ' > ').
--
-- Undo:
--   drop view core_read.canvas_findability_unchecked_context, core_read.canvas_spec_findability_reasons,
--     core_read.canvas_spec_findability, core_read.canvas_spec_missing_fields, core_read.canvas_spec_readiness,
--     core_read.canvas_amazon_product_types, core_read.canvas_listing_catalog_category,
--     core_read.canvas_listing_content;
--   drop view core_read._findability_current, core_read._spec_latest;
--   drop view core_read._spec_listing;

-- ===== Helpers =====

create view core_read._spec_listing with (security_invoker = true) as
with lo as (
  select distinct on (o.listing_id) o.listing_id, o.seller_id, o.offer_status
  from core.offer_observation o
  order by o.listing_id, o.observed_at desc
)
select t.client_key, l.tenant_id, l.id as listing_id, l.external_id, l.title, l.category, l.first_seen_at,
       lo.seller_id is not null as has_featured_seller,
       coalesce(lo.offer_status <> 'No Active Offer', false) as has_live_offer,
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
left join lo on lo.listing_id = l.id
where l.retailer = 'amazon';

create view core_read._spec_latest with (security_invoker = true) as
with a as (
  select distinct on (o.listing_id) o.*
  from core.spec_observation o
  where o.surface = 'amazon'
  order by o.listing_id, o.observed_at desc
)
select s.client_key, s.tenant_id, s.listing_id,
       s.external_id::varchar as asin,
       a.detail->>'title' as title,
       (a.detail->>'category')::varchar as category,
       a.page_found as amazon_checked,
       (a.detail->>'fields_found')::integer as amazon_fields_found,
       (a.detail->>'fields_expected')::integer as amazon_fields_expected,
       (a.completeness * 100)::double precision as amazon_completeness_pct,
       a.detail->>'missing_fields' as amazon_missing_fields,
       b.page_url as brand_site_url,
       case when b.id is null then false else b.page_found end as brand_site_found,
       (b.detail->>'fields_found')::integer as brand_site_fields_found,
       (b.detail->>'fields_expected')::integer as brand_site_fields_expected,
       (b.completeness * 100)::double precision as brand_site_completeness_pct,
       b.detail->>'missing_fields' as brand_site_missing_fields,
       a.observed_at as checked_at,
       a.detail->>'collector_version' as collector_version,
       b.detail->>'page_source' as brand_site_page_source,
       b.detail->>'identity_match' as brand_site_identity_match,
       b.detail->>'variant_sku' as brand_site_variant_sku,
       case when b.fields_found is not null then b.fields end as brand_site_spec_values,
       (b.detail->>'rating_markup')::boolean as brand_site_rating_markup,
       case when a.fields_found is not null then a.fields end as amazon_spec_values,
       a.detail->>'gtin' as amazon_gtin,
       a.detail->>'mpn' as amazon_mpn,
       a.detail->>'aplus_state' as amazon_aplus_state,
       (a.detail->>'aplus_image_count')::integer as amazon_aplus_image_count,
       a.detail->>'video_state' as amazon_video_state,
       (a.detail->>'bullet_count')::integer as amazon_bullet_count,
       (a.detail->>'image_count')::integer as amazon_image_count
from a
join core_read._spec_listing s on s.listing_id = a.listing_id
left join core.spec_observation b
  on b.listing_id = a.listing_id and b.surface = 'brand_site' and b.observed_at = a.observed_at
where s.has_featured_seller and s.in_scope;

create view core_read._findability_current with (security_invoker = true) as
with w as (
  select o.* from core.spec_observation o where o.surface = 'web_page'
), latest as (
  select distinct on (w.listing_id) w.* from w order by w.listing_id, w.observed_at desc
), success as (
  select distinct on (w.listing_id) w.* from w
  where w.detail->>'findability_state' in ('exact_official_product', 'official_family_page')
  order by w.listing_id, w.observed_at desc
)
select f.tenant_id, f.listing_id,
       f.observed_at as attempt_at,
       f.detail->>'findability_state' as findability_state,
       f.detail->>'canonical_url' as canonical_url,
       f.page_url as resolved_url,
       f.detail->>'source_method' as source_method,
       f.detail->>'match_confidence' as match_confidence,
       f.detail->>'match_explanation' as match_explanation,
       f.detail->>'last_error' as last_error,
       f.detail->>'product_kind' as product_kind,
       f.detail->>'schema_profile' as schema_profile,
       f.detail->'schema_fields_present' as schema_fields_present,
       f.detail->'schema_fields_missing' as schema_fields_missing,
       f.detail->>'catalog_identity_hash' as catalog_identity_hash,
       f.detail->>'variant_sku' as variant_sku,
       f.detail->>'collector_version' as collector_version,
       (f.detail->>'http_status')::integer as http_status,
       f.detail->>'browser_outcome' as browser_outcome,
       f.detail->>'jsonld_status' as jsonld_status,
       s.detail->>'findability_state' as last_success_state,
       coalesce(s.detail->>'canonical_url', s.page_url) as last_success_url,
       s.detail->>'variant_sku' as last_success_variant_sku,
       s.observed_at as last_success_at,
       s.detail->>'catalog_identity_hash' as last_success_identity_hash,
       s.detail->>'match_explanation' as last_success_explanation,
       s.detail->>'schema_profile' as last_success_schema_profile,
       s.detail->'schema_fields_present' as last_success_fields_present,
       s.detail->'schema_fields_missing' as last_success_fields_missing
from latest f
left join success s on s.listing_id = f.listing_id;

-- ===== Catalog and content =====

create view core_read.canvas_listing_content with (security_invoker = true) as
with c as (
  select distinct on (cs.listing_id) cs.*
  from core.content_snapshot cs
  order by cs.listing_id, cs.observed_at desc
)
select s.client_key,
       s.external_id as asin,
       s.title,
       (c.attributes->>'bullet_count')::integer as bullet_count,
       c.image_count,
       (c.attributes->>'main_image_px')::integer as main_image_px,
       coalesce(sl.amazon_aplus_state, c.aplus_state, 'not_collected') as aplus_state,
       (c.attributes->>'aplus_module_count')::integer as aplus_module_count,
       coalesce(sl.amazon_video_state, c.attributes->>'video_state', 'not_collected') as video_state,
       c.video_count,
       -- Core keeps a snapshot only when content changes, so both times are when the content last changed.
       c.observed_at as content_checked_at,
       c.observed_at as checked_at,
       case when sl.amazon_aplus_state is not null then 'live_page'
            when c.aplus_state is not null then 'keepa' end as aplus_source,
       case when sl.amazon_video_state is not null then 'live_page'
            when c.attributes->>'video_state' is not null then 'keepa' end as video_source
from c
join core_read._spec_listing s on s.listing_id = c.listing_id
left join core_read._spec_latest sl on sl.listing_id = c.listing_id
where s.has_live_offer;

create view core_read.canvas_listing_catalog_category with (security_invoker = true) as
with m as (
  select distinct on (lp.listing_id) lp.listing_id, p.*
  from core.listing_product lp
  join core.product p on p.id = lp.product_id
  order by lp.listing_id, lp.match_confidence desc nulls last, p.sku
)
select t.client_key,
       l.external_id as asin,
       case when t.client_config ? 'catalog_category_attribute'
            then nullif(btrim(m.attributes->>(t.client_config->>'catalog_category_attribute')), '')
            else nullif(btrim(m.division), '') end as catalog_category,
       case when t.client_config->>'catalog_group_source' = 'division' then nullif(btrim(m.division), '')
            else nullif(array_to_string(m.category_path, ' > '), '') end as catalog_group,
       m.sku as catalog_ref,
       nullif(btrim(m.title), '') as catalog_name
from m
join core.listing l on l.id = m.listing_id and l.retailer = 'amazon'
join core.tenant t on t.id = l.tenant_id;

create view core_read.canvas_amazon_product_types with (security_invoker = true) as
with c as (
  select distinct on (cs.listing_id) cs.listing_id, cs.attributes
  from core.content_snapshot cs
  order by cs.listing_id, cs.observed_at desc
)
select t.client_key,
       l.external_id as asin,
       nullif(btrim(c.attributes->>'product_type_name'), '') as product_type,
       nullif(btrim(c.attributes->>'item_type_keyword'), '') as item_type_keyword
from c
join core.listing l on l.id = c.listing_id and l.retailer = 'amazon'
join core.tenant t on t.id = l.tenant_id;

-- ===== Spec readiness =====

create view core_read.canvas_spec_readiness with (security_invoker = true) as
select client_key, asin, title, category, amazon_checked, amazon_fields_found, amazon_fields_expected,
       amazon_completeness_pct, amazon_missing_fields, brand_site_url, brand_site_found, brand_site_fields_found,
       brand_site_fields_expected, brand_site_completeness_pct, brand_site_missing_fields, checked_at,
       collector_version, brand_site_page_source, brand_site_identity_match, brand_site_variant_sku,
       brand_site_spec_values, brand_site_rating_markup, amazon_spec_values, amazon_gtin, amazon_mpn,
       amazon_aplus_state, amazon_aplus_image_count, amazon_video_state, amazon_bullet_count, amazon_image_count
from core_read._spec_latest;

create view core_read.canvas_spec_missing_fields with (security_invoker = true) as
select s.client_key, 'amazon'::text as source, f.f as field, count(*) as sku_count
from core_read._spec_latest s,
     lateral unnest(string_to_array(nullif(s.amazon_missing_fields, ''), ';')) f(f)
where f.f <> ''
group by s.client_key, f.f
union all
select s.client_key, 'brand_site'::text, f.f, count(*)
from core_read._spec_latest s,
     lateral unnest(string_to_array(nullif(s.brand_site_missing_fields, ''), ';')) f(f)
where s.brand_site_found and f.f <> ''
group by s.client_key, f.f;

-- ===== Findability =====

create view core_read.canvas_spec_findability with (security_invoker = true) as
select s.client_key,
       s.external_id::varchar as asin,
       s.title,
       s.category,
       coalesce(f.findability_state, 'not_checked') as latest_state,
       f.attempt_at as latest_attempt_at,
       f.canonical_url as latest_canonical_url,
       f.variant_sku as latest_variant_sku,
       f.last_success_state,
       f.last_success_url,
       f.last_success_variant_sku,
       f.last_success_at,
       f.last_success_explanation,
       f.last_success_schema_profile,
       f.last_success_fields_present as last_success_present_fields,
       f.last_success_fields_missing as last_success_missing_applicable_fields,
       f.product_kind,
       f.match_confidence as confidence,
       f.match_explanation as explanation,
       f.source_method,
       f.last_error as latest_failure,
       f.schema_profile,
       f.schema_fields_present as present_fields,
       f.schema_fields_missing as missing_applicable_fields,
       f.catalog_identity_hash,
       f.last_success_identity_hash,
       f.collector_version,
       f.http_status,
       f.last_success_at is not null
         and (coalesce(f.findability_state, 'not_checked') <> all (array['exact_official_product', 'official_family_page'])
              or f.catalog_identity_hash is distinct from f.last_success_identity_hash
              or f.last_success_at < now() - interval '180 days') as success_needs_review,
       coalesce(f.findability_state = any (array['exact_official_product', 'official_family_page']), false) as counts_as_confirmed,
       coalesce(f.findability_state = any (array['exact_official_product', 'official_family_page', 'ambiguous_candidate',
                                                 'completed_not_found']), false) as counts_as_finished_search,
       coalesce(f.findability_state = 'ambiguous_candidate', false) as counts_as_ambiguous,
       coalesce(f.findability_state = 'blocked', false) as counts_as_blocked,
       coalesce(f.findability_state = 'timeout', false) as counts_as_timeout,
       coalesce(f.findability_state = 'parse_failure', false) as counts_as_parse_failure,
       f.listing_id is null or f.findability_state = 'not_checked' as counts_as_unchecked,
       f.last_success_url is not null and f.findability_state = any (array['blocked', 'timeout', 'parse_failure']) as prior_success_latest_failed,
       f.last_success_url is not null and f.findability_state = 'completed_not_found' as prior_success_latest_completed_not_found,
       f.last_success_url is not null and f.findability_state = 'ambiguous_candidate' as prior_success_latest_ambiguous,
       f.jsonld_status,
       true as counts_as_eligible,
       f.listing_id is not null as counts_as_attempted,
       coalesce(f.findability_state = 'completed_not_found', false) as counts_as_completed_not_found,
       coalesce(f.findability_state = 'unsupported_product_type', false) as counts_as_unsupported,
       s.on_brand_sheet
from core_read._spec_listing s
left join core_read._findability_current f on f.listing_id = s.listing_id
where s.has_featured_seller and s.in_scope;

create view core_read.canvas_spec_findability_reasons with (security_invoker = true) as
select t.client_key,
       l.external_id::varchar as asin,
       f.browser_outcome as tried_pages,
       f.resolved_url as closest_page_url
from core_read._findability_current f
join core.listing l on l.id = f.listing_id
join core.tenant t on t.id = f.tenant_id
where f.findability_state = any (array['completed_not_found', 'ambiguous_candidate']);

-- Findability skips (legacy spec_findability_skip) have no core table yet: the skip columns are null.
create view core_read.canvas_findability_unchecked_context with (security_invoker = true) as
select s.client_key,
       s.external_id::varchar as asin,
       s.first_seen_at as catalog_added_at,
       null::text as latest_skip_reason,
       null::text as latest_skip_detail,
       null::timestamptz as latest_skip_at
from core_read._spec_listing s
where s.has_featured_seller and s.in_scope;

-- ===== Grants =====

do $$
declare v text;
begin
  foreach v in array array['_spec_listing', '_spec_latest', '_findability_current', 'canvas_listing_content',
    'canvas_listing_catalog_category', 'canvas_amazon_product_types', 'canvas_spec_readiness',
    'canvas_spec_missing_fields', 'canvas_spec_findability', 'canvas_spec_findability_reasons',
    'canvas_findability_unchecked_context'] loop
    execute format('revoke all on core_read.%I from public, anon', v);
    execute format('grant select on core_read.%I to authenticated, service_role', v);
  end loop;
end $$;

comment on view core_read._spec_listing is
  'Phase 5 helper: Amazon listings with the flags the spec views filter on (latest offer has a seller / a live offer, on the brand sheet, in the tenant''s listing scope).';
comment on view core_read._spec_latest is
  'Phase 5 helper: latest spec readiness per in-scope listing with a Buy Box seller (Amazon observation plus the brand-site one taken at the same time).';
comment on view core_read._findability_current is
  'Phase 5 helper: latest findability attempt per listing and its last success (replaces spec_findability_current).';
