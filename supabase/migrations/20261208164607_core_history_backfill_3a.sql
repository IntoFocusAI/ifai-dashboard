-- Core multi-tenant migration, Phase 3a: history backfill machinery, plus Keepa daily, retailer price
-- checks and Buy Box history for both clients (docs/core-migration.md).
--
-- ADDITIVE ONLY. Adds two columns to the (empty until now) core.rank_rating_observation, a queue table, five
-- functions in the migration schema and one temporary pg_cron job. The job copies one chunk a minute from
-- the legacy tables into core and unschedules itself when the queue is empty. It only inserts into core.*
-- and migration.*; legacy tables are read, never changed.
--
-- Why a job: the copy is ~1.6M legacy rows, and the connector that applies migrations stops at 120 seconds.
-- Each chunk runs in its own subtransaction: it either copies completely or not at all (status 'failed' with
-- the error), so a failed chunk can be retried by setting its status back to 'pending'.
--
-- Chunks (D3: only the last 13 months, from 1 Nov 2025, go to core; older rows stay in the legacy tables):
--   keepa_daily        one per client per month. Each Keepa day becomes up to four price rows (channels
--                      buybox with shipping, new_offer, new_offer_min, amazon_direct) and one rank/rating row
--                      (rank close, min, avg, drops, Amazon in stock, rating, reviews). One reading_run per
--                      client-month. Check: rows, and the Buy Box price total, legacy vs core.
--   retail_prices      one per client: command.retail_price_observations (Fender) and
--                      ledlenser_private.retail_price_observations (Ledlenser) become price rows with the
--                      retailer as the channel (hyphens dropped: musiciansfriend, guitarcenter). One
--                      reading_run per legacy run_id (per day when run_id is empty).
--   buybox_history     one per client: the retail_buybox_map hash log becomes offer observations, one row
--                      each time the Featured Offer state changed (status, winner, price, withheld, state,
--                      observed price or seller). Rows that changed only Walmart or Musician's Friend columns
--                      are skipped: those checks are copied from retail_prices. Winners not yet in core.seller
--                      are added as sellers.
--
-- Applied: production, 8 Dec 2026 16:46 UTC, by Claude for Brian Watson (Toolbelt apply_migration, version
-- 20261208164607). All chunks done by 17:31 UTC; the retail price chunks needed 20261208172527 first.
-- Results: docs/core-migration.md, Phase 3.
--
-- Watch:
--   select fn, client_key, month, status, legacy_count, core_count, note, error
--     from migration.backfill_queue where phase = '3a' order by id;
--   select * from cron.job where jobname = 'core_phase3_backfill';   -- gone once the queue is empty
--
-- Undo:
--   select cron.unschedule('core_phase3_backfill');   -- if still scheduled
--   then empty the copied rows (core is not read by anything yet):
--   truncate core.price_observation, core.rank_rating_observation, core.offer_observation;
--   delete from core.reading_run where detail->>'phase' = '3a';
--   drop function migration.run_backfill_chunk(), migration.bf_keepa(text, date),
--     migration.bf_retail_prices(text, date), migration.bf_buybox_history(text, date);
--   drop table migration.backfill_queue;
--   alter table core.rank_rating_observation drop column sales_rank_drops, drop column amazon_in_stock;

alter table core.rank_rating_observation
  add column if not exists sales_rank_drops integer,
  add column if not exists amazon_in_stock boolean;

create table if not exists migration.backfill_queue (
  id bigint generated always as identity primary key,
  phase text not null,
  fn text not null,
  client_key text not null,
  month date,
  status text not null default 'pending' check (status in ('pending', 'running', 'done', 'failed')),
  attempts integer not null default 0,
  started_at timestamptz,
  finished_at timestamptz,
  legacy_count bigint,
  core_count bigint,
  note text,
  error text,
  unique nulls not distinct (fn, client_key, month)
);
alter table migration.backfill_queue enable row level security;
revoke all on migration.backfill_queue from public, anon, authenticated, service_role;
comment on table migration.backfill_queue is 'Phase 3 history copy, one row per chunk. The cron job core_phase3_backfill runs the next pending chunk each minute. Set a failed chunk back to pending to retry it.';

