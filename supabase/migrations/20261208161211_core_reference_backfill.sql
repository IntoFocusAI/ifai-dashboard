-- Core multi-tenant migration, Phase 2: copy reference data into `core` (docs/core-migration.md).
--
-- ADDITIVE ONLY. Inserts rows into the new core.* and migration.* tables created by
-- 20261208160050_core_schema.sql. Reads command.*, ledlenser.* and sandbox.* and changes nothing
-- there: no legacy table, view, function, grant or row is altered. The dashboard and the
-- collectors keep using the legacy tables; nothing reads core yet.
--
-- Re-runnable: every insert skips rows already copied (natural keys or migration.crosswalk), so
-- running it again adds only what is new. Counts for each step go to migration.backfill_check.
--
-- What is copied (plan §5 Phase 2; mapping in rm-schema-mapping-old-to-new.md):
--   1. tenant           command.client_organizations + data/clients/<key>.json (as of 8 Dec 2026,
--                       without prompt_battery, which lives in the question store). The app keeps
--                       reading the JSON files until Phase 5.
--   2. competitor_brand command.client_brand_family (own brands) + the settings' competitors.
--   3. product          Fender: command.fmic_dealer_catalog (latest report per model number).
--                       Ledlenser: ledlenser.brand_catalog. Type-specific columns go to attributes.
--   4. product_identifier  sku, model number, UPC/GTIN (stored without leading zeros, as the
--                       Fender SKU map matches them). A value claimed by two products keeps the first.
--   5. listing          command.fmic_electric_catalog, ledlenser.catalog (retailer amazon).
--                       Current prices, ranks and Buy Box columns are observations (Phase 3).
--   6. listing_product  Fender: the command.v_fmic_sku_map rules (its match_method), set-based. Ledlenser: catalog.brand_sku.
--   7. product_price_rule  Product MAP/MSRP from the dealer sheet / brand sheet; listing MAP from
--                       retail_buybox_map.map_price (the per-ASIN MAP staff edit today).
--   8. seller           command.fmic_sellers, ledlenser.sellers, sandbox.seller (one row per seller id).
--   9. seller_auth      Ledlenser brand_seller_ids (status brand); Fender default_authorized_partners
--                       matched to sellers by name (status authorized).
--  10. prompt, prompt_revision  command.client_questions and client_question_versions (A-08 store).
--  11. metric_registry  sandbox.metric_registry.
--  Sandbox (D4): sandbox.client, listing, seller, competitor_brand, fender_dealer_catalog and
--  metric_registry rows are mapped in migration.crosswalk to the core rows they duplicate.
--
-- Check after applying:
--   select step, client_key, legacy_count, core_count, note from migration.backfill_check
--     where phase = '2' order by id;
--
-- Applied: 8 Dec 2026 ~16:12 UTC by Claude for Brian Watson, via Toolbelt apply_migration (recorded as version
-- 20261208161211; the file is named with it). Two earlier attempts saved nothing: the first used
-- command.v_fmic_sku_map directly and ran past the connector's 120-second limit (cancelled), the second
-- stopped on 63 questions with no updated_at (now created_at). Results (legacy -> core): tenants 2 -> 2;
-- competitor brands Fender 13 -> 13, Ledlenser 10 -> 10 (sandbox 9 of 9 mapped); products Fender 4,262 ->
-- 4,262, Ledlenser 97 -> 97; identifiers Fender 8,524 -> 8,524, Ledlenser 362 -> 340 (17 values claimed by
-- two SKUs: 11 model numbers shared across editions, 5 UPCs and 1 GTIN repeated on the brand sheet);
-- listings Fender 3,854 -> 3,854 (sandbox 3,691 of 3,691 mapped), Ledlenser 946 -> 946; listing-product
-- Fender 969 -> 969, Ledlenser 136 -> 136; MAP/MSRP rules Fender 4,895 -> 4,895, Ledlenser 204 -> 204;
-- sellers 91 -> 91; seller authorization Fender 3 (Austin Bazaar has two seller ids, GearTree one),
-- Ledlenser 2; questions Fender 68 -> 68, Ledlenser 32 -> 32 (all revisions); metric registry 25 -> 25.
--
-- Undo (core is not read by anything yet):
--   truncate core.prompt_revision, core.prompt, core.seller_auth, core.seller, core.product_price_rule,
--     core.listing_product, core.listing, core.product_identifier, core.product, core.competitor_brand,
--     core.metric_registry, core.tenant, migration.crosswalk, migration.backfill_check cascade;

set statement_timeout = '15min';

