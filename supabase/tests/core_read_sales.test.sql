-- Core migration Phase 5 (20261209153236; hourly materialized views and Keepa stats since 20261209155730, catalog price and the
-- legacy population since 20261209160223):
-- core_read.canvas_listing_sales_loss_v2 and
-- core_read.canvas_listing_offer_state_v2 (and their helper core_read._amazon_stock_day) rebuild the stock-loss
-- figures from core Keepa readings and SmartScout estimates: the latest reading of a day wins, in stock = a
-- new-offer price in that reading, no Buy Box = in stock without a Buy Box price, SmartScout takes the latest
-- snapshot (latest row within it) in dollars, Keepa stats the latest stats reading; offer-state episodes group
-- consecutive days. The figures come from materialized views read through member-checked readers. A Fender member sees
-- only Fender rows, a Ledlenser admin only Ledlenser rows, staff both, anon nothing; every view runs as the
-- caller. Accounts come from fixtures/40_command_accounts.sql and 90_test_accounts.sql (org A fender, org B
-- ledlenser). Rolled back at the end.
\set ON_ERROR_STOP 1
begin;

create temporary table actor (who text primary key, role text, uid uuid);
insert into actor values
  ('anon', 'anon', null),
  ('a_admin', 'authenticated', '00000000-0000-0000-0000-0000000000a1'),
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
  exception when insufficient_privilege then v := 'refused';
  end;
  reset role;
  reset session authorization;
  return v;
end $$;

-- Fixtures: one Ledlenser listing with ten Keepa days and one Fender listing with one day.
insert into core.listing (tenant_id, retailer, external_id, title, is_bundle)
select id, 'amazon', 'BTESTSL' || client_key, 'Test ' || client_key, null from core.tenant
where client_key in ('fender', 'ledlenser');

create temporary table fx as
select t.client_key, t.id as tenant_id, l.id as listing_id, l.external_id as asin
from core.tenant t join core.listing l on l.tenant_id = t.id and l.external_id = 'BTESTSL' || t.client_key;

insert into core.offer_observation (tenant_id, listing_id, observed_at, offer_status, detail)
select tenant_id, listing_id, now() - interval '2 days', 'old', '{"featured_offer_state": "withheld"}'::jsonb from fx
union all
select tenant_id, listing_id, now() - interval '1 hour', 'won',
  jsonb_build_object('featured_offer_state', 'shown', 'featured_offer_checked_at', '2027-01-02T03:04:05Z') from fx;

-- Run A: a monthly copy that started before the days it holds (its start is not a check time).
-- Run B: a collector run today that re-read one day.
insert into core.reading_run (id, tenant_id, source, started_at, status, trigger_type)
select gen_random_uuid(), tenant_id, 'keepa', (current_date - 40)::timestamp at time zone 'UTC', 'completed', 'backfill' from fx;
create temporary table runs as
select fx.client_key, fx.tenant_id, fx.listing_id, rr.id as run_a, null::uuid as run_b
from fx join core.reading_run rr on rr.tenant_id = fx.tenant_id and rr.source = 'keepa'
  and rr.started_at = (current_date - 40)::timestamp at time zone 'UTC';
update runs set run_b = gen_random_uuid();
insert into core.reading_run (id, tenant_id, source, started_at, status, trigger_type)
select run_b, tenant_id, 'keepa', '2030-01-01 00:00+00', 'completed', 'collector' from runs;

