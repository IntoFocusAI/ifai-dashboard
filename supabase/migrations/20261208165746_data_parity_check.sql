-- FDD X-40 (decision 221, 8 Dec 2026): data parity check. For every data feed, each client must have
-- data from the same engines and sources, or a stated reason. Found 8 Dec: Ledlenser had no
-- API-engine fact checks (fixed in ledlenser_ai_subchat_collector v5, same PR).
--
-- ADDITIVE ONLY. One new table, three new functions. No existing table, view, function, grant or
-- row is changed. Read-only over client data: the check only counts rows.
--   1. command.data_parity_reasons: the stated reasons. One row per (feed, source, client_key); client_key
--      '*' covers every client. Staff edit it through the two functions below (or as owner in the
--      Supabase table editor). Seeded with the reasons known on 8 Dec 2026.
--   2. public.data_parity_check(p_days int default 30, p_expect_days int default 90): one row per feed,
--      engine or source, and client: the latest row time, the row count over p_days, passed, and a
--      reason. A source is expected for every client in command.client_organizations once any client
--      has rows from it in the last p_expect_days. A client passes with rows in the last p_days, or with
--      a stated reason (reason column says so). A client with no rows and no reason fails with
--      "Needs fix". IntoFocus staff and service_role only.
--   3. public.data_parity_reason_set(feed, source, client_key, reason) and
--      public.data_parity_reason_clear(feed, source, client_key): IntoFocus staff only.
-- Feeds are listed in the function, with each client's table (the clients' collectors write to
-- different schemas until X-41). A client with no table for a feed reads as no rows, so a new client
-- fails every expected source until its collectors run or a reason is stated.
--
-- Check after applying:
--   select * from public.data_parity_check() where not passed;   -- as service_role / owner
--   set role anon; select public.data_parity_check();             -- permission denied
--
-- Undo (nothing else depends on these):
--   drop function if exists public.data_parity_reason_clear(text, text, text);
--   drop function if exists public.data_parity_reason_set(text, text, text, text);
--   drop function if exists public.data_parity_check(integer, integer);
--   drop table if exists command.data_parity_reasons;
--   notify pgrst, 'reload schema';
--
-- Applied: 8 Dec 2026 by the X-40 worker (Claude) for Brian Watson, via Toolbelt apply_migration; recorded
-- version 20261208165746 (this file is named with it). Checked: anon cannot execute the functions and
-- signed-in users cannot select the table; the check returned 90 rows, 85 passed, 5 failed (Ledlenser
-- API-engine fact checks, before the collector fix reached the data).

begin;

create table command.data_parity_reasons (
  feed text not null,
  source text not null,
  client_key text not null,
  reason text not null check (char_length(btrim(reason)) between 5 and 500),
  added_by text not null default 'migration',
  added_at timestamptz not null default now(),
  primary key (feed, source, client_key)
);
comment on table command.data_parity_reasons is
  'X-40 data parity: why a client has no data from a feed''s engine or source that another client has. client_key ''*'' = every client. Staff edit through public.data_parity_reason_set / _clear.';

alter table command.data_parity_reasons enable row level security;
-- Staff read (the table is not granted to signed-in users; staff use the functions).
create policy staff_read on command.data_parity_reasons for select to authenticated
  using (command.is_intofocus_admin() and (client_key = '*' or command.can_read_client_key(client_key)));
revoke all on command.data_parity_reasons from public, anon, authenticated;
grant select, insert, update, delete on command.data_parity_reasons to service_role;

insert into command.data_parity_reasons (feed, source, client_key, reason) values
  ('retail_prices', 'musicians-friend', 'ledlenser',
   'Musician''s Friend sells music gear, not Ledlenser lights; it is on Fender''s retailer list only (R-10, 23 Nov 2026).'),
  ('retail_prices', 'guitar-center', 'ledlenser',
   'Guitar Center sells music gear, not Ledlenser lights; display-only retailer on Fender''s list (23 Nov 2026).'),
  ('retail_prices', 'reverb', 'ledlenser',
   'Reverb is a music gear marketplace found by R-15 price-match searches for Fender; it does not list Ledlenser lights.');

create function public.data_parity_check(p_days integer default 30, p_expect_days integer default 90)
returns table (feed text, source text, client_key text, latest_at timestamptz, rows_in_window bigint,
               passed boolean, reason text)
language plpgsql stable security definer set search_path = '' as $$
declare
  d record;
  parts text[] := '{}';
  obs text;