-- ===== 1. Tenants =====
create temporary table _cfg (client_key text primary key, cfg jsonb not null);
insert into _cfg values
  ('fender', $cfg${"amazon_brand_names": ["Fender", "Squier"], "amazon_rank_category": "Musical Instruments", "brand_name_terms": ["fender", "squier"], "brand_seller_ids": [], "brand_site_label": "fender.com", "catalog_rotation_rule": "about 90 catalog models per run, each asked once per engine, all 180 in-scope guitar and bass models every 2 runs, plus anchors p17 and p33", "category_short_labels": {"Electric Guitar Kits": "Kits", "Hollow & Semi-Hollow Body": "Hollow"}, "client_key": "fender", "collector_version_pin": "v11", "column_naming": "fender", "competitors": [{"domains": ["yamaha.com"], "name": "Yamaha", "terms": ["yamaha"]}, {"domains": ["gibson.com"], "name": "Gibson", "terms": ["gibson", "les paul"]}, {"domains": ["epiphone.com"], "name": "Epiphone", "terms": ["epiphone"]}, {"domains": ["taylorguitars.com"], "name": "Taylor", "terms": ["taylor"]}, {"domains": ["prsguitars.com"], "name": "PRS", "terms": ["prs"]}, {"domains": ["ibanez.com"], "name": "Ibanez", "terms": ["ibanez"]}, {"domains": ["sire-usa.com"], "name": "Sire", "terms": ["sire"]}, {"domains": ["boss.info"], "name": "Boss", "terms": ["boss", "katana"]}, {"domains": ["positivegrid.com"], "name": "Positive Grid", "terms": ["spark"]}, {"domains": ["martinguitar.com"], "name": "Martin", "terms": []}, {"domains": ["schecterguitars.com"], "name": "Schecter", "terms": []}], "data_schema": "public", "data_sources": {"ai_api": true, "ai_search": true, "amazon_offers": true, "amazon_sales": true, "amazon_specs": true, "brand_sheet": false, "brand_site": true, "keepa_history": true, "musiciansfriend": true, "walmart": true}, "default_authorized_partners": ["Austin Bazaar", "GearTree"], "display_name": "Fender", "lead_brand_label": "Fender/Squier", "lead_brand_phrase": "Fender or Squier", "legal_name": "Fender Musical Instruments Corporation", "logo_src": "/image.png", "owned_domains": ["fender.com", "fmicassets.com", "squier.com", "gretschguitars.com", "jacksonguitars.com", "charvel.com", "evhgear.com"], "portfolio_brands": ["Fender", "Squier", "Jackson", "EVH", "Gretsch"], "product_line_terms": ["stratocaster", "telecaster", "acoustasonic", "jaguar", "mustang", "precision bass", "jazz bass", "affinity"], "product_types": ["GUITARS"], "regional_site_rule": false, "retailers": [{"key": "walmart", "name": "Walmart", "recheck_days": 1}, {"key": "musiciansfriend", "name": "Musician's Friend", "recheck_days": 3}], "revenue_inputs": {"annual_sales_usd": 1000000000, "basis": "public_placeholder", "scope": "about $1B a year, global, all channels", "source_date": "21 Oct 2022", "source_title": "Fortune, Fender CEO interview", "source_url": "https://fortune.com/2022/10/21/guitar-industry-fender-ceo-credits-diversity-players-pandemic-revival/"}, "roadmap_focus_category": null, "seller_type": "partner_led", "set_aside_key": "fmic", "vertical": "music_instruments"}$cfg$::jsonb),
  ('ledlenser', $cfg${"amazon_brand_names": ["Ledlenser", "LED Lenser"], "amazon_rank_category": "Tools & Home Improvement and Sports & Outdoors", "brand_name_terms": ["ledlenser", "led lenser"], "brand_seller_ids": ["A1A8DQ0I1V6KE5", "A2MFGMIGS5UPZJ"], "brand_site_label": "ledlenserusa.com", "catalog_rotation_rule": null, "category_short_labels": {}, "client_key": "ledlenser", "collector_version_pin": null, "column_naming": "neutral", "competitors": [{"domains": ["petzl.com"], "name": "Petzl", "terms": ["petzl"]}, {"domains": ["blackdiamondequipment.com"], "name": "Black Diamond", "terms": ["black diamond"]}, {"domains": ["fenixlighting.com", "fenixlight.com", "fenix-store.com"], "name": "Fenix", "terms": ["fenix"]}, {"domains": ["nitecore.com", "nitecorestore.com"], "name": "Nitecore", "terms": ["nitecore"]}, {"domains": ["olight.com", "olightstore.com"], "name": "Olight", "terms": ["olight"]}, {"domains": ["streamlight.com"], "name": "Streamlight", "terms": ["streamlight"]}, {"domains": ["coastportland.com"], "name": "Coast", "terms": ["coast"]}, {"domains": ["kleintools.com"], "name": "Klein Tools", "terms": ["klein tools", "klein"]}], "data_schema": "ledlenser", "data_sources": {"ai_api": true, "ai_search": true, "amazon_offers": true, "amazon_sales": true, "amazon_specs": true, "brand_sheet": true, "brand_site": true, "keepa_history": true, "musiciansfriend": false, "walmart": true}, "default_authorized_partners": [], "display_name": "Ledlenser", "lead_brand_label": "Ledlenser", "lead_brand_phrase": "Ledlenser", "legal_name": "Ledlenser GmbH & Co. KG", "logo_src": "/ledlenser-logo-white.png", "owned_domains": ["ledlenser.com", "ledlenserusa.com"], "portfolio_brands": ["Ledlenser"], "product_line_terms": [], "product_types": ["FLASHLIGHT", "ELECTRIC_LIGHT", "ELECTRIC_LANTERN"], "regional_site_rule": true, "retailers": [{"key": "walmart", "name": "Walmart", "recheck_days": 2}], "revenue_inputs": {"annual_sales_usd": 11000000, "basis": "public_placeholder", "scope": "US sales, about $11M a year, the middle of $7.5M to $15M: a 10% to 20% US share of about $75M global revenue. Replaced by the client's own figure at onboarding", "source_date": "30 Nov 2026", "source_title": "US share of Ledlenser global revenue (Highlight, 12 Feb 2024; Implisense; Apollo; ZoomInfo; LION Digital case study)", "source_url": "https://implisense.com/en/companies/ledlenser-gmbh-co-kg-solingen-DE5F681JSF26"}, "roadmap_focus_category": null, "seller_type": "brand_led", "set_aside_key": "ledlenser", "vertical": "lighting"}$cfg$::jsonb);

