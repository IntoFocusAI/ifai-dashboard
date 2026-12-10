-- Core migration Phase 5, group "retail": retail prices, MAP and Buy Box read views over core
-- (docs/core-migration.md, Phase 5).
--
-- ADDITIVE ONLY. Creates 7 views in core_read (one per canvas view the app reads) and 5 helper views. No existing
-- table, view, function, grant or row changes. The app does not read core_read yet.
--
--   core_read.canvas_retailers              <- public/ledlenser.canvas_retailers
--   core_read.canvas_retail_prices          <- canvas_retail_prices
--   core_read.canvas_retail_price_history   <- canvas_retail_price_history
--   core_read.canvas_price_match_checks     <- canvas_price_match_checks
--   core_read.canvas_price_matches          <- canvas_price_matches
--   core_read.canvas_retail_listings        <- canvas_retail_listings (Fender's mf_* columns kept; null for others)
--   core_read.canvas_withheld_offer_sellers <- canvas_withheld_offer_sellers
--
-- Helpers (same security rules): _retail_check (retailer checks in core in the legacy row shape), _listing_map (the
-- listing MAP in force), _latest_offer (latest Featured Offer reading per listing), and two legacy readers,
-- _legacy_catalog and _legacy_seller.
--
-- Every view is security_invoker: core's RLS (command.can_read_organization per tenant) and the legacy tables' own
-- RLS decide which tenants' rows a signed-in user sees. SELECT for authenticated and service_role only.
--
-- Read from legacy because core has no table or column for it yet (gaps; each branch is matched to its tenant by
-- core.tenant.legacy_schema, so no client key is written here):
--   retailer list (command.retailers, ledlenser.retailers); price-match searches and results and the observations
--   they point at (command.price_match_*, command.retail_price_observations and the ledlenser_private twins);
--   catalog-harvest fields sales_rank, monthly_sold, offer_count_new, buybox_is_fba, extracted_at and the
--   withheld-offer seller read (command.fmic_electric_catalog, ledlenser.catalog); seller names
--   (command.fmic_sellers, ledlenser.sellers; core.seller is backend only).
--
-- Applied to prod 9 Dec 2026 15:36 UTC by Claude for Brian Watson (version 20261209153645).
--
-- Undo:
--   drop view core_read.canvas_withheld_offer_sellers, core_read.canvas_retail_listings, core_read.canvas_price_matches,
--     core_read.canvas_price_match_checks, core_read.canvas_retail_price_history, core_read.canvas_retail_prices,
--     core_read._retail_check, core_read.canvas_retailers, core_read._latest_offer, core_read._listing_map,
--     core_read._legacy_seller, core_read._legacy_catalog;

-- ===== Retailer list (gap: no core table) =====
create view core_read.canvas_retailers with (security_invoker = true) as
select t.client_key, r.slug, r.display_name, r.domains, r.map_channel, r.active, r.sort_order
from command.retailers r join core.tenant t on t.legacy_schema = 'command'
union all
select t.client_key, r.slug, r.display_name, r.domains, r.map_channel, r.active, r.sort_order
from ledlenser.retailers r join core.tenant t on t.legacy_schema = 'ledlenser';
comment on view core_read.canvas_retailers is
  'Phase 5: retailers each client watches. Gap: read from the legacy retailer lists (no core table yet).';

-- ===== Helper: retailer checks in core, in the legacy retail_price_observations shape =====
-- Channel back to the retailer slug (core stores the slug without hyphens); domain from the URL host, else the
-- retailer's first domain, else the channel (price-search rows with no retailer use the domain as channel).
-- Legacy source is not stored in core (core.source holds the collector), so it is derived from the collector name.
create view core_read._retail_check with (security_invoker = true) as
select p.tenant_id, t.client_key, p.id, p.listing_id, l.external_id::varchar(12) as asin, r.slug as retailer,
       coalesce(lower(regexp_replace(substring(p.url from '^https?://([^/?#]+)'), '^www\.', '')), r.domains[1],
                p.channel) as domain,
       p.observed_at, rr.detail->>'legacy_run_id' as run_id, p.source as collector, p.match_status as status,
       p.price_cents as item_cents, p.shipping_cents, p.msrp_cents, p.url, p.store_title as title,
       p.store_seller_name as seller, null::text as condition, p.match_confidence,
       case when p.source ~ 'price_search' then 'price_search'
            when p.source ~ 'backfill' then 'backfill'
            else 'retailer_checker' end as source
from core.price_observation p
join core.reading_run rr on rr.id = p.reading_run_id and rr.source = 'retail_price_check'
join core.tenant t on t.id = p.tenant_id
join core.listing l on l.id = p.listing_id
left join core_read.canvas_retailers r on r.client_key = t.client_key and replace(r.slug, '-', '') = p.channel;

-- ===== Helper: the listing MAP in force (the per-ASIN MAP staff keep) =====
create view core_read._listing_map with (security_invoker = true) as
select distinct on (r.listing_id) r.tenant_id, r.listing_id, r.map_price::numeric(10,2) as map_price
from core.product_price_rule r
where r.listing_id is not null and r.effective_from <= current_date
  and (r.effective_to is null or r.effective_to >= current_date)
order by r.listing_id, r.effective_from desc, r.loaded_at desc;

-- ===== Helper: latest Featured Offer reading per listing =====
create view core_read._latest_offer with (security_invoker = true) as
select distinct on (o.listing_id) o.tenant_id, o.listing_id, o.observed_at, o.offer_status,
       o.featured_offer_withheld, o.offer_price_cents, o.shipping_cents,
       o.detail->>'buybox_winner' as buybox_winner,
       o.detail->>'channels' as channels,
       o.detail->>'featured_offer_state' as featured_offer_state,
       o.detail->>'featured_offer_source' as featured_offer_source,
       (o.detail->>'featured_offer_checked_at')::timestamptz as featured_offer_checked_at,
       o.detail->>'featured_offer_last_error' as featured_offer_last_error,
       o.detail->>'competitive_external_price_state' as competitive_external_price_state,
       (o.detail->>'competitive_price_threshold_cents')::numeric::integer as competitive_price_threshold_cents,
       (o.detail->>'featured_offer_observed_price_cents')::numeric::integer as featured_offer_observed_price_cents,
       o.detail->>'featured_offer_observed_seller' as featured_offer_observed_seller
from core.offer_observation o
order by o.listing_id, o.observed_at desc;

-- ===== Helpers: legacy catalog-harvest fields and seller names (gaps) =====
create view core_read._legacy_catalog with (security_invoker = true) as
select t.id as tenant_id, t.client_key, c.asin::text as asin, c.buybox_seller::text as buybox_seller,
       c.buybox_is_fba, c.offer_count_new, c.sales_rank, c.monthly_sold, c.extracted_at,
       c.withheld_offer_seller_ids, c.withheld_offer_landed_cents, c.withheld_offer_checked_at
from command.fmic_electric_catalog c join core.tenant t on t.legacy_schema = 'command'
union all
select t.id, t.client_key, c.asin::text, c.buybox_seller::text, c.buybox_is_fba, c.offer_count_new, c.sales_rank,
       c.monthly_sold, c.extracted_at, c.withheld_offer_seller_ids, c.withheld_offer_landed_cents,
       c.withheld_offer_checked_at
from ledlenser.catalog c join core.tenant t on t.legacy_schema = 'ledlenser';

create view core_read._legacy_seller with (security_invoker = true) as
select t.id as tenant_id, s.seller_id::text as seller_id, s.seller_name
from command.fmic_sellers s join core.tenant t on t.legacy_schema = 'command'
union all
select t.id, s.seller_id::text, s.seller_name
from ledlenser.sellers s join core.tenant t on t.legacy_schema = 'ledlenser';

-- ===== canvas_retail_prices: latest priced/no_match check per listing and retailer =====
create view core_read.canvas_retail_prices with (security_invoker = true) as
with checks as (
  select * from core_read._retail_check where retailer is not null and source <> 'price_search'
), latest as (
  select distinct on (c.client_key, c.asin, c.retailer) c.*
  from checks c
  where c.status in ('priced', 'no_match')
  order by c.client_key, c.asin, c.retailer, c.observed_at desc, c.id desc
), attempts as (
  select c.client_key, c.asin, c.retailer, max(c.observed_at) as last_attempt_at
  from checks c group by 1, 2, 3
)
select l.client_key, l.asin, l.retailer, r.display_name, r.map_channel, r.active, r.sort_order, l.observed_at,
       a.last_attempt_at, l.status, l.item_cents, l.shipping_cents, l.msrp_cents,
       round(l.item_cents::numeric / 100.0, 2) as price, l.url, l.title, l.seller, l.condition, l.match_confidence,
       l.source, m.map_price,
       case when r.map_channel and l.status = 'priced' and m.map_price is not null
            then round(l.item_cents::numeric / 100.0, 2) - m.map_price end as leakage,
       coalesce(r.map_channel and l.status = 'priced' and m.map_price is not null
                and round(l.item_cents::numeric / 100.0, 2) < m.map_price, false) as is_below_map
from latest l
join core_read.canvas_retailers r on r.client_key = l.client_key and r.slug = l.retailer
join attempts a on a.client_key = l.client_key and a.asin = l.asin and a.retailer = l.retailer
left join core_read._listing_map m on m.listing_id = l.listing_id;

-- ===== canvas_retail_price_history: every retailer check =====
-- id is core's uuid (the legacy view's id is a bigint).
create view core_read.canvas_retail_price_history with (security_invoker = true) as
select c.client_key, c.id, c.asin, c.retailer, r.display_name, r.map_channel, c.domain, c.observed_at, c.status,
       c.item_cents, c.shipping_cents, c.msrp_cents, round(c.item_cents::numeric / 100.0, 2) as price, c.url, c.title,
       c.seller, c.condition, c.match_confidence, c.source, c.collector, c.run_id, m.map_price as current_map_price,
       case when r.map_channel and c.status = 'priced' and m.map_price is not null
            then round(c.item_cents::numeric / 100.0, 2) - m.map_price end as leakage_vs_current_map
