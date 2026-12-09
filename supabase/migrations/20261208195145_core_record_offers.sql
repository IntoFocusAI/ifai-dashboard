-- Core multi-tenant migration, Phase 4: Featured Offer (Buy Box) state and marketplace sellers written to core by the
-- collectors (docs/core-migration.md, Phase 4).
--
-- Applied to prod 8 Dec 2026 by Claude (Watson session); additive.
--
-- ADDITIVE ONLY. Adds core.record_offers(client, run key, map rows, seller rows). The omnichannel sync calls it with
-- its retail_buybox_map rows after it writes them, and the Buy Box seller harvester calls it with the sellers rows
-- it upserted. Each call:
--   - seller rows (keyed like the sellers table): adds a core.seller for a new seller id and refreshes name, Amazon
--     retail flag, FBA flag and rating of a known one, with the Phase 2 mapping (core_reference_backfill);
--   - map rows (keyed like retail_buybox_map): adds an offer_observation only when the listing's Featured Offer state
--     differs from its latest core observation (status, winner, offer price, withheld, Featured Offer state, observed
--     price and seller: the fields of the Phase 3 fingerprint), with the Phase 3 mapping (migration.bf_cu_buybox); a
--     winner that looks like a seller id and is not in core.seller is added first;
--   - keeps one reading_run per collector run (source 'buybox_history', legacy_run_key '<map table>:<run key>');
--   - returns sellers added and refreshed, offer changes written, map rows unchanged, and rows whose ASIN is not in core.
--
-- Undo: drop function core.record_offers(text, text, jsonb, jsonb); and re-save the collectors' previous versions.

create or replace function core.record_offers(p_client text, p_run_key text, p_map jsonb, p_sellers jsonb,
  out new_sellers integer, out refreshed_sellers integer, out offer_changes integer, out unchanged integer,
  out unlisted integer)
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

  -- ----- Featured Offer state -----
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

revoke all on function core.record_offers(text, text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function core.record_offers(text, text, jsonb, jsonb) to service_role;
comment on function core.record_offers(text, text, jsonb, jsonb) is
  'Phase 4: Buy Box collectors write sellers and Featured Offer changes to core (rows as the legacy tables hold them after the write).';
