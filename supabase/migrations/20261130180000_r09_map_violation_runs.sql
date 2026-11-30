-- R-09 violation duration: how long each listing has been below MAP, per channel. Plan:
--
-- APPLIED to production 30 Nov 2026 by Brian Watson (SQL editor). Checks: skip tables 0; unchecked context 1,098 / 196; reasons 401 / 106; violation runs 526 / 51; cron job refresh_map_violation_runs present.
-- docs/r10-retailer-rows-plan.md ("What this unblocks" and "Step 4 and R-09 duration, 30 Nov").
-- Brian Magazu set the priority on 30 Nov 2026 ("R-10 steps 3-4 (PR 291), including MAP history
-- so R-09 can show violation duration").
--
-- ADDITIVE ONLY. NOT APPLIED. Brian Magazu approved applying it on 30 Nov 2026 (16:05); Brian
-- Watson applies it, and the pull request records when.
-- Creates new objects only. No existing table, view, column, trigger, policy, grant or row is
-- changed. No data collection changes: everything it needs is already stored.
--
-- Where the history comes from (all already in production):
--   * MAP and Amazon's price gap: the change history tables that the existing triggers
--     trg_fmic_retail_buybox_map_history / retail_buybox_map_history fill on every change to the
--     MAP row (command.fmic_retail_buybox_map_history since 20 Oct 2026,
--     ledlenser.retail_buybox_map_history since 4 Nov 2026). Each row is the whole MAP row as
--     jsonb (row_data), so map_price and leakage_amount are known at every change.
--   * Retailers (MAP channels): the R-10 observation rows from step 1 on (23 Nov 2026), and before
--     that the old wmt_* / mf_* values in the same change history. Those jsonb keys are frozen
--     history: nothing writes them after R-10 step 4, so naming them here adds no new retailer
--     columns (R-10 acceptance).
--
-- Rules (the same as the screen's):
--   * Amazon is below MAP when the stored gap leakage_amount < 0 (canvas_retail_listings.amz_leakage).
--   * A retailer check is below MAP when its price is below the MAP in force at the time of the
--     check (from the change history; MAP has not changed since 20 Oct, so today this equals the
--     stored MAP). Only active MAP channels count (retailers.map_channel and active).
--   * check_failed rows say nothing and are skipped. R-15 price_search rows are left out.
--   * First-miss rule (R-10 step 3): one no_match after a priced check keeps that check's state;
--     two in a row end it.
--
-- New objects, per client
--   Fender:    command.mv_map_violation_runs          materialized view, owner and service_role only
--              private.mv__command__mv_map_violation_runs()   reader gate (can_read_client_key('fender'))
--              public.canvas_map_violation_runs       read view for the dashboard
--   Ledlenser: ledlenser.mv_map_violation_runs
--              private.mv__ledlenser__mv_map_violation_runs() (can_read_client_key('ledlenser'))
--              ledlenser.canvas_map_violation_runs
--   cron job refresh_map_violation_runs (hourly at :27) refreshes both materialized views.
--   The pattern is the one mv_listing_offer_state_v2 uses (cron job refresh_stock_loss_v2).
--
-- One row per listing and channel that is below MAP now ('amazon' or a retailer slug):
--   below_since             start of the current unbroken run below MAP
--   history_from            first change on record for that listing and channel
--   started_before_history  true when the run began at or before history_from, so the true start
--                           is earlier ("since at least")
--   below_days_30d          days below MAP in the last 30 days (runs added up)
--   tracked_days_30d        days of history inside those 30 days (the M in N of M)
--   computed_at             when the hourly refresh ran
--
-- Why a materialized view: the plain query reads every change-history row (about 237k for Fender
-- on 30 Nov, about 5,700 more a day) and takes about 6 seconds. Read-only test on production,
-- 30 Nov 2026: Fender 526 rows (Amazon 353, Musician's Friend 156, Walmart 17), Ledlenser 51
-- (Amazon 38, Walmart 13). Each equals the count of listings below MAP on that channel now.
--
-- Checks after applying
--   1. Row counts equal today's below-MAP counts per channel:
--        select channel, count(*) from command.mv_map_violation_runs group by 1;
--        select count(*) filter (where leakage_amount < 0) amazon,
--               count(*) filter (where wmt_leakage < 0) walmart,
--               count(*) filter (where mf_leakage < 0) musicians_friend
--        from command.fmic_retail_buybox_map;
--      (Same for ledlenser.mv_map_violation_runs and ledlenser.retail_buybox_map, Amazon and Walmart.)
--   2. The read view is gated: as anon it returns an error (no grant); as a Ledlenser member
--      public.canvas_map_violation_runs returns 0 rows.
--   3. The job exists: select jobname, schedule from cron.job where jobname = 'refresh_map_violation_runs';
--
-- Undo (drops only what this file made):
--   select cron.unschedule('refresh_map_violation_runs');
--   drop view if exists public.canvas_map_violation_runs;
--   drop view if exists ledlenser.canvas_map_violation_runs;
--   drop function if exists private.mv__command__mv_map_violation_runs();
--   drop function if exists private.mv__ledlenser__mv_map_violation_runs();
--   drop materialized view if exists command.mv_map_violation_runs;
--   drop materialized view if exists ledlenser.mv_map_violation_runs;

begin;

-- fender ---------------------------------------------------------------------------------------

create materialized view command.mv_map_violation_runs as
with snaps as materialized (
  -- Slim copy of the change history: one row per change to the listing's MAP row.
  select h.entity_key as asin, h.updated_at as at,
         (h.row_data->>'map_price')::numeric       as map_price,
         (h.row_data->>'leakage_amount')::numeric  as amz_leak,
         (h.row_data->>'wmt_leakage')::numeric     as wmt_leak,
         (h.row_data->>'wmt_checked_at') is not null as wmt_checked,
         (h.row_data->>'mf_leakage')::numeric      as mf_leak,
         (h.row_data->>'mf_checked_at') is not null  as mf_checked
  from command.fmic_retail_buybox_map_history h
  where h.entity_key is not null
), map_periods as (
  -- MAP in force over time: each change of map_price opens a period.
  select asin, map_price, at as valid_from,
         lead(at) over (partition by asin order by at) as valid_to
  from (
    select asin, at, map_price,
           lag(map_price) over (partition by asin order by at) as prev_map,
           row_number() over (partition by asin order by at) as n
    from snaps
  ) s
  where n = 1 or map_price is distinct from prev_map
), map_retailers as (
  select slug from command.retailers where map_channel and active
), first_obs as (
  select asin, retailer, min(observed_at) as first_at
  from command.retail_price_observations where source <> 'price_search'
  group by asin, retailer
), legacy as (
  -- Retailer checks before the observation rows began (step 1 backfill, 23 Nov 2026), read from
  -- the old columns' change history. These keys are frozen: nothing writes them after step 4.
  select s.asin, l.slug as channel, s.at,
         coalesce(case l.slug when 'walmart' then s.wmt_leak else s.mf_leak end < 0, false) as below
  from snaps s
  cross join (values ('walmart'), ('musicians-friend')) as l(slug)
  join map_retailers r on r.slug = l.slug
  left join first_obs f on f.asin = s.asin and f.retailer = l.slug
  where (case l.slug when 'walmart' then s.wmt_checked else s.mf_checked end)
    and s.at < coalesce(f.first_at, 'infinity')
), obs as (
  -- Retailer checks as rows. check_failed says nothing about the price and is skipped; R-15
  -- search rows are left out. A priced check is below MAP against the MAP in force at the time.
  select o.asin, o.retailer as channel, o.observed_at as at, o.status,
         (o.status = 'priced' and mp.map_price is not null
          and o.item_cents < round(mp.map_price * 100)) as priced_below
  from command.retail_price_observations o
  join map_retailers r on r.slug = o.retailer
  left join map_periods mp
    on mp.asin = o.asin and o.observed_at >= mp.valid_from
   and (mp.valid_to is null or o.observed_at < mp.valid_to)
  where o.source <> 'price_search' and o.status in ('priced', 'no_match')
), events as (
  -- Amazon: the stored Amazon gap (leakage_amount) at each change.
  select asin, 'amazon'::text as channel, at, coalesce(amz_leak < 0, false) as below from snaps
  union all
  select asin, channel, at, below from legacy
  union all
  -- First-miss rule (R-10 step 3): one no_match after a priced check keeps that check's state;
  -- a second miss in a row ends it.
  select asin, channel, at,
         case when status = 'priced' then coalesce(priced_below, false)
              when lag(status) over w = 'priced' then coalesce(lag(priced_below) over w, false)
              else false end
  from obs
  window w as (partition by asin, channel order by at)
), changes as (
  -- Keep only the moments the below-MAP state changed.
  select asin, channel, at, below,
         min(at) over (partition by asin, channel) as history_from,
         lead(at) over (partition by asin, channel order by at) as next_at
  from (
    select e.*, lag(below) over (partition by asin, channel order by at) as prev_below
    from events e
  ) e
  where prev_below is null or below <> prev_below
), cur as (
  select distinct on (asin, channel) asin, channel, at as below_since, below, history_from
  from changes
  order by asin, channel, at desc
)
select c.asin::text as asin,
       c.channel,
       c.below_since,
       c.history_from,
       (c.below_since = c.history_from) as started_before_history,
       round((sum(extract(epoch from greatest(
                 coalesce(ch.next_at, now()) - greatest(ch.at, now() - interval '30 days'),
                 interval '0'))) filter (where ch.below) / 86400.0)::numeric, 1) as below_days_30d,
       round((extract(epoch from now() - greatest(c.history_from, now() - interval '30 days')) / 86400.0)::numeric, 1)
         as tracked_days_30d,
       now() as computed_at
from cur c
join changes ch on ch.asin = c.asin and ch.channel = c.channel
where c.below
group by c.asin, c.channel, c.below_since, c.history_from;

create unique index mv_map_violation_runs_asin_channel on command.mv_map_violation_runs (asin, channel);

revoke all on table command.mv_map_violation_runs from public, anon, authenticated, service_role;
grant select on table command.mv_map_violation_runs to service_role;

create function private.mv__command__mv_map_violation_runs()
returns setof command.mv_map_violation_runs
language sql stable security definer set search_path to ''
as $$ select * from command.mv_map_violation_runs where (command.can_read_client_key('fender') or private.is_backend_caller()) $$;

revoke all on function private.mv__command__mv_map_violation_runs() from public, anon, authenticated, service_role;
grant execute on function private.mv__command__mv_map_violation_runs() to authenticated, service_role;

create view public.canvas_map_violation_runs with (security_invoker = true) as
select asin, channel, below_since, history_from, started_before_history,
       below_days_30d, tracked_days_30d, computed_at
from private.mv__command__mv_map_violation_runs();

revoke all on table public.canvas_map_violation_runs from public, anon, authenticated, service_role;
grant select on table public.canvas_map_violation_runs to authenticated, service_role;

-- ledlenser ---------------------------------------------------------------------------------------

create materialized view ledlenser.mv_map_violation_runs as
with snaps as materialized (
  -- Slim copy of the change history: one row per change to the listing's MAP row.
  select h.entity_key as asin, h.updated_at as at,
         (h.row_data->>'map_price')::numeric       as map_price,
         (h.row_data->>'leakage_amount')::numeric  as amz_leak,
         (h.row_data->>'wmt_leakage')::numeric     as wmt_leak,
         (h.row_data->>'wmt_checked_at') is not null as wmt_checked,
         (h.row_data->>'mf_leakage')::numeric      as mf_leak,
         (h.row_data->>'mf_checked_at') is not null  as mf_checked
  from ledlenser.retail_buybox_map_history h
  where h.entity_key is not null
), map_periods as (
  -- MAP in force over time: each change of map_price opens a period.
  select asin, map_price, at as valid_from,
         lead(at) over (partition by asin order by at) as valid_to
  from (
    select asin, at, map_price,
           lag(map_price) over (partition by asin order by at) as prev_map,
           row_number() over (partition by asin order by at) as n
    from snaps
  ) s
  where n = 1 or map_price is distinct from prev_map
), map_retailers as (
  select slug from ledlenser.retailers where map_channel and active
), first_obs as (
  select asin, retailer, min(observed_at) as first_at
  from ledlenser_private.retail_price_observations where source <> 'price_search'
  group by asin, retailer
), legacy as (
  -- Retailer checks before the observation rows began (step 1 backfill, 23 Nov 2026), read from
  -- the old columns' change history. These keys are frozen: nothing writes them after step 4.
  select s.asin, l.slug as channel, s.at,
         coalesce(case l.slug when 'walmart' then s.wmt_leak else s.mf_leak end < 0, false) as below
  from snaps s
  cross join (values ('walmart'), ('musicians-friend')) as l(slug)
  join map_retailers r on r.slug = l.slug
  left join first_obs f on f.asin = s.asin and f.retailer = l.slug
  where (case l.slug when 'walmart' then s.wmt_checked else s.mf_checked end)
    and s.at < coalesce(f.first_at, 'infinity')
), obs as (
  -- Retailer checks as rows. check_failed says nothing about the price and is skipped; R-15
  -- search rows are left out. A priced check is below MAP against the MAP in force at the time.
  select o.asin, o.retailer as channel, o.observed_at as at, o.status,
         (o.status = 'priced' and mp.map_price is not null
          and o.item_cents < round(mp.map_price * 100)) as priced_below
  from ledlenser_private.retail_price_observations o
  join map_retailers r on r.slug = o.retailer
  left join map_periods mp
    on mp.asin = o.asin and o.observed_at >= mp.valid_from
   and (mp.valid_to is null or o.observed_at < mp.valid_to)
  where o.source <> 'price_search' and o.status in ('priced', 'no_match')
), events as (
  -- Amazon: the stored Amazon gap (leakage_amount) at each change.
  select asin, 'amazon'::text as channel, at, coalesce(amz_leak < 0, false) as below from snaps
  union all
  select asin, channel, at, below from legacy
  union all
  -- First-miss rule (R-10 step 3): one no_match after a priced check keeps that check's state;
  -- a second miss in a row ends it.
  select asin, channel, at,
         case when status = 'priced' then coalesce(priced_below, false)
              when lag(status) over w = 'priced' then coalesce(lag(priced_below) over w, false)
              else false end
  from obs
  window w as (partition by asin, channel order by at)
), changes as (
  -- Keep only the moments the below-MAP state changed.
  select asin, channel, at, below,
         min(at) over (partition by asin, channel) as history_from,
         lead(at) over (partition by asin, channel order by at) as next_at
  from (
    select e.*, lag(below) over (partition by asin, channel order by at) as prev_below
    from events e
  ) e
  where prev_below is null or below <> prev_below
), cur as (
  select distinct on (asin, channel) asin, channel, at as below_since, below, history_from
  from changes
  order by asin, channel, at desc
)
select c.asin::text as asin,
       c.channel,
       c.below_since,
       c.history_from,
       (c.below_since = c.history_from) as started_before_history,
       round((sum(extract(epoch from greatest(
                 coalesce(ch.next_at, now()) - greatest(ch.at, now() - interval '30 days'),
                 interval '0'))) filter (where ch.below) / 86400.0)::numeric, 1) as below_days_30d,
       round((extract(epoch from now() - greatest(c.history_from, now() - interval '30 days')) / 86400.0)::numeric, 1)
         as tracked_days_30d,
       now() as computed_at
from cur c
join changes ch on ch.asin = c.asin and ch.channel = c.channel
where c.below
group by c.asin, c.channel, c.below_since, c.history_from;

create unique index mv_map_violation_runs_asin_channel on ledlenser.mv_map_violation_runs (asin, channel);

revoke all on table ledlenser.mv_map_violation_runs from public, anon, authenticated, service_role;
grant select on table ledlenser.mv_map_violation_runs to service_role;

create function private.mv__ledlenser__mv_map_violation_runs()
returns setof ledlenser.mv_map_violation_runs
language sql stable security definer set search_path to ''
as $$ select * from ledlenser.mv_map_violation_runs where (command.can_read_client_key('ledlenser') or private.is_backend_caller()) $$;

revoke all on function private.mv__ledlenser__mv_map_violation_runs() from public, anon, authenticated, service_role;
grant execute on function private.mv__ledlenser__mv_map_violation_runs() to authenticated, service_role;

create view ledlenser.canvas_map_violation_runs with (security_invoker = true) as
select asin, channel, below_since, history_from, started_before_history,
       below_days_30d, tracked_days_30d, computed_at
from private.mv__ledlenser__mv_map_violation_runs();

revoke all on table ledlenser.canvas_map_violation_runs from public, anon, authenticated, service_role;
grant select on table ledlenser.canvas_map_violation_runs to authenticated, service_role;

-- Hourly refresh, both clients ------------------------------------------------------------------

select cron.schedule(
  'refresh_map_violation_runs',
  '27 * * * *',
  $$REFRESH MATERIALIZED VIEW CONCURRENTLY command.mv_map_violation_runs; REFRESH MATERIALIZED VIEW CONCURRENTLY ledlenser.mv_map_violation_runs;$$
);

commit;