-- Ledlenser, run A: days -10..-1. -4 in stock without a Buy Box; -3 and -2 out of stock.
insert into core.rank_rating_observation (tenant_id, listing_id, reading_run_id, observed_at, sales_rank, sales_rank_drops)
select r.tenant_id, r.listing_id, r.run_a, (current_date - g)::timestamp at time zone 'UTC', 1000 + g, g
from runs r cross join generate_series(1, 10) g where r.client_key = 'ledlenser';
insert into core.price_observation (tenant_id, listing_id, reading_run_id, observed_at, channel, price_cents)
select r.tenant_id, r.listing_id, r.run_a, (current_date - g)::timestamp at time zone 'UTC', ch, 5000
from runs r cross join generate_series(1, 10) g cross join (values ('new_offer'), ('buybox'), ('new_offer_min')) c(ch)
where r.client_key = 'ledlenser' and g not in (2, 3) and not (g = 4 and ch = 'buybox');
-- Ledlenser, run B: day -3 re-read, now in stock with a Buy Box (the latest reading wins).
insert into core.rank_rating_observation (tenant_id, listing_id, reading_run_id, observed_at, sales_rank, sales_rank_drops)
select tenant_id, listing_id, run_b, (current_date - 3)::timestamp at time zone 'UTC', 999, 7 from runs where client_key = 'ledlenser';
insert into core.price_observation (tenant_id, listing_id, reading_run_id, observed_at, channel, price_cents)
select tenant_id, listing_id, run_b, (current_date - 3)::timestamp at time zone 'UTC', ch, 4900
from runs cross join (values ('new_offer'), ('buybox')) c(ch) where client_key = 'ledlenser';
-- Fender: one out-of-stock day.
insert into core.rank_rating_observation (tenant_id, listing_id, reading_run_id, observed_at, sales_rank)
select tenant_id, listing_id, run_a, (current_date - 1)::timestamp at time zone 'UTC', 5 from runs where client_key = 'fender';

-- SmartScout: an older snapshot, then the latest snapshot twice (the later row wins).
insert into core.market_estimate (tenant_id, listing_id, asin, observed_at, snapshot_date, est_monthly_units,
  est_monthly_revenue_cents, ttm_revenue_cents, prev_12m_revenue_cents)
select tenant_id, listing_id, asin, now() - interval '9 days', current_date - 9, 1, 100, 100, 100 from fx where client_key = 'ledlenser'
union all
select tenant_id, listing_id, asin, now() - interval '3 hours', current_date - 2, 9, 999, null, null from fx where client_key = 'ledlenser'
union all
select tenant_id, listing_id, asin, now() - interval '2 hours', current_date - 2, 30, 300000, 0, 1234567 from fx where client_key = 'ledlenser';

-- Keepa stats: an older and a newer reading for the Ledlenser listing (the newer wins); none for Fender.
insert into core.listing_stat_observation (tenant_id, listing_id, asin, observed_at, sales_rank_current,
  sales_rank_drops_30, sales_rank_drops_90)
select tenant_id, listing_id, asin, now() - interval '3 days', 1, 1, 1 from fx where client_key = 'ledlenser'
union all
select tenant_id, listing_id, asin, now() - interval '1 hour', 4321, 17, 55 from fx where client_key = 'ledlenser';

-- Featured Offer check: the Fender listing was checked after its last offer change (the check time wins).
insert into core.listing_offer_check (listing_id, tenant_id, featured_offer_checked_at)
select listing_id, tenant_id, '2027-02-03 04:05:06+00' from fx where client_key = 'fender';

-- Catalog price: the Ledlenser listing has one; a second Ledlenser listing has a price and no Featured Offer
-- reading (legacy: a catalog row with a price and no Buy Box map row) and still belongs to the population.
insert into core.listing_catalog_state (listing_id, tenant_id, current_price_cents)
select listing_id, tenant_id, 4999 from fx where client_key = 'ledlenser';
insert into core.listing (tenant_id, retailer, external_id, title)
select id, 'amazon', 'BTESTSLcatonly', 'Catalog only' from core.tenant where client_key = 'ledlenser';
insert into core.listing_catalog_state (listing_id, tenant_id, current_price_cents)
select l.id, l.tenant_id, 1250 from core.listing l where l.external_id = 'BTESTSLcatonly';
insert into core.listing (tenant_id, retailer, external_id, title)
select id, 'amazon', 'BTESTSLnoprice', 'No price, no offer' from core.tenant where client_key = 'ledlenser';

-- The views read hourly materialized views: refresh them as the cron job does.
select core.refresh_stock_loss_v2();