from core_read._retail_check c
left join core_read.canvas_retailers r on r.client_key = c.client_key and r.slug = c.retailer
left join core_read._listing_map m on m.listing_id = c.listing_id;

-- ===== canvas_price_match_checks (gap: searches read from legacy; benchmark now from core) =====
create view core_read.canvas_price_match_checks with (security_invoker = true) as
with searches as (
  select t.client_key, x.id, x.asin, x.searched_at, x.benchmark_cents, x.provider, x.query_type, x.status,
         x.result_count, x.exact_count, x.kept_count, x.different_count
  from command.price_match_checks x join core.tenant t on t.legacy_schema = 'command'
  union all
  select t.client_key, x.id, x.asin, x.searched_at, x.benchmark_cents, x.provider, x.query_type, x.status,
         x.result_count, x.exact_count, x.kept_count, x.different_count
  from ledlenser_private.price_match_checks x join core.tenant t on t.legacy_schema = 'ledlenser'
), latest as (
  select distinct on (s.client_key, s.asin) s.* from searches s where s.status = 'searched'
  order by s.client_key, s.asin, s.searched_at desc, s.id desc
), attempts as (
  select distinct on (s.client_key, s.asin) s.client_key, s.asin, s.searched_at as last_attempt_at,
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
left join core.tenant t on t.client_key = a.client_key
left join core.listing cl on cl.tenant_id = t.id and cl.retailer = 'amazon' and cl.external_id = a.asin::text
left join core_read._latest_offer b on b.listing_id = cl.id;

-- ===== canvas_price_matches (gap: results and the observations they point at read from legacy) =====
create view core_read.canvas_price_matches with (security_invoker = true) as
with results as (
  select t.client_key, x.check_id, x.match_kind, x.verdict, x.verdict_reason, x.verdict_by, x.confidence,
         o.retailer, o.domain, o.url, o.title, o.seller, o.item_cents, o.shipping_cents, o.observed_at
  from command.price_match_results x
  join command.retail_price_observations o on o.id = x.observation_id
  join core.tenant t on t.legacy_schema = 'command'
  union all
  select t.client_key, x.check_id, x.match_kind, x.verdict, x.verdict_reason, x.verdict_by, x.confidence,
         o.retailer, o.domain, o.url, o.title, o.seller, o.item_cents, o.shipping_cents, o.observed_at
  from ledlenser_private.price_match_results x
  join ledlenser_private.retail_price_observations o on o.id = x.observation_id
  join core.tenant t on t.legacy_schema = 'ledlenser'
)
select c.client_key, c.asin, c.check_id, c.searched_at, c.search_benchmark_cents, c.current_benchmark_cents,
       c.benchmark_changed, x.retailer, r.display_name as retailer_name, x.domain, x.url, x.title, x.seller,
       x.item_cents, x.shipping_cents,
       case when x.shipping_cents is not null then x.item_cents + x.shipping_cents end as landed_cents,
       x.match_kind, x.verdict, x.verdict_reason, x.verdict_by, x.confidence, x.observed_at
from core_read.canvas_price_match_checks c
join results x on x.client_key = c.client_key and x.check_id = c.check_id
left join core_read.canvas_retailers r on r.client_key = x.client_key and r.slug = x.retailer;

-- ===== canvas_retail_listings: one row per listing with a Featured Offer reading =====
-- Walmart and Musician's Friend prices follow the checkers' drop-off rule (20261118180000): the last matched price
-- stays until 2 no_match checks in a row after it; failed checks do not count. Leakage is price minus the listing
-- MAP in force (never stored in core). The check time is the latest priced or no_match check. mf_* exist only in Fender's view; null for a tenant without that retailer.
create view core_read.canvas_retail_listings with (security_invoker = true) as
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
         (w.item_cents::numeric / 100)::numeric(10,2) as wmt_price, w.url as wmt_url, w.seller as wmt_seller,
         w.match_confidence as wmt_match_conf, wc.checked_at as wmt_checked_at,
         (f.item_cents::numeric / 100)::numeric(10,2) as mf_price, fc.checked_at as mf_checked_at,
         rk.review_count, lc.buybox_is_fba, lc.offer_count_new, lc.sales_rank, lc.monthly_sold, lc.extracted_at,
         s.seller_name
  from core_read._latest_offer o
  join core.listing l on l.id = o.listing_id
  join core.tenant t on t.id = l.tenant_id
  left join core_read._listing_map m on m.listing_id = l.id
  left join kept w on w.listing_id = l.id and w.retailer = 'walmart' and w.misses_after < 2
  left join last_check wc on wc.listing_id = l.id and wc.retailer = 'walmart'
  left join kept f on f.listing_id = l.id and f.retailer = 'musicians-friend' and f.misses_after < 2
  left join last_check fc on fc.listing_id = l.id and fc.retailer = 'musicians-friend'
  left join rank rk on rk.listing_id = l.id
  left join core_read._legacy_catalog lc on lc.tenant_id = l.tenant_id and lc.asin = l.external_id
  left join core_read._legacy_seller s on s.tenant_id = l.tenant_id and s.seller_id = o.buybox_winner
), calc as (
  select b.*, (b.offer_price - b.map_price)::numeric(10,2) as amz_leakage, b.wmt_price - b.map_price as wmt_leakage,
         (b.mf_price - b.map_price)::numeric(11,2) as mf_leakage
  from base b
)
select c.client_key, c.external_id::varchar(12) as asin, left(c.title, 150)::varchar(150) as model_name, c.title,
       c.category::varchar as category, c.is_bundle, c.parent_external_id::varchar as parent_asin,
       c.url as product_url, c.map_price, c.offer_price, c.amz_leakage, c.offer_status::varchar(50) as buybox_status,
       c.buybox_winner::varchar(100) as buybox_winner, c.buybox_winner::varchar as buybox_seller_id,
       c.seller_name as buybox_seller_name, c.buybox_is_fba, c.offer_count_new, c.sales_rank, c.monthly_sold,
       c.review_count as reviews_count, c.channels::varchar(50) as channels, null::varchar(255) as bundle_name,
       c.wmt_price, c.wmt_leakage, c.wmt_url, c.wmt_seller, c.wmt_match_conf::numeric as wmt_match_conf,
       c.wmt_checked_at, c.mf_price, c.mf_leakage, c.mf_checked_at,
       least(c.amz_leakage, c.wmt_leakage, c.mf_leakage) as worst_leakage,
       coalesce(c.amz_leakage, 0::numeric) < 0::numeric or coalesce(c.wmt_leakage, 0::numeric) < 0::numeric
         or coalesce(c.mf_leakage, 0::numeric) < 0::numeric as is_map_violation,
       greatest(c.observed_at, c.wmt_checked_at, c.mf_checked_at) as updated_at,
       c.competitive_price_threshold_cents, c.featured_offer_withheld,
       c.featured_offer_state = 'withheld' and c.competitive_external_price_state = 'present'
         and c.competitive_price_threshold_cents is not null and c.competitive_price_threshold_cents > 0
         and c.featured_offer_observed_price_cents is not null and c.featured_offer_observed_price_cents > 0
         and c.featured_offer_source = 'keepa' and c.featured_offer_checked_at is not null
         and (c.featured_offer_observed_price_cents + coalesce(c.shipping_cents, 0)) > c.competitive_price_threshold_cents
         as competitive_offer_suppressed,
       c.featured_offer_state, c.featured_offer_source, c.featured_offer_checked_at,
       null::timestamptz as featured_offer_attempted_at, c.featured_offer_last_error,
       c.competitive_external_price_state, c.featured_offer_observed_price_cents,
       c.shipping_cents as featured_offer_observed_shipping_cents, c.featured_offer_observed_seller,
       c.extracted_at as catalog_checked_at