-- ===== Keepa daily =====
create or replace function migration.bf_keepa(p_client text, p_month date,
  out legacy_count bigint, out core_count bigint, out note text)
language plpgsql set search_path = '' as $$
declare
  v_tenant uuid;
  v_run uuid;
  v_src text := case p_client when 'fender' then 'command.fmic_keepa_daily'
                              when 'ledlenser' then 'ledlenser.keepa_daily' end;
  v_from date := date_trunc('month', p_month)::date;
  v_to date := (date_trunc('month', p_month) + interval '1 month')::date;
  v_prices bigint; v_unlisted bigint; v_leg_bb numeric; v_core_bb numeric;
begin
  select id into strict v_tenant from core.tenant where client_key = p_client;
  if v_src is null then raise exception 'no Keepa table for client %', p_client; end if;

  insert into core.reading_run (tenant_id, source, workflow_name, trigger_type, started_at, finished_at, status,
                                legacy_run_key, detail)
  values (v_tenant, 'keepa', 'core phase 3a backfill', 'backfill',
          v_from::timestamp at time zone 'UTC', v_to::timestamp at time zone 'UTC', 'completed',
          format('%s:%s', v_src, to_char(v_from, 'YYYY-MM')),
          jsonb_build_object('phase', '3a', 'legacy_table', v_src, 'month', v_from))
  returning id into v_run;

  execute format($q$
    with k as (
      select k.*, l.id as listing_id
      from %s k
      join core.listing l on l.tenant_id = $1 and l.retailer = 'amazon' and l.external_id = k.asin
      where k.day >= $2 and k.day < $3
    ), p as (
      insert into core.price_observation (tenant_id, listing_id, reading_run_id, observed_at, channel,
                                          price_cents, shipping_cents, source)
      select $1, k.listing_id, $4, k.day::timestamp at time zone 'UTC', v.channel,
             round(v.price * 100)::integer, v.ship, coalesce(k.source, 'keepa')
      from k cross join lateral (values
        ('buybox', k.buybox_price_close, round(k.buybox_shipping_close * 100)::integer),
        ('new_offer', k.new_price_close, null::integer),
        ('new_offer_min', k.new_price_min, null::integer),
        ('amazon_direct', k.amazon_price_close, null::integer)) v(channel, price, ship)
      where v.price is not null
      returning 1
    ), r as (
      insert into core.rank_rating_observation (tenant_id, listing_id, reading_run_id, observed_at, sales_rank,
        sales_rank_min, sales_rank_avg, sales_rank_drops, amazon_in_stock, rating, review_count, source)
      select $1, k.listing_id, $4, k.day::timestamp at time zone 'UTC', k.sales_rank_close, k.sales_rank_min,
             k.sales_rank_avg, k.sales_rank_drops, k.amazon_in_stock, k.rating, k.review_count,
             coalesce(k.source, 'keepa')
      from k
      returning 1
    )
    select (select count(*) from %s x where x.day >= $2 and x.day < $3),
           (select count(*) from r), (select count(*) from p),
           (select count(*) from %s x where x.day >= $2 and x.day < $3
              and not exists (select 1 from core.listing l where l.tenant_id = $1 and l.retailer = 'amazon'
                              and l.external_id = x.asin)),
           (select coalesce(sum(x.buybox_price_close), 0) from %s x where x.day >= $2 and x.day < $3)
  $q$, v_src, v_src, v_src, v_src)
  into legacy_count, core_count, v_prices, v_unlisted, v_leg_bb
  using v_tenant, v_from, v_to, v_run;

  select coalesce(sum(price_cents), 0) / 100.0 into v_core_bb
  from core.price_observation
  where reading_run_id = v_run and channel = 'buybox'
    and observed_at >= v_from::timestamp at time zone 'UTC' and observed_at < v_to::timestamp at time zone 'UTC';

  update core.reading_run set rows_read = legacy_count, expected_count = legacy_count where id = v_run;
  note := format('price rows %s; Buy Box total legacy %s, core %s; days whose ASIN is not a core listing: %s',
                 v_prices, v_leg_bb, v_core_bb, v_unlisted);
  if core_count + v_unlisted <> legacy_count or round(v_leg_bb * 100) <> round(v_core_bb * 100) then
    raise exception 'Keepa % % check failed: %', p_client, v_from, note;
  end if;