-- Mapping (as owner: RLS does not apply).
do $$
declare r record; v_run_b timestamptz := '2030-01-01 00:00+00';
begin
  select * into strict r from core_read.canvas_listing_sales_loss_v2 where asin = 'BTESTSLledlenser';
  if (r.client_key, r.title, r.is_bundle, r.current_price, r.featured_offer_state, r.featured_offer_checked_at)
     is distinct from ('ledlenser'::text, 'Test ledlenser'::text, false, 49.99::numeric, 'shown'::text, '2027-01-02 03:04:05+00'::timestamptz) then
    raise exception 'listing columns: %', r;
  end if;
  if (r.history_from, r.history_through, r.last_in_stock_day, r.offline_now, r.current_oos_days)
     is distinct from (current_date - 10, current_date - 1, current_date - 1, false, 0::bigint) then
    raise exception 'history: %', r;
  end if;
  if (r.observed_days_30, r.in_stock_days_30, r.oos_days_30, r.no_buy_box_days_30,
      r.observed_days_365, r.in_stock_days_365, r.oos_days_365, r.no_buy_box_days_365)
     is distinct from (10::bigint, 9::bigint, 1::bigint, 1::bigint, 10::bigint, 9::bigint, 1::bigint, 1::bigint) then
    raise exception 'day counts (latest reading must win for day -3): %', r;
  end if;
  if (r.smartscout_snapshot_date, r.smartscout_monthly_units, r.smartscout_monthly_revenue, r.smartscout_ttm_revenue,
      r.smartscout_prev_12m_revenue)
     is distinct from (current_date - 2, 30, 3000.00::numeric, 0.00::numeric, 12345.67::numeric) then
    raise exception 'smartscout: %', r;
  end if;
  if (r.revenue_source, r.baseline_method, r.currency, r.revenue_window_start, r.revenue_window_end, r.in_stock_days_used,
      r.baseline_daily_revenue, r.est_lost_revenue_oos_30, r.estimate_label, r.awaiting_inputs_reason)
     is distinct from ('smartscout'::text, 'smartscout_30d'::text, 'USD'::text, current_date - 32, current_date - 2, 9::bigint,
                       333.33::numeric, 333.33::numeric, 'Analyst estimate'::text, null::text) then
    raise exception 'estimate: %', r;
  end if;
  if r.keepa_checked_at is distinct from v_run_b then raise exception 'keepa_checked_at: %', r.keepa_checked_at; end if;
  if (r.sales_rank_current, r.sales_rank_drops_30, r.sales_rank_drops_90) is distinct from (4321, 17, 55) then
    raise exception 'Keepa stats columns (latest stats reading): %', r;
  end if;

  select * into strict r from core_read.canvas_listing_sales_loss_v2 where asin = 'BTESTSLcatonly';
  if (r.current_price, r.featured_offer_state, r.history_through, r.awaiting_inputs_reason)
     is distinct from (12.50::numeric, null::text, null::date, 'no_keepa_history'::text) then
    raise exception 'catalog-only listing: %', r;
  end if;
  if exists (select 1 from core_read.canvas_listing_sales_loss_v2 where asin = 'BTESTSLnoprice') then
    raise exception 'a listing with no price and no Featured Offer reading is not in the legacy population';
  end if;

  -- Fender: one day out of stock, no SmartScout row, no check time (only the monthly copy read it).
  select * into strict r from core_read.canvas_listing_sales_loss_v2 where asin = 'BTESTSLfender';
  if (r.client_key, r.offline_now, r.current_oos_days, r.awaiting_inputs_reason, r.keepa_checked_at, r.sales_rank_current,
      r.featured_offer_checked_at)
     is distinct from ('fender'::text, true, 1::bigint, 'no_sales_source'::text, null::timestamptz, null::integer,
                       '2027-02-03 04:05:06+00'::timestamptz) then
    raise exception 'fender row: %', r;
  end if;

  -- Offer-state episodes: day -4 no Buy Box, day -2 out of stock; -3 is in stock after the re-read.
  if (select string_agg(format('%s:%s:%s:%s:%s:%s', state, current_date - start_day, current_date - end_day, days, ongoing,
                               rank_drops_activity), ',' order by start_day)
      from core_read.canvas_listing_offer_state_v2 where asin = 'BTESTSLledlenser')
     is distinct from 'no_buy_box:4:4:1:f:4,out_of_stock:2:2:1:f:2' then
    raise exception 'offer states: %', (select string_agg(format('%s', x), ',') from core_read.canvas_listing_offer_state_v2 x
                                        where asin = 'BTESTSLledlenser');
  end if;
  if (select format('%s:%s:%s:%s', client_key, state, ongoing, source) from core_read.canvas_listing_offer_state_v2
      where asin = 'BTESTSLfender') is distinct from 'fender:out_of_stock:t:Keepa (Amazon.com)' then
    raise exception 'fender offer state wrong';
  end if;