from calc c;

-- ===== canvas_withheld_offer_sellers (gap: the withheld-offer seller read is a legacy catalog column) =====
create view core_read.canvas_withheld_offer_sellers with (security_invoker = true) as
select c.client_key, c.asin, c.withheld_offer_seller_ids as seller_ids,
       array(select nullif(btrim(s.seller_name), '')
             from unnest(c.withheld_offer_seller_ids) with ordinality u(seller_id, ord)
             left join core_read._legacy_seller s on s.tenant_id = c.tenant_id and s.seller_id = u.seller_id
             order by u.ord) as seller_names,
       c.withheld_offer_landed_cents as landed_cents, c.withheld_offer_checked_at as checked_at,
       o.featured_offer_state, o.featured_offer_observed_price_cents
from core_read._legacy_catalog c
left join core.listing l on l.tenant_id = c.tenant_id and l.retailer = 'amazon' and l.external_id = c.asin
left join core_read._latest_offer o on o.listing_id = l.id
where c.withheld_offer_checked_at is not null;

-- ===== Grants =====
do $$
declare v text;
begin
  foreach v in array array['canvas_retailers', '_retail_check', '_listing_map', '_latest_offer', '_legacy_catalog',
    '_legacy_seller', 'canvas_retail_prices', 'canvas_retail_price_history', 'canvas_price_match_checks',
    'canvas_price_matches', 'canvas_retail_listings', 'canvas_withheld_offer_sellers'] loop
    execute format('revoke all on core_read.%I from public, anon', v);
    execute format('grant select on core_read.%I to authenticated, service_role', v);
  end loop;
end $$;