end $$;

-- ===== Retailer price checks =====
create or replace function migration.bf_retail_prices(p_client text, p_month date,
  out legacy_count bigint, out core_count bigint, out note text)
language plpgsql set search_path = '' as $$
declare
  v_tenant uuid;
  v_src text := case p_client when 'fender' then 'command.retail_price_observations'
                              when 'ledlenser' then 'ledlenser_private.retail_price_observations' end;
  v_unlisted bigint; v_runs bigint; v_leg_sum bigint; v_core_sum bigint;
begin
  select id into strict v_tenant from core.tenant where client_key = p_client;
  if v_src is null then raise exception 'no retail price table for client %', p_client; end if;

  execute format($q$
    insert into core.reading_run (tenant_id, source, workflow_name, trigger_type, started_at, finished_at, status,
                                  legacy_run_key, rows_read, detail)
    select $1, 'retail_price_check', min(x.collector), 'backfill', min(x.observed_at), max(x.observed_at), 'completed',
           %L || ':' || x.k, count(*),
           jsonb_build_object('phase', '3a', 'legacy_table', %L, 'legacy_run_id', min(x.run_id))
    from (select r.*, coalesce(nullif(r.run_id, ''), 'day:' || (r.observed_at at time zone 'UTC')::date) as k
          from %s r where r.observed_at >= '2025-11-01') x
    group by x.k
  $q$, v_src, v_src, v_src) using v_tenant;
  get diagnostics v_runs = row_count;

  execute format($q$
    with ins as (
      insert into core.price_observation (tenant_id, listing_id, reading_run_id, observed_at, channel, match_status,
        price_cents, shipping_cents, msrp_cents, url, store_title, store_seller_name, match_confidence, source)
      select $1, l.id, rr.id, r.observed_at, replace(r.retailer, '-', ''), r.status, r.item_cents, r.shipping_cents,
             r.msrp_cents, r.url, r.title, r.seller, r.match_confidence, coalesce(r.collector, r.source)
      from %s r
      join core.listing l on l.tenant_id = $1 and l.retailer = 'amazon' and l.external_id = r.asin
      join core.reading_run rr on rr.tenant_id = $1
        and rr.legacy_run_key = %L || ':' || coalesce(nullif(r.run_id, ''), 'day:' || (r.observed_at at time zone 'UTC')::date)
      where r.observed_at >= '2025-11-01'
      returning price_cents
    )
    select (select count(*) from %s r where r.observed_at >= '2025-11-01'),
           (select count(*) from ins), (select coalesce(sum(price_cents), 0) from ins),
           (select coalesce(sum(item_cents), 0) from %s r where r.observed_at >= '2025-11-01'
              and exists (select 1 from core.listing l where l.tenant_id = $1 and l.retailer = 'amazon'
                          and l.external_id = r.asin)),
           (select count(*) from %s r where r.observed_at >= '2025-11-01'
              and not exists (select 1 from core.listing l where l.tenant_id = $1 and l.retailer = 'amazon'
                              and l.external_id = r.asin))
  $q$, v_src, v_src, v_src, v_src, v_src)
  into legacy_count, core_count, v_core_sum, v_leg_sum, v_unlisted
  using v_tenant;

  note := format('reading runs %s; price total legacy %s, core %s (cents); rows whose ASIN is not a core listing: %s',
                 v_runs, v_leg_sum, v_core_sum, v_unlisted);
  if core_count + v_unlisted <> legacy_count or v_leg_sum <> v_core_sum then
    raise exception 'retail prices % check failed: %', p_client, note;
  end if;
end $$;

-- ===== Buy Box history =====
create or replace function migration.bf_buybox_history(p_client text, p_month date,
  out legacy_count bigint, out core_count bigint, out note text)
language plpgsql set search_path = '' as $$
declare
  v_tenant uuid;
  v_run uuid;
  v_src text := case p_client when 'fender' then 'command.fmic_retail_buybox_map_history'
                              when 'ledlenser' then 'ledlenser.retail_buybox_map_history' end;
  v_changes bigint; v_new_sellers bigint; v_unlisted bigint;
