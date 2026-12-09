-- Core migration Phase 5, group "retail" (20261209153645): the core_read retail views map core rows to the
-- canvas view columns (retailer checks, MAP leakage, the two-miss drop-off rule for retailer prices, the latest
-- Featured Offer reading); a member of one client sees only that tenant's rows, staff see both, anon is refused;
-- every view runs as the caller. Accounts from fixtures/40_command_accounts.sql and 90_test_accounts.sql:
-- org A is "fender", org B is "ledlenser". Rolled back at the end.
\set ON_ERROR_STOP 1
begin;

create temporary table actor (who text primary key, role text, uid uuid);
insert into actor values
  ('anon', 'anon', null),
  ('a_admin', 'authenticated', '00000000-0000-0000-0000-0000000000a1'),
  ('b_admin', 'authenticated', '00000000-0000-0000-0000-0000000000b1'),
  ('staff', 'authenticated', '00000000-0000-0000-0000-0000000000c1'),
  ('no_account', 'authenticated', '00000000-0000-0000-0000-0000000000d1');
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
  exception when insufficient_privilege then v := 'denied';
  end;
  reset role;
  reset session authorization;
  return v;
end $$;

-- Fixtures: one listing per tenant with a listing MAP, a Featured Offer reading and Walmart checks.
insert into core.listing (tenant_id, retailer, external_id, title, category)
select id, 'amazon', 'BTRL' || upper(left(client_key, 1)) || '00001', 'Test lamp ' || client_key, 'Lights'
from core.tenant where client_key in ('fender', 'ledlenser');
insert into core.product_price_rule (tenant_id, listing_id, map_price, effective_from, source)
select l.tenant_id, l.id, 100.00, date '2026-01-01', 'test' from core.listing l where l.external_id like 'BTRL_00001';
-- An older rule must not win.
insert into core.product_price_rule (tenant_id, listing_id, map_price, effective_from, source)
select l.tenant_id, l.id, 80.00, date '2025-12-01', 'test' from core.listing l where l.external_id like 'BTRL_00001';
insert into core.reading_run (id, tenant_id, source, legacy_run_key, detail)
select gen_random_uuid(), tenant_id, 'retail_price_check', 'test:run-' || external_id,
       jsonb_build_object('legacy_run_id', 'run-' || external_id)
from core.listing where external_id like 'BTRL_00001';
insert into core.price_observation (tenant_id, listing_id, reading_run_id, observed_at, channel, match_status,
  price_cents, url, store_seller_name, match_confidence, source)
select l.tenant_id, l.id, rr.id, v.at, 'walmart', v.status, v.cents, v.url, v.seller, v.conf, 'test_walmart_v1'
from core.listing l
join core.reading_run rr on rr.legacy_run_key = 'test:run-' || l.external_id
cross join (values (timestamptz '2026-12-01 10:00+00', 'priced', 9000, 'https://www.walmart.com/ip/1', 'Walmart.com', 0.950),
                   (timestamptz '2026-12-02 10:00+00', 'no_match', null, null, null, null),
                   (timestamptz '2026-12-03 10:00+00', 'check_failed', null, null, null, null)) v(at, status, cents, url, seller, conf)
where l.external_id like 'BTRL_00001';
insert into core.offer_observation (tenant_id, listing_id, observed_at, offer_status, featured_offer_withheld,
  offer_price_cents, shipping_cents, detail)
select tenant_id, id, v.at, v.status, false, v.cents, 0,
       jsonb_build_object('buybox_winner', 'ATESTSELLER01', 'featured_offer_state', v.state, 'channels', 'AMZ,WMT',
                          'competitive_price_threshold_cents', 9500)
from core.listing cross join (values (timestamptz '2026-11-30 10:00+00', 'Won', 11000, 'present'),
                                     (timestamptz '2026-12-02 12:00+00', 'Lost', 9500, 'present')) v(at, status, cents, state)
where external_id like 'BTRL_00001';

-- Mapping (as owner: sees everything).
do $$
declare r record;
begin
  select * into r from core_read.canvas_retail_prices where asin = 'BTRLL00001';
  if r is null then raise exception 'no canvas_retail_prices row'; end if;
  if (r.client_key, r.retailer, r.display_name, r.status, r.observed_at, r.last_attempt_at, r.map_price, r.map_channel)
     is distinct from ('ledlenser', 'walmart', 'Walmart', 'no_match', timestamptz '2026-12-02 10:00+00',
                       timestamptz '2026-12-03 10:00+00', 100.00::numeric(10,2), true) then
    raise exception 'canvas_retail_prices mapping wrong: %', r;
  end if;
  if r.leakage is not null or r.is_below_map then raise exception 'no_match row must have no leakage: %', r; end if;

  if (select count(*) from core_read.canvas_retail_price_history where asin = 'BTRLL00001') <> 3 then
    raise exception 'history should keep all three checks';
  end if;
  select * into r from core_read.canvas_retail_price_history where asin = 'BTRLL00001' and status = 'priced';
  if (r.price, r.domain, r.run_id, r.source, r.collector, r.leakage_vs_current_map, r.current_map_price)
     is distinct from (90.00::numeric, 'walmart.com', 'run-BTRLL00001', 'retailer_checker', 'test_walmart_v1',
                       -10.00::numeric, 100.00::numeric(10,2)) then
    raise exception 'canvas_retail_price_history mapping wrong: %', r;
  end if;

  -- One miss keeps the Walmart price (check time = latest priced or no_match); leakage against MAP; latest offer reading.
  select * into r from core_read.canvas_retail_listings where asin = 'BTRLL00001';
  if (r.client_key, r.wmt_price, r.wmt_leakage, r.wmt_checked_at, r.wmt_url, r.wmt_seller, r.offer_price,
      r.amz_leakage, r.buybox_status, r.buybox_winner, r.channels, r.is_map_violation, r.worst_leakage,
      r.competitive_price_threshold_cents, r.mf_price)
     is distinct from ('ledlenser', 90.00::numeric(10,2), -10.00::numeric, timestamptz '2026-12-02 10:00+00',
                       'https://www.walmart.com/ip/1', 'Walmart.com', 95.00::numeric(10,2), -5.00::numeric(10,2),
                       'Lost'::varchar, 'ATESTSELLER01'::varchar, 'AMZ,WMT'::varchar, true, -10.00::numeric, 9500,
                       null::numeric) then
    raise exception 'canvas_retail_listings mapping wrong: %', r;
  end if;
