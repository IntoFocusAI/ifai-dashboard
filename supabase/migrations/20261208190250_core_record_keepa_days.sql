-- Core multi-tenant migration, Phase 4 (first writer): Keepa daily history written to core by the collector
-- (docs/core-migration.md, Phase 4).
--
-- ADDITIVE ONLY. Adds core.record_keepa_days(client, run key, rows). The Keepa history collector calls it
-- after it writes the legacy table, with the same rows. Each call:
--   - finds or creates the reading_run for that collector run (source 'keepa', legacy_run_key = run key);
--   - for each row whose ASIN is a core listing, compares it with the latest core reading of that listing and
--     day (rank, rank min/avg/drops, Amazon in stock, rating, reviews, and the four price channels). Collectors
--     re-read the last two days on every run, so an unchanged day is skipped (a price Keepa no longer reports
--     is not a change: core has no "no price" row); a changed day gets a new rank
--     row and new price rows (observations are append-only: readers take the latest reading of each day);
--   - returns how many rows it received, wrote, skipped as unchanged, and could not place (ASIN not in core).
-- Mapping is the one Phase 3 used (migration.bf_keepa): buybox (with shipping), new_offer, new_offer_min,
-- amazon_direct prices in cents; one rank/rating row per day.
--
-- Applied: production, 8 Dec 2026 19:02 UTC, by Claude for Brian Watson (version 20261208190250; shorter header
-- in the applied text). Collector: Ledlenser Keepa history wrench 1ce2e69b v3.
--
-- Undo: drop function core.record_keepa_days(text, text, jsonb); and re-save the collector's previous version.

create or replace function core.record_keepa_days(p_client text, p_run_key text, p_rows jsonb,
  out received integer, out rank_rows integer, out price_rows integer, out unchanged integer, out unlisted integer)
language plpgsql set search_path = '' as $$
declare
  v_tenant uuid;
  v_run uuid;