begin
  if not (command.is_intofocus_admin() or coalesce(auth.role(), '') = 'service_role' or session_user = current_user) then
    raise exception 'Only IntoFocus staff can run the data parity check.' using errcode = '42501';
  end if;
  if p_days is null or p_expect_days is null or p_days < 1 or p_expect_days < p_days then
    raise exception 'p_days must be at least 1 and p_expect_days at least p_days.';
  end if;

  -- Feeds: (feed, client, table, source expression, time column, row filter).
  for d in select * from (values
    ('ai_shopping_answers', 'fender',    'command.fmic_ai_simulations',            'engine',    'created_at', $f$call_status = 'answered' and coalesce(prompt_kind, '') <> 'probe'$f$),
    ('ai_shopping_answers', 'ledlenser', 'ledlenser.ai_simulations',               'engine',    'created_at', $f$call_status = 'answered' and coalesce(prompt_kind, '') <> 'probe'$f$),
    ('ai_fact_checks',      'fender',    'command.fmic_ai_simulations',            'engine',    'created_at', $f$call_status = 'answered' and prompt_kind = 'probe'$f$),
    ('ai_fact_checks',      'ledlenser', 'ledlenser.ai_simulations',               'engine',    'created_at', $f$call_status = 'answered' and prompt_kind = 'probe'$f$),
    ('ai_citations',        'fender',    'command.fmic_ai_citations',              'engine',    'created_at', 'true'),
    ('ai_citations',        'ledlenser', 'ledlenser.ai_citations',                 'engine',    'created_at', 'true'),
    ('ai_answer_readings',  'fender',    'command.ai_answer_readings',             'engine',    'read_at',    $f$client_key = 'fender'$f$),
    ('ai_answer_readings',  'ledlenser', 'command.ai_answer_readings',             'engine',    'read_at',    $f$client_key = 'ledlenser'$f$),
    ('amazon_catalog',      'fender',    'command.fmic_electric_catalog_history',  $f$'catalog harvester'$f$, 'updated_at', 'true'),
    ('amazon_catalog',      'ledlenser', 'ledlenser.catalog_history',              $f$'catalog harvester'$f$, 'updated_at', 'true'),
    ('listing_content',     'fender',    'command.fmic_listing_content_history',   $f$'keepa content'$f$,     'updated_at', 'true'),
    ('listing_content',     'ledlenser', 'ledlenser.listing_content_history',      $f$'keepa content'$f$,     'updated_at', 'true'),
    ('keepa_daily',         'fender',    'command.fmic_keepa_daily',               $f$coalesce(source, 'keepa')$f$, 'loaded_at', 'true'),
    ('keepa_daily',         'ledlenser', 'ledlenser.keepa_daily',                  $f$coalesce(source, 'keepa')$f$, 'loaded_at', 'true'),
    ('keepa_stats',         'fender',    'command.fmic_keepa_stats',               $f$'keepa'$f$,             'checked_at', 'true'),
    ('keepa_stats',         'ledlenser', 'ledlenser.keepa_stats',                  $f$'keepa'$f$,             'checked_at', 'true'),
    ('amazon_buybox',       'fender',    'command.fmic_retail_buybox_map_history', $f$'buy box and MAP audit'$f$, 'updated_at', 'true'),
    ('amazon_buybox',       'ledlenser', 'ledlenser.retail_buybox_map_history',    $f$'buy box and MAP audit'$f$, 'updated_at', 'true'),
    ('amazon_sellers',      'fender',    'command.fmic_sellers_history',           $f$'seller harvester'$f$,  'updated_at', 'true'),
    ('amazon_sellers',      'ledlenser', 'ledlenser.sellers_history',              $f$'seller harvester'$f$,  'updated_at', 'true'),
    ('smartscout',          'fender',    'command.fmic_smartscout_products',       $f$'smartscout'$f$,        'loaded_at',  'true'),
    ('smartscout',          'ledlenser', 'ledlenser.smartscout_products',          $f$'smartscout'$f$,        'loaded_at',  'true'),
    ('retail_prices',       'fender',    'command.retail_price_observations',      $f$coalesce(retailer, '(unlisted seller)')$f$, 'observed_at', 'true'),
    ('retail_prices',       'ledlenser', 'ledlenser_private.retail_price_observations', $f$coalesce(retailer, '(unlisted seller)')$f$, 'observed_at', 'true'),
    ('price_match',         'fender',    'command.price_match_checks',             'provider',  'searched_at', 'true'),
    ('price_match',         'ledlenser', 'ledlenser_private.price_match_checks',   'provider',  'searched_at', 'true'),
    ('spec_readiness',      'fender',    'command.fmic_spec_readiness',            $f$'amazon and brand site'$f$, 'checked_at', 'true'),
    ('spec_readiness',      'ledlenser', 'ledlenser.spec_readiness',               $f$'amazon and brand site'$f$, 'checked_at', 'true'),
    ('findability',         'fender',    'command.fmic_spec_findability_attempt',  $f$'brand site'$f$,        'attempt_at', 'true'),
    ('findability',         'ledlenser', 'ledlenser.spec_findability_attempt',     $f$'brand site'$f$,        'attempt_at', 'true'),
    ('kpi_summary',         'fender',    'command.fmic_brand_kpi_summary',         $f$'metrics sync'$f$,      'created_at', 'true'),
    ('kpi_summary',         'ledlenser', 'ledlenser.brand_kpi_summary',            $f$'metrics sync'$f$,      'created_at', 'true'),
    ('division_metrics',    'fender',    'command.fmic_division_metrics',          $f$'metrics sync'$f$,      'created_at', 'true'),
    ('division_metrics',    'ledlenser', 'ledlenser.division_metrics',             $f$'metrics sync'$f$,      'created_at', 'true')
  ) v(feed, client_key, rel, source_sql, time_col, where_sql)
  loop
    if to_regclass(d.rel) is null then continue; end if;
    parts := parts || format(
      'select %L::text as feed, (%s)::text as source, %L::text as client_key, max(%I)::timestamptz as latest_at, '
      'count(*) filter (where %I > now() - make_interval(days => %s))::bigint as rows_in_window '
      'from %s where (%s) and %I > now() - make_interval(days => %s) group by 2',
      d.feed, d.source_sql, d.client_key, d.time_col, d.time_col, p_days,
      d.rel, d.where_sql, d.time_col, p_expect_days);
  end loop;
  obs := coalesce(nullif(array_to_string(parts, ' union all '), ''),
    'select null::text, null::text, null::text, null::timestamptz, null::bigint where false');

  return query execute format($q$
  with obs(feed, source, client_key, latest_at, rows_in_window) as (%s),
  expected as (select distinct o.feed, o.source from obs o),
  grid as (select e.feed, e.source, c.client_key from expected e cross join command.client_organizations c)
  select g.feed, g.source, g.client_key, o.latest_at, coalesce(o.rows_in_window, 0)::bigint,
         coalesce(o.rows_in_window, 0) > 0 or r.reason is not null,
         case
           when coalesce(o.rows_in_window, 0) > 0 and r.reason is not null
             then 'Has data; the stated reason is no longer needed: ' || r.reason
           when coalesce(o.rows_in_window, 0) > 0 then null
           when r.reason is not null then 'Stated reason: ' || r.reason
           when o.latest_at is not null
             then format('Needs fix: no rows in the last %%s days (latest %%s).', %s, to_char(o.latest_at at time zone 'UTC', 'YYYY-MM-DD'))
           else format('Needs fix: no rows in the last %%s days; another client has this source.', %s)
         end
  from grid g
  left join obs o on o.feed = g.feed and o.source = g.source and o.client_key = g.client_key
  left join lateral (
    select x.reason from command.data_parity_reasons x
    where x.feed = g.feed and x.source = g.source and x.client_key in (g.client_key, '*')
    order by (x.client_key = '*') limit 1
  ) r on true
  order by 1, 2, 3
  $q$, obs, p_days, p_expect_days);