insert into core.tenant (client_key, org_id, name, legal_name, seller_type, brand_site_domain, client_config, legacy_schema)
select co.client_key, co.organization_id, c.cfg->>'display_name', c.cfg->>'legal_name', c.cfg->>'seller_type',
       c.cfg->>'brand_site_label', c.cfg,
       case when co.data_schema = 'public' then 'command' else co.data_schema end
from command.client_organizations co
join _cfg c using (client_key)
on conflict (client_key) do nothing;

insert into migration.crosswalk (legacy_schema, legacy_table, legacy_pk, new_table, new_id, tenant_id)
select 'command', 'client_organizations', t.client_key, 'tenant', t.id, t.id from core.tenant t
union all
select 'sandbox', 'client', s.client_id, 'tenant', t.id, t.id
from sandbox.client s join core.tenant t on t.client_key = s.slug
on conflict do nothing;

insert into migration.backfill_check (phase, step, client_key, legacy_count, core_count, note)
select '2', 'tenant', null, (select count(*) from command.client_organizations), (select count(*) from core.tenant),
       'client_organizations rows with a settings file';

-- ===== 2. Competitor brands =====
insert into core.competitor_brand (tenant_id, name, is_client_brand, match_terms)
select t.id, b.brand, true, array[lower(b.brand)]
from command.client_brand_family b join core.tenant t on t.client_key = b.client_key
on conflict do nothing;

insert into core.competitor_brand (tenant_id, name, is_client_brand, match_terms, domains)
select t.id, c->>'name', false,
       array(select jsonb_array_elements_text(coalesce(c->'terms', '[]'))),
       array(select jsonb_array_elements_text(coalesce(c->'domains', '[]')))
from core.tenant t cross join jsonb_array_elements(coalesce(t.client_config->'competitors', '[]')) c
on conflict do nothing;

insert into migration.crosswalk (legacy_schema, legacy_table, legacy_pk, new_table, new_id, tenant_id)
select 'sandbox', 'competitor_brand', s.competitor_brand_id, 'competitor_brand', cb.id, t.id
from sandbox.competitor_brand s
join sandbox.client sc on sc.client_id = s.client_id
join core.tenant t on t.client_key = sc.slug
join core.competitor_brand cb on cb.tenant_id = t.id and lower(cb.name) = lower(s.name)
on conflict do nothing;

insert into migration.backfill_check (phase, step, client_key, legacy_count, core_count, note)
select '2', 'competitor_brand', t.client_key,
       (select count(*) from command.client_brand_family b where b.client_key = t.client_key)
         + jsonb_array_length(coalesce(t.client_config->'competitors', '[]')),
       (select count(*) from core.competitor_brand cb where cb.tenant_id = t.id),
       'brand family + settings competitors; sandbox rows matched by name: '
         || (select count(*) from migration.crosswalk x where x.legacy_table = 'competitor_brand' and x.tenant_id = t.id)
         || ' of ' || (select count(*) from sandbox.competitor_brand s join sandbox.client sc using (client_id) where sc.slug = t.client_key)
from core.tenant t;

-- ===== 3. Products =====
create temporary table _fender_dealer as
select distinct on (d.model_number) d.*
from command.fmic_dealer_catalog d
where nullif(btrim(d.model_number), '') is not null
order by d.model_number, d.report_date desc nulls last, d.loaded_at desc nulls last;