begin
  select id into strict v_tenant from core.tenant where client_key = p_client;
  if p_run_key is null or p_run_key = '' then raise exception 'run key required'; end if;

  -- One reading_run per collector run, even when its workers call in parallel.
  perform pg_advisory_xact_lock(hashtext('core.record_keepa_days:' || p_client || ':' || p_run_key));
  select id into v_run from core.reading_run
  where tenant_id = v_tenant and source = 'keepa' and legacy_run_key = p_run_key
  order by started_at limit 1;
  if v_run is null then
    insert into core.reading_run (tenant_id, source, workflow_name, trigger_type, started_at, status, legacy_run_key,
                                  rows_read, detail)
    values (v_tenant, 'keepa', split_part(p_run_key, ':', 1), 'collector', now(), 'running', p_run_key, 0,
            jsonb_build_object('phase', '4'))
    returning id into v_run;
  end if;

  drop table if exists pg_temp._rkd;
  create temp table _rkd on commit drop as
  select l.id as listing_id, (r->>'day')::date as day, r->>'asin' as asin,
         (nullif(r->>'sales_rank_close', ''))::numeric::integer as sales_rank,
         (nullif(r->>'sales_rank_min', ''))::numeric::integer as sales_rank_min,
         (nullif(r->>'sales_rank_avg', ''))::numeric::integer as sales_rank_avg,
         (nullif(r->>'sales_rank_drops', ''))::numeric::integer as sales_rank_drops,
         (nullif(r->>'amazon_in_stock', ''))::boolean as amazon_in_stock,
         (nullif(r->>'rating', ''))::numeric(3,2) as rating,
         (nullif(r->>'review_count', ''))::numeric::integer as review_count,
         round((nullif(r->>'buybox_price_close', ''))::numeric * 100)::integer as bb,
         round((nullif(r->>'buybox_shipping_close', ''))::numeric * 100)::integer as bb_ship,
         round((nullif(r->>'new_price_close', ''))::numeric * 100)::integer as new_close,
         round((nullif(r->>'new_price_min', ''))::numeric * 100)::integer as new_min,
         round((nullif(r->>'amazon_price_close', ''))::numeric * 100)::integer as amz,
         coalesce(nullif(r->>'source', ''), 'keepa') as source,
         false as changed
  from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) r
  left join core.listing l on l.tenant_id = v_tenant and l.retailer = 'amazon' and l.external_id = r->>'asin';

  received := (select count(*) from _rkd);
  unlisted := (select count(*) from _rkd where listing_id is null);

  -- Changed = differs from the latest core reading of that listing and day (or there is none).
  update _rkd k set changed = true
  where k.listing_id is not null and not exists (
    select 1
    from (select r.* from core.rank_rating_observation r join core.reading_run rr on rr.id = r.reading_run_id
          where r.listing_id = k.listing_id and r.observed_at = k.day::timestamp at time zone 'UTC'
          order by rr.started_at desc limit 1) lr
    where lr.sales_rank is not distinct from k.sales_rank and lr.sales_rank_min is not distinct from k.sales_rank_min
      and lr.sales_rank_avg is not distinct from k.sales_rank_avg
      and lr.sales_rank_drops is not distinct from k.sales_rank_drops
      and lr.amazon_in_stock is not distinct from k.amazon_in_stock and lr.rating is not distinct from k.rating
      and lr.review_count is not distinct from k.review_count
      and not exists (
        select 1 from (values ('buybox', k.bb, k.bb_ship), ('new_offer', k.new_close, null::integer),
                              ('new_offer_min', k.new_min, null::integer), ('amazon_direct', k.amz, null::integer)) v(channel, cents, ship)
        where v.cents is not null
          and (select row(p.price_cents, case when v.channel = 'buybox' then p.shipping_cents end)
               from core.price_observation p join core.reading_run rr on rr.id = p.reading_run_id
               where p.listing_id = k.listing_id and p.channel = v.channel
                 and p.observed_at = k.day::timestamp at time zone 'UTC'
               order by rr.started_at desc limit 1)
              is distinct from row(v.cents, v.ship)));

  insert into core.rank_rating_observation (tenant_id, listing_id, reading_run_id, observed_at, sales_rank,
    sales_rank_min, sales_rank_avg, sales_rank_drops, amazon_in_stock, rating, review_count, source)
  select v_tenant, k.listing_id, v_run, k.day::timestamp at time zone 'UTC', k.sales_rank, k.sales_rank_min,
         k.sales_rank_avg, k.sales_rank_drops, k.amazon_in_stock, k.rating, k.review_count, k.source
  from _rkd k where k.changed;
  get diagnostics rank_rows = row_count;

  insert into core.price_observation (tenant_id, listing_id, reading_run_id, observed_at, channel, price_cents,
                                      shipping_cents, source)
  select v_tenant, k.listing_id, v_run, k.day::timestamp at time zone 'UTC', v.channel, v.cents, v.ship, k.source
  from _rkd k
  cross join lateral (values ('buybox', k.bb, k.bb_ship), ('new_offer', k.new_close, null::integer),
                             ('new_offer_min', k.new_min, null::integer), ('amazon_direct', k.amz, null::integer)) v(channel, cents, ship)
  where k.changed and v.cents is not null;
  get diagnostics price_rows = row_count;

  unchanged := received - unlisted - rank_rows;
  update core.reading_run
     set rows_read = coalesce(rows_read, 0) + received, finished_at = now(), status = 'completed'
   where id = v_run;
  drop table _rkd;
end $$;

revoke all on function core.record_keepa_days(text, text, jsonb) from public, anon, authenticated;
grant execute on function core.record_keepa_days(text, text, jsonb) to service_role;
comment on function core.record_keepa_days(text, text, jsonb) is
  'Phase 4: Keepa collectors write their daily rows to core (same rows as the legacy keepa_daily upsert). Skips days unchanged since the latest core reading.';