end $$;

-- A second no_match in a row drops the Walmart price.
insert into core.price_observation (tenant_id, listing_id, reading_run_id, observed_at, channel, match_status, source)
select l.tenant_id, l.id, rr.id, '2026-12-04 10:00+00', 'walmart', 'no_match', 'test_walmart_v1'
from core.listing l join core.reading_run rr on rr.legacy_run_key = 'test:run-' || l.external_id
where l.external_id = 'BTRLL00001';
do $$
begin
  if (select wmt_price from core_read.canvas_retail_listings where asin = 'BTRLL00001') is not null then
    raise exception 'two misses should drop the Walmart price';
  end if;
end $$;

-- Isolation: each member sees only their tenant; staff both; no org nothing; anon refused.
do $$
declare v text;
  q text := $q$select coalesce(string_agg(distinct client_key, ',' order by client_key), '') from core_read.%s
               where %s$q$;
  views text[] := array['canvas_retail_listings', 'canvas_retail_prices', 'canvas_retail_price_history'];
  w text;
begin
  foreach w in array views loop
    v := pg_temp.query_as('a_admin', format(q, w, 'asin like ''BTRL_00001'''));
    if v <> 'fender' then raise exception '% Fender member saw %', w, v; end if;
    v := pg_temp.query_as('b_admin', format(q, w, 'asin like ''BTRL_00001'''));
    if v <> 'ledlenser' then raise exception '% Ledlenser member saw %', w, v; end if;
    v := pg_temp.query_as('staff', format(q, w, 'asin like ''BTRL_00001'''));
    if v <> 'fender,ledlenser' then raise exception '% staff saw %', w, v; end if;
    v := pg_temp.query_as('no_account', format(q, w, 'asin like ''BTRL_00001'''));
    if v <> '' then raise exception '% user with no org saw %', w, v; end if;
  end loop;
  -- Retailer lists (legacy) follow the same rule.
  v := pg_temp.query_as('a_admin', format(q, 'canvas_retailers', 'true'));
  if v <> 'fender' then raise exception 'canvas_retailers Fender member saw %', v; end if;
  v := pg_temp.query_as('b_admin', format(q, 'canvas_retailers', 'true'));
  if v <> 'ledlenser' then raise exception 'canvas_retailers Ledlenser member saw %', v; end if;
  foreach w in array array['canvas_retailers', 'canvas_retail_prices', 'canvas_retail_price_history',
    'canvas_price_match_checks', 'canvas_price_matches', 'canvas_retail_listings', 'canvas_withheld_offer_sellers'] loop
    v := pg_temp.query_as('anon', format('select count(*)::text from core_read.%I', w));
    if v <> 'denied' then raise exception 'anon read core_read.%: %', w, v; end if;
    -- Signed-in users can query every view (all underlying tables readable).
    v := pg_temp.query_as('staff', format('select count(*)::text from core_read.%I', w));
    if v = 'denied' then raise exception 'staff refused on core_read.%', w; end if;
  end loop;
end $$;

-- Every view in this group runs as the caller and has no anon or PUBLIC grant.
do $$
declare bad text;
begin
  select string_agg(c.relname, ', ') into bad
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'core_read' and c.relkind = 'v'
    and (c.relname like 'canvas_retail%' or c.relname like 'canvas_price_match%' or c.relname in
         ('canvas_retailers', 'canvas_withheld_offer_sellers', '_retail_check', '_listing_map', '_latest_offer',
          '_legacy_catalog', '_legacy_seller'))
    and not coalesce('security_invoker=true' = any(c.reloptions), false);
  if bad is not null then raise exception 'not security_invoker: %', bad; end if;
  select string_agg(table_name || ':' || grantee, ', ') into bad
  from information_schema.role_table_grants
  where table_schema = 'core_read' and grantee in ('anon', 'PUBLIC');
  if bad is not null then raise exception 'anon or PUBLIC grants: %', bad; end if;
end $$;

rollback;