insert into core.product (tenant_id, sku, title, brand, model_number, division, category_path, status, attributes)
select t.id, d.model_number, d.model_name, d.brand, d.model_number, d.product_type,
       array_remove(array[d.product_type, d.product_subtype, d.series], null), d.availability,
       jsonb_strip_nulls(jsonb_build_object(
         'product_type', d.product_type, 'product_subtype', d.product_subtype, 'series', d.series,
         'inventory_level', d.inventory_level, 'expected_availability', d.expected_availability,
         'report_date', d.report_date, 'source_file', d.source_file))
from _fender_dealer d cross join core.tenant t
where t.client_key = 'fender'
on conflict (tenant_id, sku) do nothing;

insert into core.product (tenant_id, sku, title, brand, model_number, division, family, category_path, status, description, attributes)
select t.id, b.sku, b.label, t.name, b.model, b.division, b.family,
       coalesce(array(select btrim(x) from unnest(string_to_array(b.category_path, '>')) x where btrim(x) <> ''), '{}'),
       b.sheet_status, b.description,
       jsonb_strip_nulls(jsonb_build_object(
         'edition', b.edition, 'color', b.color, 'short_description', b.short_description,
         'key_features', b.key_features, 'keywords', b.keywords, 'max_lumens', b.max_lumens,
         'min_lumens', b.min_lumens, 'ip_rating', b.ip_rating, 'weight_g', b.weight_g,
         'rechargeable', b.rechargeable, 'battery_type', b.battery_type,
         'included_accessories', b.included_accessories,
         'docs', nullif(jsonb_strip_nulls(jsonb_build_object('youtube_url', b.youtube_url,
                   'datasheet_url', b.datasheet_url, 'user_manual_url', b.user_manual_url)), '{}'::jsonb),
         'source_file', b.source_file, 'loaded_at', b.loaded_at))
from ledlenser.brand_catalog b cross join core.tenant t
where t.client_key = 'ledlenser' and nullif(btrim(b.sku), '') is not null
on conflict (tenant_id, sku) do nothing;

insert into migration.crosswalk (legacy_schema, legacy_table, legacy_pk, new_table, new_id, tenant_id)
select 'command', 'fmic_dealer_catalog', p.sku, 'product', p.id, p.tenant_id
from core.product p join core.tenant t on t.id = p.tenant_id and t.client_key = 'fender'
where exists (select 1 from _fender_dealer d where d.model_number = p.sku)
union all
select 'sandbox', 'fender_dealer_catalog', p.sku, 'product', p.id, p.tenant_id
from core.product p join core.tenant t on t.id = p.tenant_id and t.client_key = 'fender'
where exists (select 1 from sandbox.fender_dealer_catalog s where s.model_number = p.sku)
union all
select 'ledlenser', 'brand_catalog', p.sku, 'product', p.id, p.tenant_id
from core.product p join core.tenant t on t.id = p.tenant_id and t.client_key = 'ledlenser'
where exists (select 1 from ledlenser.brand_catalog b where b.sku = p.sku)
on conflict do nothing;

insert into migration.backfill_check (phase, step, client_key, legacy_count, core_count, note)
select '2', 'product', 'fender', (select count(*) from _fender_dealer),
       (select count(*) from core.product p join core.tenant t on t.id = p.tenant_id where t.client_key = 'fender'),
       'distinct model numbers in command.fmic_dealer_catalog (latest report)'
union all
select '2', 'product', 'ledlenser', (select count(*) from ledlenser.brand_catalog where nullif(btrim(sku), '') is not null),
       (select count(*) from core.product p join core.tenant t on t.id = p.tenant_id where t.client_key = 'ledlenser'),
       'ledlenser.brand_catalog SKUs';

-- ===== 4. Product identifiers =====
create temporary table _ident as
select p.tenant_id, v.kind, v.value, p.id as product_id
from core.product p
join core.tenant t on t.id = p.tenant_id and t.client_key = 'fender'
join _fender_dealer d on d.model_number = p.sku
cross join lateral (values
  ('sku', p.sku),
  ('upc', nullif(ltrim(btrim(d.upc), '0'), ''))) v(kind, value)
where v.value is not null
union all
select p.tenant_id, v.kind, v.value, p.id
from core.product p
join core.tenant t on t.id = p.tenant_id and t.client_key = 'ledlenser'
join ledlenser.brand_catalog b on b.sku = p.sku
cross join lateral (values
  ('sku', p.sku),
  ('model_number', nullif(btrim(b.model), '')),
  ('gtin', nullif(ltrim(btrim(b.gtin), '0'), '')),
  ('upc', nullif(ltrim(btrim(b.upc), '0'), ''))) v(kind, value)
where v.value is not null;

insert into core.product_identifier (tenant_id, kind, value, product_id)
select distinct on (tenant_id, kind, value) tenant_id, kind, value, product_id
from _ident
order by tenant_id, kind, value, product_id
on conflict do nothing;

