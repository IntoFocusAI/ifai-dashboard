-- Core multi-tenant migration, Phase 4: catalog listings and listing content written to core by the collectors
-- (docs/core-migration.md, Phase 4).
--
-- Applied to prod 8 Dec 2026 by Claude (Watson session); additive.
--
-- ADDITIVE ONLY. Adds core.record_catalog_content(client, run key, catalog rows, content rows). The catalog
-- harvester and the content enricher call it after they write their legacy rows, with those rows as the legacy
-- tables now hold them (catalog rows keyed like the catalog table, content rows keyed like listing_content).
-- Each call:
--   - catalog rows: adds a core.listing for a new ASIN (with its crosswalk row) and refreshes title, brand,
--     manufacturer, color, category, bundle flag, URL, parent ASIN and identifiers of an existing one, with the
--     Phase 2 mapping (core_reference_backfill); a listing whose values are the same is left alone;
--   - content rows: hashes each row the way the history trigger and the Phase 3 copy do (the row without the
--     trigger's ignored columns, then without the volatile Keepa fields, md5 of the text) and adds a
--     content_snapshot only when the hash differs from the listing's latest snapshot, with the Phase 3 mapping;
--   - keeps one reading_run per collector run (source 'listing_content', legacy_run_key '<content table>:<run key>');
--   - returns new and refreshed listings, snapshots written, content rows unchanged, and rows whose ASIN is not
--     in core.
--
-- Undo: drop function core.record_catalog_content(text, text, jsonb, jsonb); and re-save the collectors'
-- previous versions. Listings it added stay (they are real listings); delete them by created_at if needed.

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

revoke all on function core.record_catalog_content(text, text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function core.record_catalog_content(text, text, jsonb, jsonb) to service_role;
comment on function core.record_catalog_content(text, text, jsonb, jsonb) is
  'Phase 4: catalog and content collectors write listings and changed listing content to core (rows as the legacy tables hold them after the write).';