end $$;

-- Who sees what.
do $$
declare q text; v text; o text; col text; f text; l text;
begin
  foreach v in array array['canvas_listing_sales_loss_v2', 'canvas_listing_offer_state_v2', '_amazon_stock_day'] loop
    col := case when v = '_amazon_stock_day' then 'asin' else 'client_key' end;
    f := case when v = '_amazon_stock_day' then 'BTESTSLfender' else 'fender' end;
    l := case when v = '_amazon_stock_day' then 'BTESTSLledlenser' else 'ledlenser' end;
    q := format('select coalesce(string_agg(distinct %s, '','' order by %s), ''none'') from core_read.%I where asin like ''BTESTSL%%''',
                col, col, v);
    o := pg_temp.query_as('a_admin', q);
    if o is distinct from f then raise exception '% fender member saw %', v, o; end if;
    o := pg_temp.query_as('b_admin', q);
    if o is distinct from l then raise exception '% ledlenser admin saw %', v, o; end if;
    o := pg_temp.query_as('staff', q);
    if o is distinct from f || ',' || l then raise exception '% staff saw %', v, o; end if;
    o := pg_temp.query_as('anon', q);
    if o is distinct from 'refused' then raise exception '% anon got %', v, o; end if;
  end loop;
end $$;

-- Signed-in users cannot read the materialized views (no RLS) or the refresh directly, only through the readers.
do $$
declare o text; mv text;
begin
  foreach mv in array array['mv_listing_stock_day', 'mv_listing_sales_loss', 'mv_listing_offer_state', 'mv_amazon_stock_day', 'mv_listing_sales_loss_v2', 'mv_listing_offer_state_v2'] loop
    o := pg_temp.query_as('staff', format('select count(*)::text from core.%I', mv));
    if o is distinct from 'refused' then raise exception 'staff read core.% directly: %', mv, o; end if;
  end loop;
  o := pg_temp.query_as('a_admin', 'select core.refresh_stock_loss_v2()::text');
  if o is distinct from 'refused' then raise exception 'a member could refresh: %', o; end if;
  o := pg_temp.query_as('anon', 'select count(*)::text from core.read_listing_sales_loss()');
  if o is distinct from 'refused' then raise exception 'anon called the reader: %', o; end if;
  o := pg_temp.query_as('staff', 'select count(*)::text from core.read_listing_sales_loss_v2()');
  if o is distinct from 'refused' then raise exception 'the retired reader is still callable: %', o; end if;
  -- A member calling the reader directly gets only its tenant.
  o := pg_temp.query_as('a_admin', 'select string_agg(distinct client_key, '','') from core.read_listing_sales_loss() where asin like ''BTESTSL%''');
  if o is distinct from 'fender' then raise exception 'reader gave a fender member %', o; end if;
end $$;

-- Every view runs as the caller; grants are explicit.
do $$
declare bad text;
begin
  select string_agg(c.relname, ', ') into bad
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'core_read' and c.relname in ('canvas_listing_sales_loss_v2', 'canvas_listing_offer_state_v2', '_amazon_stock_day')
    and not coalesce(c.reloptions @> array['security_invoker=true'], false);
  if bad is not null then raise exception 'not security_invoker: %', bad; end if;
  if (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'core_read' and c.relname in ('canvas_listing_sales_loss_v2', 'canvas_listing_offer_state_v2', '_amazon_stock_day')) <> 3 then
    raise exception 'views missing';
  end if;
  if has_table_privilege('anon', 'core_read.canvas_listing_sales_loss_v2', 'select')
     or has_table_privilege('anon', 'core_read.canvas_listing_offer_state_v2', 'select')
     or has_table_privilege('anon', 'core_read._amazon_stock_day', 'select') then
    raise exception 'anon can select';
  end if;
  if not has_table_privilege('service_role', 'core_read.canvas_listing_sales_loss_v2', 'select') then
    raise exception 'service_role cannot select';
  end if;
end $$;

rollback;