insert into migration.backfill_check (phase, step, client_key, legacy_count, core_count, note)
select '2', 'product_identifier', t.client_key,
       (select count(*) from _ident i where i.tenant_id = t.id),
       (select count(*) from core.product_identifier pi where pi.tenant_id = t.id),
       'identifier values claimed by more than one product (first kept): '
         || (select count(*) from (select kind, value from _ident i where i.tenant_id = t.id
                                   group by 1, 2 having count(distinct product_id) > 1) z)
from core.tenant t;

-- ===== 5. Listings =====
insert into core.listing (tenant_id, retailer, external_id, parent_external_id, title, brand, manufacturer, color,
                          category, is_bundle, url, first_seen_at, last_harvested_at, attributes)
select t.id, 'amazon', c.asin, c.parent_asin, c.title, c.brand, c.manufacturer, c.color, c.category, c.is_bundle,
       c.product_url, c.created_at, coalesce(c.extracted_at, c.updated_at),
       jsonb_strip_nulls(jsonb_build_object('model_number', c.model_number, 'upc', c.upc, 'ean', c.ean))
from command.fmic_electric_catalog c cross join core.tenant t
where t.client_key = 'fender' and nullif(btrim(c.asin), '') is not null
on conflict (tenant_id, retailer, external_id) do nothing;

insert into core.listing (tenant_id, retailer, external_id, parent_external_id, title, brand, manufacturer, color,
                          category, is_bundle, url, first_seen_at, last_harvested_at, attributes)
select t.id, 'amazon', c.asin, c.parent_asin, c.title, c.brand, c.manufacturer, c.color, c.category, c.is_bundle,
       c.product_url, c.created_at, coalesce(c.extracted_at, c.updated_at),
       jsonb_strip_nulls(jsonb_build_object('model_number', c.model_number, 'upc', c.upc, 'ean', c.ean,
                                            'brand_sku', c.brand_sku))
from ledlenser.catalog c cross join core.tenant t
where t.client_key = 'ledlenser' and nullif(btrim(c.asin), '') is not null
on conflict (tenant_id, retailer, external_id) do nothing;

insert into migration.crosswalk (legacy_schema, legacy_table, legacy_pk, new_table, new_id, tenant_id)
select 'command', 'fmic_electric_catalog', l.external_id, 'listing', l.id, l.tenant_id
from core.listing l join core.tenant t on t.id = l.tenant_id and t.client_key = 'fender'
where l.retailer = 'amazon' and exists (select 1 from command.fmic_electric_catalog c where c.asin = l.external_id)
union all
select 'sandbox', 'listing', s.listing_id, 'listing', l.id, l.tenant_id
from sandbox.listing s
join sandbox.client sc on sc.client_id = s.client_id
join core.tenant t on t.client_key = sc.slug
join core.listing l on l.tenant_id = t.id and l.retailer = coalesce(s.retailer, 'amazon') and l.external_id = s.asin
union all
select 'ledlenser', 'catalog', l.external_id, 'listing', l.id, l.tenant_id
from core.listing l join core.tenant t on t.id = l.tenant_id and t.client_key = 'ledlenser'
where l.retailer = 'amazon' and exists (select 1 from ledlenser.catalog c where c.asin = l.external_id)
on conflict do nothing;

insert into migration.backfill_check (phase, step, client_key, legacy_count, core_count, note)
select '2', 'listing', 'fender', (select count(*) from command.fmic_electric_catalog),
       (select count(*) from core.listing l join core.tenant t on t.id = l.tenant_id where t.client_key = 'fender'),
       'command.fmic_electric_catalog ASINs; sandbox.listing rows mapped: '
         || (select count(*) from migration.crosswalk where legacy_schema = 'sandbox' and legacy_table = 'listing')
         || ' of ' || (select count(*) from sandbox.listing)
union all
select '2', 'listing', 'ledlenser', (select count(*) from ledlenser.catalog),
       (select count(*) from core.listing l join core.tenant t on t.id = l.tenant_id where t.client_key = 'ledlenser'),
       'ledlenser.catalog ASINs';