begin
  select id into strict v_tenant from core.tenant where client_key = p_client;
  if v_src is null then raise exception 'no Buy Box history table for client %', p_client; end if;

  -- Winners never harvested as sellers still get a seller row (Amazon seller ids only).
  execute format($q$
    insert into core.seller (marketplace, seller_key)
    select distinct 'amazon', h.row_data->>'buybox_winner'
    from %s h
    where h.row_data->>'buybox_winner' ~ '^A[0-9A-Z]{8,20}$'
    on conflict (marketplace, seller_key) do nothing
  $q$, v_src);
  get diagnostics v_new_sellers = row_count;

  insert into core.reading_run (tenant_id, source, workflow_name, trigger_type, started_at, finished_at, status,
                                legacy_run_key, detail)
  values (v_tenant, 'buybox_history', 'core phase 3a backfill', 'backfill', now(), now(), 'completed',
          v_src, jsonb_build_object('phase', '3a', 'legacy_table', v_src))
  returning id into v_run;

  execute format($q$
    with h as (
      select h.entity_key as asin, h.updated_at, h.op, h.row_hash, h.row_data as d,
             md5(concat_ws('|', h.row_data->>'buybox_status', h.row_data->>'buybox_winner', h.row_data->>'offer_price',
               h.row_data->>'featured_offer_withheld', h.row_data->>'featured_offer_state',
               h.row_data->>'featured_offer_observed_price_cents', h.row_data->>'featured_offer_observed_seller')) as fp
      from %s h
      where h.updated_at >= '2025-11-01'
    ), c as (
      select h.*, lag(h.fp) over (partition by h.asin order by h.updated_at, h.row_hash) as prev_fp from h
    ), ins as (
      insert into core.offer_observation (tenant_id, listing_id, reading_run_id, observed_at, offer_status,
        featured_offer_withheld, offer_price_cents, shipping_cents, seller_id, detail)
      select $1, l.id, $2, c.updated_at, c.d->>'buybox_status',
             (nullif(c.d->>'featured_offer_withheld', ''))::boolean,
             round((nullif(c.d->>'offer_price', ''))::numeric * 100)::integer,
             (nullif(c.d->>'featured_offer_observed_shipping_cents', ''))::numeric::integer,
             s.id,
             jsonb_strip_nulls(jsonb_build_object(
               'buybox_winner', c.d->>'buybox_winner', 'buybox_share_pct', c.d->'buybox_share_pct',
               'featured_offer_state', c.d->>'featured_offer_state', 'featured_offer_source', c.d->>'featured_offer_source',
               'featured_offer_last_error', c.d->>'featured_offer_last_error',
               'featured_offer_checked_at', c.d->>'featured_offer_checked_at',
               'featured_offer_observed_price_cents', c.d->'featured_offer_observed_price_cents',
               'featured_offer_observed_seller', c.d->>'featured_offer_observed_seller',
               'competitive_external_price_state', c.d->>'competitive_external_price_state',
               'competitive_price_threshold_cents', c.d->'competitive_price_threshold_cents',
               'channels', c.d->'channels', 'legacy_op', c.op, 'legacy_row_hash', c.row_hash))
      from c
      join core.listing l on l.tenant_id = $1 and l.retailer = 'amazon' and l.external_id = c.asin
      left join core.seller s on s.marketplace = 'amazon' and s.seller_key = c.d->>'buybox_winner'
      where c.prev_fp is distinct from c.fp
      returning 1
    )
    select (select count(*) from h), (select count(*) from ins),
           (select count(*) from c where c.prev_fp is distinct from c.fp),
           (select count(*) from c where c.prev_fp is distinct from c.fp
              and not exists (select 1 from core.listing l where l.tenant_id = $1 and l.retailer = 'amazon'
                              and l.external_id = c.asin))
  $q$, v_src)
  into legacy_count, core_count, v_changes, v_unlisted
  using v_tenant, v_run;

  update core.reading_run set rows_read = legacy_count, expected_count = v_changes where id = v_run;
  note := format('legacy hash-log rows %s, of which Featured Offer changes %s; copied %s; changes whose ASIN is not a core listing: %s; sellers added: %s',
                 legacy_count, v_changes, core_count, v_unlisted, v_new_sellers);
  if core_count + v_unlisted <> v_changes then
    raise exception 'Buy Box history % check failed: %', p_client, note;
  end if;