end $$;
comment on function public.data_parity_check(integer, integer) is
  'X-40: per feed, engine or source and client: latest row, rows in the last p_days, passed and reason. Staff and service_role only.';

create function public.data_parity_reason_set(p_feed text, p_source text, p_client_key text, p_reason text)
returns void
language plpgsql security definer set search_path = '' as $$
declare who text;
begin
  if not command.is_intofocus_admin() then
    raise exception 'Only IntoFocus staff can state a data parity reason.' using errcode = '42501';
  end if;
  if p_client_key <> '*' and not exists (select 1 from command.client_organizations where client_key = p_client_key) then
    raise exception 'Unknown client %.', p_client_key;
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) not between 5 and 500 then
    raise exception 'A reason must be 5 to 500 characters.';
  end if;
  select coalesce(nullif(btrim(u.display_name), ''), auth.uid()::text) into who
  from (select 1) one left join command.user_profiles u on u.id = auth.uid();
  insert into command.data_parity_reasons (feed, source, client_key, reason, added_by)
  values (btrim(p_feed), btrim(p_source), p_client_key, btrim(p_reason), coalesce(who, 'staff'))
  on conflict (feed, source, client_key) do update
    set reason = excluded.reason, added_by = excluded.added_by, added_at = now();
end $$;
comment on function public.data_parity_reason_set(text, text, text, text) is
  'X-40: state why a client has no data from a feed source (client_key ''*'' = every client). IntoFocus staff only.';

create function public.data_parity_reason_clear(p_feed text, p_source text, p_client_key text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not command.is_intofocus_admin() then
    raise exception 'Only IntoFocus staff can clear a data parity reason.' using errcode = '42501';
  end if;
  delete from command.data_parity_reasons
  where feed = p_feed and source = p_source and client_key = p_client_key;
end $$;
comment on function public.data_parity_reason_clear(text, text, text) is
  'X-40: remove a stated data parity reason. IntoFocus staff only.';

revoke all on function public.data_parity_check(integer, integer),
  public.data_parity_reason_set(text, text, text, text),
  public.data_parity_reason_clear(text, text, text) from public, anon;
grant execute on function public.data_parity_check(integer, integer),
  public.data_parity_reason_set(text, text, text, text),
  public.data_parity_reason_clear(text, text, text) to authenticated, service_role;

commit;

notify pgrst, 'reload schema';