-- ===== 6. Listing to product =====
-- Same rules and priority as command.v_fmic_sku_map (part number, then the 10-digit core of the part
-- number, then UPC/EAN, then Amazon model number; ties by model number), set-based: the view scans the
-- dealer sheet once per listing and takes several minutes. On 8 Dec 2026 both gave 969 matches
-- (382 part_number, 432 part_number_core, 142 upc, 13 amazon_model).
create temporary table _sku_best as
with d as (
  select distinct on (model_number) model_number, ltrim(upc, '0') as upc_norm
  from command.fmic_dealer_catalog
  order by model_number, report_date desc
), c as (
  select c.asin, c.upc, c.ean, c.model_number, lc.part_number
  from command.fmic_electric_catalog c
  left join command.fmic_listing_content lc on lc.asin = c.asin
), cand as (
  select c.asin, d.model_number, 'part_number' as match_method, 1 as pri
  from c join d on c.part_number is not null and d.model_number = c.part_number
  union all
  select c.asin, d.model_number, 'part_number_core', 2
  from c join d on c.part_number is not null and d.model_number = substring(c.part_number from '(\d{10})')
  union all
  select c.asin, d.model_number, 'upc', 3
  from c join d on d.upc_norm <> '' and d.upc_norm in (ltrim(c.upc, '0'), ltrim(c.ean, '0'))
  union all
  select c.asin, d.model_number, 'amazon_model', 4
  from c join d on c.model_number is not null and d.model_number = c.model_number
)
select distinct on (asin) asin, model_number, match_method from cand order by asin, pri, model_number;

insert into core.listing_product (listing_id, product_id, tenant_id, match_method)
select l.id, p.id, t.id, b.match_method
from _sku_best b
join core.tenant t on t.client_key = 'fender'
join core.listing l on l.tenant_id = t.id and l.retailer = 'amazon' and l.external_id = b.asin
join core.product p on p.tenant_id = t.id and p.sku = b.model_number
on conflict do nothing;

insert into core.listing_product (listing_id, product_id, tenant_id, match_method)
select l.id, p.id, t.id, 'brand_sku'
from ledlenser.catalog c
join core.tenant t on t.client_key = 'ledlenser'
join core.listing l on l.tenant_id = t.id and l.retailer = 'amazon' and l.external_id = c.asin
join core.product p on p.tenant_id = t.id and p.sku = c.brand_sku
on conflict do nothing;

insert into migration.backfill_check (phase, step, client_key, legacy_count, core_count, note)
select '2', 'listing_product', 'fender',
       (select count(*) from _sku_best),
       (select count(*) from core.listing_product lp join core.tenant t on t.id = lp.tenant_id where t.client_key = 'fender'),
       'listings matched by the command.v_fmic_sku_map rules'
union all
select '2', 'listing_product', 'ledlenser',
       (select count(*) from ledlenser.catalog where brand_sku is not null),
       (select count(*) from core.listing_product lp join core.tenant t on t.id = lp.tenant_id where t.client_key = 'ledlenser'),
       'ledlenser.catalog rows with brand_sku';

-- ===== 7. MAP and MSRP =====
create temporary table _rule as
select gen_random_uuid() as id, t.id as tenant_id, p.id as product_id, null::uuid as listing_id,
       d.map_price, d.msrp, coalesce(d.report_date, d.loaded_at::date, current_date) as effective_from,
       'command.fmic_dealer_catalog' as source, 'dealer sheet ' || coalesce(d.source_file, '') as supplied_by,
       'command' as legacy_schema, 'fmic_dealer_catalog' as legacy_table, d.model_number as legacy_pk
from _fender_dealer d
join core.tenant t on t.client_key = 'fender'
join core.product p on p.tenant_id = t.id and p.sku = d.model_number
where d.map_price is not null or d.msrp is not null
union all
select gen_random_uuid(), t.id, p.id, null, b.map_price, null, coalesce(b.loaded_at::date, current_date),
       'ledlenser.brand_catalog', 'brand sheet ' || coalesce(b.source_file, ''),
       'ledlenser', 'brand_catalog', b.sku
from ledlenser.brand_catalog b
join core.tenant t on t.client_key = 'ledlenser'
join core.product p on p.tenant_id = t.id and p.sku = b.sku
where b.map_price is not null
union all
select gen_random_uuid(), t.id, null, l.id, r.map_price, null, coalesce(r.updated_at, r.created_at, now())::date,
       'command.fmic_retail_buybox_map', 'staff (MAP editor)',
       'command', 'fmic_retail_buybox_map', r.asin
from command.fmic_retail_buybox_map r
join core.tenant t on t.client_key = 'fender'
join core.listing l on l.tenant_id = t.id and l.retailer = 'amazon' and l.external_id = r.asin
where r.map_price is not null
union all
select gen_random_uuid(), t.id, null, l.id, r.map_price, null, coalesce(r.updated_at, r.created_at, now())::date,
       'ledlenser.retail_buybox_map', 'staff (MAP editor)',
       'ledlenser', 'retail_buybox_map', r.asin
from ledlenser.retail_buybox_map r
join core.tenant t on t.client_key = 'ledlenser'
join core.listing l on l.tenant_id = t.id and l.retailer = 'amazon' and l.external_id = r.asin
where r.map_price is not null;

-- A legacy row already copied (on an earlier run) is skipped.
delete from _rule r using migration.crosswalk x
where x.legacy_schema = r.legacy_schema and x.legacy_table = r.legacy_table
  and x.legacy_pk = r.legacy_pk and x.new_table = 'product_price_rule';