end $$;

-- ===== Runner =====
create or replace function migration.run_backfill_chunk()
returns text
language plpgsql set search_path = '' set statement_timeout = '25min' as $$
declare
  q record;
  r record;
begin
  -- One chunk at a time: a run still going when the next minute starts makes the next one wait.
  if not pg_try_advisory_xact_lock(hashtext('core_phase3_backfill')) then
    return 'busy';
  end if;
  select * into q from migration.backfill_queue where status = 'pending' order by id limit 1;
  if not found then
    -- cron is referenced through EXECUTE so the function also runs where pg_cron is absent (local tests).
    if to_regclass('cron.job') is not null
       and not exists (select 1 from migration.backfill_queue where status = 'running') then
      execute $u$select cron.unschedule(jobid) from cron.job where jobname = 'core_phase3_backfill'$u$;
    end if;
    return 'idle';
  end if;
  update migration.backfill_queue set status = 'running', started_at = clock_timestamp(), attempts = attempts + 1,
         error = null where id = q.id;
  begin
    execute format('select * from migration.%I($1, $2)', q.fn) into r using q.client_key, q.month;
    update migration.backfill_queue
       set status = 'done', finished_at = clock_timestamp(), legacy_count = r.legacy_count,
           core_count = r.core_count, note = r.note
     where id = q.id;
    insert into migration.backfill_check (phase, step, client_key, legacy_count, core_count, note)
    values (q.phase, q.fn || coalesce(' ' || to_char(q.month, 'YYYY-MM'), ''), q.client_key, r.legacy_count,
            r.core_count, r.note);
  exception when others then
    update migration.backfill_queue set status = 'failed', finished_at = clock_timestamp(), error = sqlerrm
     where id = q.id;
  end;
  return q.fn || ' ' || q.client_key || coalesce(' ' || q.month, '');
end $$;

revoke all on function migration.bf_keepa(text, date), migration.bf_retail_prices(text, date),
  migration.bf_buybox_history(text, date), migration.run_backfill_chunk() from public, anon, authenticated, service_role;

-- ===== Queue =====
insert into migration.backfill_queue (phase, fn, client_key, month)
select '3a', 'bf_keepa', c.client_key, m::date
from (values ('fender'), ('ledlenser')) c(client_key)
cross join generate_series(date '2025-11-01', date_trunc('month', current_date)::date, interval '1 month') m
on conflict do nothing;

insert into migration.backfill_queue (phase, fn, client_key, month)
values ('3a', 'bf_retail_prices', 'fender', null), ('3a', 'bf_retail_prices', 'ledlenser', null),
       ('3a', 'bf_buybox_history', 'fender', null), ('3a', 'bf_buybox_history', 'ledlenser', null)
on conflict do nothing;

-- Keepa days before the 13-month window stay in the legacy tables (moved to cold storage later, D3).
insert into migration.backfill_check (phase, step, client_key, legacy_count, core_count, note)
select '3a', 'keepa_daily before 2025-11-01', 'fender', (select count(*) from command.fmic_keepa_daily where day < '2025-11-01'), 0,
       'outside the 13-month window: left in command.fmic_keepa_daily'
union all
select '3a', 'keepa_daily before 2025-11-01', 'ledlenser', (select count(*) from ledlenser.keepa_daily where day < '2025-11-01'), 0,
       'outside the 13-month window: left in ledlenser.keepa_daily';

-- Every minute until the queue is empty; the runner unschedules the job itself.
do $do$
begin
  if to_regclass('cron.job') is not null then
    execute $s$
      select cron.schedule('core_phase3_backfill', '* * * * *',
        'set statement_timeout = ''25min''; select migration.run_backfill_chunk()')
      where not exists (select 1 from cron.job where jobname = 'core_phase3_backfill')$s$;
  end if;
end $do$;