insert into core.product_price_rule (id, tenant_id, product_id, listing_id, map_price, msrp, effective_from, source, supplied_by)
select id, tenant_id, product_id, listing_id, map_price, msrp, effective_from, source, supplied_by from _rule;

insert into migration.crosswalk (legacy_schema, legacy_table, legacy_pk, new_table, new_id, tenant_id)
select legacy_schema, legacy_table, legacy_pk, 'product_price_rule', id, tenant_id from _rule
on conflict do nothing;

insert into migration.backfill_check (phase, step, client_key, legacy_count, core_count, note)
select '2', 'product_price_rule', 'fender',
       (select count(*) from _fender_dealer where map_price is not null or msrp is not null)
         + (select count(*) from command.fmic_retail_buybox_map where map_price is not null),
       (select count(*) from core.product_price_rule r join core.tenant t on t.id = r.tenant_id where t.client_key = 'fender'),
       'dealer sheet rows with MAP or MSRP + retail_buybox_map rows with MAP; buybox ASINs not in the catalog (skipped): '
         || (select count(*) from command.fmic_retail_buybox_map r where r.map_price is not null
               and not exists (select 1 from command.fmic_electric_catalog c where c.asin = r.asin))
union all
select '2', 'product_price_rule', 'ledlenser',
       (select count(*) from ledlenser.brand_catalog where map_price is not null)
         + (select count(*) from ledlenser.retail_buybox_map where map_price is not null),
       (select count(*) from core.product_price_rule r join core.tenant t on t.id = r.tenant_id where t.client_key = 'ledlenser'),
       'brand sheet rows with MAP + retail_buybox_map rows with MAP; buybox ASINs not in the catalog (skipped): '
         || (select count(*) from ledlenser.retail_buybox_map r where r.map_price is not null
               and not exists (select 1 from ledlenser.catalog c where c.asin = r.asin));

-- ===== 8. Sellers =====
create temporary table _seller_src as
select 'command' as legacy_schema, 'fmic_sellers' as legacy_table, s.seller_id::text as seller_key, s.seller_name as name,
       s.is_amazon, s.is_fba, s.rating_pct, s.rating_count, s.first_seen, s.updated_at
from command.fmic_sellers s
union all
select 'ledlenser', 'sellers', s.seller_id::text, s.seller_name, s.is_amazon, s.is_fba, s.rating_pct, s.rating_count,
       s.first_seen, s.updated_at
from ledlenser.sellers s
union all
select 'sandbox', 'seller', s.seller_id, s.seller_name, s.is_amazon_retail, s.ships_with_amazon, s.rating_pct,
       s.rating_count, s.first_seen_at, s.updated_at
from sandbox.seller s
where coalesce(s.marketplace, 'amazon') = 'amazon';

insert into core.seller (marketplace, seller_key, name, is_marketplace_retail, ships_with_marketplace, attributes,
                         first_seen_at, updated_at)
select distinct on (seller_key) 'amazon', seller_key, name, is_amazon, is_fba,
       jsonb_strip_nulls(jsonb_build_object('rating_pct', rating_pct, 'rating_count', rating_count)),
       first_seen, coalesce(updated_at, now())
from _seller_src
where nullif(btrim(seller_key), '') is not null
order by seller_key, updated_at desc nulls last
on conflict (marketplace, seller_key) do nothing;

-- Brand seller ids in the settings that no harvest has seen yet still get a row.
insert into core.seller (marketplace, seller_key)
select distinct 'amazon', sid
from core.tenant t cross join jsonb_array_elements_text(coalesce(t.client_config->'brand_seller_ids', '[]')) sid
on conflict (marketplace, seller_key) do nothing;

insert into migration.crosswalk (legacy_schema, legacy_table, legacy_pk, new_table, new_id, tenant_id)
select s.legacy_schema, s.legacy_table, s.seller_key, 'seller', cs.id, null
from _seller_src s join core.seller cs on cs.marketplace = 'amazon' and cs.seller_key = s.seller_key
on conflict do nothing;

insert into migration.backfill_check (phase, step, client_key, legacy_count, core_count, note)
select '2', 'seller', null, (select count(distinct seller_key) from _seller_src),
       (select count(*) from core.seller),
       'distinct seller ids across command.fmic_sellers, ledlenser.sellers, sandbox.seller, plus settings brand_seller_ids';

-- ===== 9. Seller authorization =====
create temporary table _auth as
select t.id as tenant_id, s.id as seller_id, 'brand'::text as status, 'client_config.brand_seller_ids'::text as source
from core.tenant t
cross join jsonb_array_elements_text(coalesce(t.client_config->'brand_seller_ids', '[]')) sid
join core.seller s on s.marketplace = 'amazon' and s.seller_key = sid
union
select t.id, s.id, 'authorized', 'client_config.default_authorized_partners'
from core.tenant t
cross join jsonb_array_elements_text(coalesce(t.client_config->'default_authorized_partners', '[]')) partner
join core.seller s on s.marketplace = 'amazon' and lower(btrim(s.name)) = lower(btrim(partner));

insert into core.seller_auth (tenant_id, seller_id, status, source, supplied_by)
select a.tenant_id, a.seller_id, a.status, a.source, 'data/clients settings (8 Dec 2026)'
from _auth a
where not exists (select 1 from core.seller_auth x where x.tenant_id = a.tenant_id and x.seller_id = a.seller_id
                  and x.status = a.status and x.source = a.source);

insert into migration.backfill_check (phase, step, client_key, legacy_count, core_count, note)
select '2', 'seller_auth', t.client_key,
       jsonb_array_length(coalesce(t.client_config->'brand_seller_ids', '[]'))
         + jsonb_array_length(coalesce(t.client_config->'default_authorized_partners', '[]')),
       (select count(*) from core.seller_auth a where a.tenant_id = t.id),
       'settings brand_seller_ids + default_authorized_partners (partners matched by seller name; one name can match several seller ids)'
from core.tenant t;

-- ===== 10. Prompts =====
insert into core.prompt (tenant_id, prompt_key, category, question_type, prompt_kind, probe_mode, probe_slots,
                         is_active, current_rev, created_at, updated_at)
select t.id, q.prompt_key, q.category, q.question_type, q.prompt_kind, q.probe_mode, q.probe_slots,
       q.active, q.version_no, q.created_at, coalesce(q.updated_at, q.created_at)
from command.client_questions q join core.tenant t on t.client_key = q.client_key
on conflict (tenant_id, prompt_key) do nothing;

insert into core.prompt_revision (prompt_id, tenant_id, rev, prompt_text, action, changed, category, question_type,
                                  prompt_kind, probe_mode, probe_slots, is_active, edited_at, edited_by, source)
select p.id, p.tenant_id, v.version_no, v.prompt_text, v.action, v.changed, v.category, v.question_type,
       v.prompt_kind, v.probe_mode, v.probe_slots, v.active, v.edited_at, v.edited_by, v.source
from command.client_question_versions v
join core.tenant t on t.client_key = v.client_key
join core.prompt p on p.tenant_id = t.id and p.prompt_key = v.prompt_key
on conflict (prompt_id, rev) do nothing;

insert into migration.crosswalk (legacy_schema, legacy_table, legacy_pk, new_table, new_id, tenant_id)
select 'command', 'client_questions', t.client_key || ':' || p.prompt_key, 'prompt', p.id, p.tenant_id
from core.prompt p join core.tenant t on t.id = p.tenant_id
union all
select 'command', 'client_question_versions', t.client_key || ':' || p.prompt_key || ':' || r.rev, 'prompt_revision', r.id, r.tenant_id
from core.prompt_revision r join core.prompt p on p.id = r.prompt_id join core.tenant t on t.id = r.tenant_id
on conflict do nothing;

insert into migration.backfill_check (phase, step, client_key, legacy_count, core_count, note)
select '2', 'prompt', t.client_key,
       (select count(*) from command.client_questions q where q.client_key = t.client_key),
       (select count(*) from core.prompt p where p.tenant_id = t.id),
       'command.client_questions; revisions ' || (select count(*) from core.prompt_revision r where r.tenant_id = t.id)
         || ' of ' || (select count(*) from command.client_question_versions v where v.client_key = t.client_key)
from core.tenant t;

-- ===== 11. Metric registry =====
insert into core.metric_registry (tenant_id, registry_key, registry_code, name, meaning, unit, population, formula,
                                  source_tables, owner, confidence, status_rule, notes)
select t.id, m.registry_key, m.registry_id, m.name, m.meaning, m.unit, m.population, m.formula,
       m.source_tables, m.owner, m.confidence, m.status_rule, m.notes
from sandbox.metric_registry m
join sandbox.client sc on sc.client_id = m.client_id
join core.tenant t on t.client_key = sc.slug
on conflict (tenant_id, registry_key) do nothing;

insert into migration.crosswalk (legacy_schema, legacy_table, legacy_pk, new_table, new_id, tenant_id)
select 'sandbox', 'metric_registry', m.client_id || ':' || m.registry_key, 'metric_registry', r.id, r.tenant_id
from sandbox.metric_registry m
join sandbox.client sc on sc.client_id = m.client_id
join core.tenant t on t.client_key = sc.slug
join core.metric_registry r on r.tenant_id = t.id and r.registry_key = m.registry_key
on conflict do nothing;

insert into migration.backfill_check (phase, step, client_key, legacy_count, core_count, note)
select '2', 'metric_registry', null, (select count(*) from sandbox.metric_registry),
       (select count(*) from core.metric_registry), 'sandbox.metric_registry';

drop table _cfg, _fender_dealer, _ident, _sku_best, _rule, _seller_src, _auth;
reset statement_timeout;
