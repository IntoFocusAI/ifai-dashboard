-- Core multi-tenant migration, Phase 3c: catch-up copy (docs/core-migration.md).
--
-- ADDITIVE ONLY in effect: adds six catch-up functions in the migration schema, replaces migration.bf_ai with a
-- version that also fills gaps, queues one chunk per function per client and re-schedules the temporary
-- pg_cron job core_phase3_backfill (it removes itself when the queue is empty). The functions insert into
-- core.* and migration.*; bf_ai also refreshes the status, end time and call counts of AI audit runs it
-- copied earlier (a run still in progress at the first copy). Legacy tables are read, never changed.
--
-- Copies what the legacy tables gained since the Phase 3 copy. Re-runnable: run it again just before Phase 4
-- (queue the chunks with that day's date) and it copies only what is new.
--   bf_cu_keepa        Keepa days whose listing and day are not yet in core. A day already copied keeps the
--                      values it had when copied (Keepa reloads today's row during the day).
--   bf_cu_retail       retailer price checks newer than the latest one in core (by listing, channel and time)
--   bf_cu_buybox       Featured Offer changes after the latest offer row in core
--   bf_cu_content      content changes after the latest snapshot in core
--   bf_cu_spec         spec readiness rows after the latest Amazon spec row in core
--   bf_cu_findability  findability attempts after the latest web-page row in core
--   bf_ai              answers not in the crosswalk; also citations and probe plans missing for answers and
--                      audit runs copied earlier, and an engine run is reused when one exists for that audit
--                      run and engine.
--
-- Applied: production, 8 Dec 2026 18:21 UTC, by Claude for Brian Watson (version 20261208182114; shorter header
-- in the applied text). First run results: docs/core-migration.md, "Catch-up copy".
--
-- Watch:
--   select fn, client_key, status, legacy_count, core_count, note, error
--     from migration.backfill_queue where phase = '3c' order by id;
--
-- Undo: rows copied by a catch-up chunk carry reading runs with detail->>'phase' = '3c' (AI rows: crosswalk
-- rows created after this migration). drop function migration.bf_cu_keepa(text, date),
-- migration.bf_cu_retail(text, date), migration.bf_cu_buybox(text, date), migration.bf_cu_content(text, date),
-- migration.bf_cu_spec(text, date), migration.bf_cu_findability(text, date); re-apply bf_ai from 20261208165341.

-- ===== Keepa =====
create or replace function migration.bf_cu_keepa(p_client text, p_month date,
  out legacy_count bigint, out core_count bigint, out note text)
language plpgsql set search_path = '' as $$
declare
  v_tenant uuid; v_run uuid;
  v_src text := case p_client when 'fender' then 'command.fmic_keepa_daily' when 'ledlenser' then 'ledlenser.keepa_daily' end;
  v_since date; v_prices bigint; v_unlisted bigint; v_leg_bb numeric; v_core_bb numeric;
begin
  select id into strict v_tenant from core.tenant where client_key = p_client;
  -- Look back a week from the latest copied day: later rows for those days may still be missing.
  select coalesce((max(observed_at) at time zone 'UTC')::date - 7, date '2025-11-01') into v_since
  from core.rank_rating_observation where tenant_id = v_tenant;
  v_since := greatest(v_since, date '2025-11-01');

  insert into core.reading_run (tenant_id, source, workflow_name, trigger_type, started_at, finished_at, status,
                                legacy_run_key, detail)
  values (v_tenant, 'keepa', 'core phase 3c catch-up', 'backfill', now(), now(), 'completed',
          format('%s:catchup:%s', v_src, to_char(now(), 'YYYY-MM-DD"T"HH24:MI')),
          jsonb_build_object('phase', '3c', 'legacy_table', v_src, 'since', v_since))
  returning id into v_run;

  execute format($q$
    create temp table _cu_k on commit drop as
    select k.*, l.id as listing_id
    from %s k
    join core.listing l on l.tenant_id = $1 and l.retailer = 'amazon' and l.external_id = k.asin
    where k.day >= $2
      and not exists (select 1 from core.rank_rating_observation r
                      where r.listing_id = l.id and r.observed_at = k.day::timestamp at time zone 'UTC')
  $q$, v_src) using v_tenant, v_since;

  insert into core.price_observation (tenant_id, listing_id, reading_run_id, observed_at, channel, price_cents,
                                      shipping_cents, source)
  select v_tenant, k.listing_id, v_run, k.day::timestamp at time zone 'UTC', v.channel, round(v.price * 100)::integer,
         v.ship, coalesce(k.source, 'keepa')
  from _cu_k k cross join lateral (values
    ('buybox', k.buybox_price_close, round(k.buybox_shipping_close * 100)::integer),
    ('new_offer', k.new_price_close, null::integer),
    ('new_offer_min', k.new_price_min, null::integer),
    ('amazon_direct', k.amazon_price_close, null::integer)) v(channel, price, ship)
  where v.price is not null;
  get diagnostics v_prices = row_count;

  insert into core.rank_rating_observation (tenant_id, listing_id, reading_run_id, observed_at, sales_rank,
    sales_rank_min, sales_rank_avg, sales_rank_drops, amazon_in_stock, rating, review_count, source)
  select v_tenant, k.listing_id, v_run, k.day::timestamp at time zone 'UTC', k.sales_rank_close, k.sales_rank_min,
         k.sales_rank_avg, k.sales_rank_drops, k.amazon_in_stock, k.rating, k.review_count, coalesce(k.source, 'keepa')
  from _cu_k k;
  get diagnostics core_count = row_count;

  select count(*), coalesce(sum(buybox_price_close), 0) into legacy_count, v_leg_bb from _cu_k;
  select coalesce(sum(price_cents), 0) / 100.0 into v_core_bb
  from core.price_observation where reading_run_id = v_run and channel = 'buybox'
    and observed_at >= v_since::timestamp at time zone 'UTC';
  execute format($q$select count(*) from %s x where x.day >= $2 and not exists (select 1 from core.listing l
      where l.tenant_id = $1 and l.retailer = 'amazon' and l.external_id = x.asin)$q$, v_src)
    into v_unlisted using v_tenant, v_since;

  update core.reading_run set rows_read = legacy_count, expected_count = legacy_count where id = v_run;
  note := format('new Keepa days since %s: %s; price rows %s; Buy Box total legacy %s, core %s; days whose ASIN is not a core listing: %s',
                 v_since, legacy_count, v_prices, v_leg_bb, v_core_bb, v_unlisted);
  if core_count <> legacy_count or round(v_leg_bb * 100) <> round(v_core_bb * 100) then
    raise exception 'Keepa catch-up % check failed: %', p_client, note;
  end if;
  drop table _cu_k;
end $$;

-- ===== Retailer price checks =====
create or replace function migration.bf_cu_retail(p_client text, p_month date,
  out legacy_count bigint, out core_count bigint, out note text)
language plpgsql set search_path = '' as $$
declare
  v_tenant uuid;
  v_src text := case p_client when 'fender' then 'command.retail_price_observations'
                              when 'ledlenser' then 'ledlenser_private.retail_price_observations' end;
  v_since timestamptz; v_runs bigint; v_leg_sum bigint; v_core_sum bigint;
begin
  select id into strict v_tenant from core.tenant where client_key = p_client;
  select coalesce(max(p.observed_at) - interval '1 day', timestamptz '2025-11-01') into v_since
  from core.price_observation p join core.reading_run rr on rr.id = p.reading_run_id
  where p.tenant_id = v_tenant and rr.source = 'retail_price_check' and p.observed_at >= now() - interval '60 days';
  v_since := greatest(v_since, timestamptz '2025-11-01');

  execute format($q$
    create temp table _cu_r on commit drop as
    select r.*, l.id as listing_id,
           coalesce(replace(r.retailer, '-', ''),
                    (select replace(x.slug, '-', '') from command.retailers x
                     where regexp_replace(lower(r.domain), '^www\.', '') = any(x.domains) order by x.slug limit 1),
                    regexp_replace(lower(r.domain), '^www\.', '')) as channel,
           %L || ':' || coalesce(nullif(r.run_id, ''), 'day:' || (r.observed_at at time zone 'UTC')::date) as k
    from %s r
    join core.listing l on l.tenant_id = $1 and l.retailer = 'amazon' and l.external_id = r.asin
    where r.observed_at >= $2
  $q$, v_src, v_src) using v_tenant, v_since;
  delete from _cu_r c where exists (select 1 from core.price_observation p
    where p.listing_id = c.listing_id and p.channel = c.channel and p.observed_at = c.observed_at);

  insert into core.reading_run (tenant_id, source, workflow_name, trigger_type, started_at, finished_at, status,
                                legacy_run_key, rows_read, detail)
  select v_tenant, 'retail_price_check', min(c.collector), 'backfill', min(c.observed_at), max(c.observed_at), 'completed',
         c.k, count(*), jsonb_build_object('phase', '3c', 'legacy_table', v_src, 'legacy_run_id', min(c.run_id))
  from _cu_r c
  where not exists (select 1 from core.reading_run rr where rr.tenant_id = v_tenant and rr.legacy_run_key = c.k)
  group by c.k;
  get diagnostics v_runs = row_count;

  insert into core.price_observation (tenant_id, listing_id, reading_run_id, observed_at, channel, match_status,
    price_cents, shipping_cents, msrp_cents, url, store_title, store_seller_name, match_confidence, source)
  select v_tenant, c.listing_id,
         (select rr.id from core.reading_run rr where rr.tenant_id = v_tenant and rr.legacy_run_key = c.k
          order by rr.started_at limit 1),
         c.observed_at, c.channel, c.status, c.item_cents, c.shipping_cents, c.msrp_cents, c.url, c.title, c.seller,
         c.match_confidence, coalesce(c.collector, c.source)
  from _cu_r c;
  get diagnostics core_count = row_count;

  select count(*), coalesce(sum(item_cents), 0) into legacy_count, v_leg_sum from _cu_r;
  select coalesce(sum(p.price_cents), 0) into v_core_sum from core.price_observation p
  where p.tenant_id = v_tenant and p.observed_at >= v_since
    and exists (select 1 from _cu_r c where c.listing_id = p.listing_id and c.channel = p.channel and c.observed_at = p.observed_at);
  note := format('new checks since %s: %s; new reading runs %s; price total legacy %s, core %s (cents)',
                 v_since, legacy_count, v_runs, v_leg_sum, v_core_sum);
  if core_count <> legacy_count or v_leg_sum <> v_core_sum then
    raise exception 'retail catch-up % check failed: %', p_client, note;
  end if;
  drop table _cu_r;
end $$;

-- ===== Buy Box history =====
create or replace function migration.bf_cu_buybox(p_client text, p_month date,
  out legacy_count bigint, out core_count bigint, out note text)
language plpgsql set search_path = '' as $$
declare
  v_tenant uuid; v_run uuid;
  v_src text := case p_client when 'fender' then 'command.fmic_retail_buybox_map_history'
                              when 'ledlenser' then 'ledlenser.retail_buybox_map_history' end;
  v_since timestamptz; v_changes bigint; v_new_sellers bigint; v_unlisted bigint;
begin
  select id into strict v_tenant from core.tenant where client_key = p_client;
  select coalesce(max(observed_at), timestamptz '2025-11-01') into v_since
  from core.offer_observation where tenant_id = v_tenant;

  execute format($q$
    insert into core.seller (marketplace, seller_key)
    select distinct 'amazon', h.row_data->>'buybox_winner' from %s h
    where h.updated_at > $1 and h.row_data->>'buybox_winner' ~ '^A[0-9A-Z]{8,20}$'
    on conflict (marketplace, seller_key) do nothing
  $q$, v_src) using v_since;
  get diagnostics v_new_sellers = row_count;

  insert into core.reading_run (tenant_id, source, workflow_name, trigger_type, started_at, finished_at, status,
                                legacy_run_key, detail)
  values (v_tenant, 'buybox_history', 'core phase 3c catch-up', 'backfill', now(), now(), 'completed',
          format('%s:catchup:%s', v_src, to_char(now(), 'YYYY-MM-DD"T"HH24:MI')),
          jsonb_build_object('phase', '3c', 'legacy_table', v_src, 'since', v_since))
  returning id into v_run;

  -- The fingerprint and the change test are the ones Phase 3a used; earlier rows give each ASIN's previous state.
  execute format($q$
    with h as (
      select h.entity_key as asin, h.updated_at, h.op, h.row_hash, h.row_data as d,
             md5(concat_ws('|', h.row_data->>'buybox_status', h.row_data->>'buybox_winner', h.row_data->>'offer_price',
               h.row_data->>'featured_offer_withheld', h.row_data->>'featured_offer_state',
               h.row_data->>'featured_offer_observed_price_cents', h.row_data->>'featured_offer_observed_seller')) as fp
      from %s h
      where h.updated_at >= '2025-11-01'
        and h.entity_key in (select x.entity_key from %s x where x.updated_at > $3)
    ), c as (
      select h.*, lag(h.fp) over (partition by h.asin order by h.updated_at, h.row_hash) as prev_fp from h
    ), m as (
      select * from c where c.updated_at > $3 and c.prev_fp is distinct from c.fp
    ), ins as (
      insert into core.offer_observation (tenant_id, listing_id, reading_run_id, observed_at, offer_status,
        featured_offer_withheld, offer_price_cents, shipping_cents, seller_id, detail)
      select $1, l.id, $2, m.updated_at, m.d->>'buybox_status',
             (nullif(m.d->>'featured_offer_withheld', ''))::boolean,
             round((nullif(m.d->>'offer_price', ''))::numeric * 100)::integer,
             (nullif(m.d->>'featured_offer_observed_shipping_cents', ''))::numeric::integer,
             s.id,
             jsonb_strip_nulls(jsonb_build_object(
               'buybox_winner', m.d->>'buybox_winner', 'buybox_share_pct', m.d->'buybox_share_pct',
               'featured_offer_state', m.d->>'featured_offer_state', 'featured_offer_source', m.d->>'featured_offer_source',
               'featured_offer_last_error', m.d->>'featured_offer_last_error',
               'featured_offer_checked_at', m.d->>'featured_offer_checked_at',
               'featured_offer_observed_price_cents', m.d->'featured_offer_observed_price_cents',
               'featured_offer_observed_seller', m.d->>'featured_offer_observed_seller',
               'competitive_external_price_state', m.d->>'competitive_external_price_state',
               'competitive_price_threshold_cents', m.d->'competitive_price_threshold_cents',
               'channels', m.d->'channels', 'legacy_op', m.op, 'legacy_row_hash', m.row_hash))
      from m
      join core.listing l on l.tenant_id = $1 and l.retailer = 'amazon' and l.external_id = m.asin
      left join core.seller s on s.marketplace = 'amazon' and s.seller_key = m.d->>'buybox_winner'
      returning 1
    )
    select (select count(*) from c where c.updated_at > $3), (select count(*) from m), (select count(*) from ins),
           (select count(*) from m where not exists (select 1 from core.listing l where l.tenant_id = $1
              and l.retailer = 'amazon' and l.external_id = m.asin))
  $q$, v_src, v_src)
  into legacy_count, v_changes, core_count, v_unlisted
  using v_tenant, v_run, v_since;

  update core.reading_run set rows_read = legacy_count, expected_count = v_changes where id = v_run;
  note := format('hash-log rows after %s: %s, of which Featured Offer changes %s; copied %s; changes whose ASIN is not a core listing (new since Phase 2): %s; sellers added %s',
                 v_since, legacy_count, v_changes, core_count, v_unlisted, v_new_sellers);
  if core_count + v_unlisted <> v_changes then
    raise exception 'Buy Box catch-up % check failed: %', p_client, note;
  end if;
end $$;

-- ===== Listing content =====
create or replace function migration.bf_cu_content(p_client text, p_month date,
  out legacy_count bigint, out core_count bigint, out note text)
language plpgsql set search_path = '' as $$
declare
  v_tenant uuid; v_run uuid;
  v_src text := case p_client when 'fender' then 'command.fmic_listing_content_history'
                              when 'ledlenser' then 'ledlenser.listing_content_history' end;
  -- Same list as migration.bf_content (20261208175751).
  v_volatile text[] := array['new_oos_pct_90', 'amazon_oos_pct_90', 'amazon_oos_count_30', 'amazon_oos_count_90',
    'last_price_change_at', 'last_rating_update_at', 'suggested_lower_price', 'competitive_price_threshold',
    'referral_fee_pct', 'fba_pick_pack_fee', 'sales_rank_reference', 'availability_amazon_delay', 'has_reviews',
    'rating_state', 'tracking_since', 'source', 'checked_at', 'raw_payload_ref', 'keepa_last_update'];
  v_since timestamptz; v_changes bigint; v_unlisted bigint;
begin
  select id into strict v_tenant from core.tenant where client_key = p_client;
  select coalesce(max(observed_at), timestamptz '2025-11-01') into v_since
  from core.content_snapshot where tenant_id = v_tenant;

  insert into core.reading_run (tenant_id, source, workflow_name, trigger_type, started_at, finished_at, status,
                                legacy_run_key, detail)
  values (v_tenant, 'listing_content', 'core phase 3c catch-up', 'backfill', now(), now(), 'completed',
          format('%s:catchup:%s', v_src, to_char(now(), 'YYYY-MM-DD"T"HH24:MI')),
          jsonb_build_object('phase', '3c', 'legacy_table', v_src, 'since', v_since))
  returning id into v_run;

  execute format($q$
    with h as (
      select h.entity_key as asin, h.updated_at, h.op, h.row_hash, h.row_data as d,
             md5((h.row_data - $4)::text) as ch
      from %s h
      where h.updated_at >= '2025-11-01'
        and h.entity_key in (select x.entity_key from %s x where x.updated_at > $3)
    ), c as (
      select h.*, lag(h.ch) over (partition by h.asin order by h.updated_at, h.row_hash) as prev_ch from h
    ), m as (
      select * from c where c.updated_at > $3 and c.prev_ch is distinct from c.ch
    ), ins as (
      insert into core.content_snapshot (tenant_id, listing_id, reading_run_id, observed_at, content_hash, title,
        bullets, description, image_count, video_count, aplus_state, attributes)
      select $1, l.id, $2, m.updated_at, m.ch, m.d->>'title',
             case when jsonb_typeof(m.d->'bullets') = 'array'
                  then array(select jsonb_array_elements_text(m.d->'bullets')) end,
             m.d->>'description',
             (nullif(m.d->>'image_count', ''))::numeric::integer,
             (nullif(m.d->>'video_count', ''))::numeric::integer,
             m.d->>'aplus_state',
             jsonb_strip_nulls(m.d - array['title', 'bullets', 'description', 'image_count', 'video_count', 'aplus_state'])
               || jsonb_build_object('legacy_op', m.op, 'legacy_row_hash', m.row_hash)
      from m
      join core.listing l on l.tenant_id = $1 and l.retailer = 'amazon' and l.external_id = m.asin
      returning 1
    )
    select (select count(*) from c where c.updated_at > $3), (select count(*) from m), (select count(*) from ins),
           (select count(*) from m where not exists (select 1 from core.listing l where l.tenant_id = $1
              and l.retailer = 'amazon' and l.external_id = m.asin))
  $q$, v_src, v_src)
  into legacy_count, v_changes, core_count, v_unlisted
  using v_tenant, v_run, v_since, v_volatile;

  update core.reading_run set rows_read = legacy_count, expected_count = v_changes where id = v_run;
  note := format('hash-log rows after %s: %s, of which content changes %s; copied %s; changes whose ASIN is not a core listing (new since Phase 2): %s',
                 v_since, legacy_count, v_changes, core_count, v_unlisted);
  if core_count + v_unlisted <> v_changes then
    raise exception 'content catch-up % check failed: %', p_client, note;
  end if;
end $$;

-- ===== Spec readiness =====
create or replace function migration.bf_cu_spec(p_client text, p_month date,
  out legacy_count bigint, out core_count bigint, out note text)
language plpgsql set search_path = '' as $$
declare
  v_tenant uuid;
  v_src text := case p_client when 'fender' then 'command.fmic_spec_readiness' when 'ledlenser' then 'ledlenser.spec_readiness' end;
  v_bp text := case p_client when 'fender' then 'fender_' else 'brand_site_' end;
  v_since timestamptz; v_runs bigint; v_amazon bigint; v_brand bigint;
begin
  select id into strict v_tenant from core.tenant where client_key = p_client;
  select coalesce(max(observed_at), timestamptz '2025-11-01') into v_since
  from core.spec_observation where tenant_id = v_tenant and surface = 'amazon';

  execute format($q$
    create temp table _cu_s on commit drop as
    select to_jsonb(r) as j, r.asin, l.id as listing_id, coalesce(r.checked_at, r.created_at) as t,
           %L || ':' || coalesce(nullif(r.batch_run_id, ''), 'day:' || (coalesce(r.checked_at, r.created_at) at time zone 'UTC')::date) as k,
           r.collector_version
    from %s r
    join core.listing l on l.tenant_id = $1 and l.retailer = 'amazon' and l.external_id = r.asin
    where coalesce(r.checked_at, r.created_at) > $2
  $q$, v_src, v_src) using v_tenant, v_since;

  insert into core.reading_run (tenant_id, source, workflow_name, trigger_type, started_at, finished_at, status,
                                legacy_run_key, rows_read, detail)
  select v_tenant, 'spec_readiness', 'spec readiness', 'backfill', min(s.t), max(s.t), 'completed', s.k, count(*),
         jsonb_build_object('phase', '3c', 'legacy_table', v_src, 'collector_version', min(s.collector_version))
  from _cu_s s
  where not exists (select 1 from core.reading_run rr where rr.tenant_id = v_tenant and rr.legacy_run_key = s.k)
  group by s.k;
  get diagnostics v_runs = row_count;

  insert into core.spec_observation (tenant_id, listing_id, reading_run_id, observed_at, surface, page_url,
    page_found, fields_found, fields, completeness, detail)
  select v_tenant, s.listing_id,
         (select rr.id from core.reading_run rr where rr.tenant_id = v_tenant and rr.legacy_run_key = s.k
          order by rr.started_at limit 1),
         s.t, v.surface,
         case when v.surface = 'brand_site' then s.j->>(v_bp || 'url') end,
         case when v.surface = 'brand_site' then (s.j->>(v_bp || 'found'))::boolean else (s.j->>'amazon_checked')::boolean end,
         case when jsonb_typeof(s.j->(v.prefix || 'spec_values')) = 'object'
              then array(select jsonb_object_keys(s.j->(v.prefix || 'spec_values'))) end,
         case when jsonb_typeof(s.j->(v.prefix || 'spec_values')) = 'object' then s.j->(v.prefix || 'spec_values') else '{}'::jsonb end,
         round((s.j->>(v.prefix || 'completeness_pct'))::numeric / 100, 4),
         jsonb_strip_nulls(
           (select coalesce(jsonb_object_agg(substr(e.key, length(v.prefix) + 1), e.value), '{}'::jsonb)
            from jsonb_each(s.j) e
            where e.key like v.prefix || '%'
              and e.key not in (v.prefix || 'spec_values', v.prefix || 'completeness_pct', v.prefix || 'url',
                                v.prefix || 'found', 'amazon_checked'))
           || jsonb_build_object('legacy_id', s.j->>'id', 'title', s.j->>'title', 'category', s.j->>'category',
                'batch_run_id', s.j->>'batch_run_id', 'collector_version', s.j->>'collector_version',
                'created_at', s.j->>'created_at', 'legacy_table', v_src))
  from _cu_s s
  cross join lateral (values ('amazon', 'amazon_'), ('brand_site', v_bp)) v(surface, prefix)
  where v.surface = 'amazon' or s.j->>(v_bp || 'url') is not null or (s.j->>(v_bp || 'found'))::boolean;
  get diagnostics core_count = row_count;

  select count(*) into legacy_count from _cu_s;
  select count(*) into v_amazon from core.spec_observation o
  where o.tenant_id = v_tenant and o.surface = 'amazon' and o.observed_at > v_since;
  v_brand := core_count - legacy_count;
  note := format('new rows after %s: %s; new reading runs %s; Amazon rows now after that time %s; brand-site rows %s',
                 v_since, legacy_count, v_runs, v_amazon, v_brand);
  if v_amazon <> legacy_count then
    raise exception 'spec catch-up % check failed: %', p_client, note;
  end if;
  drop table _cu_s;
end $$;

-- ===== Findability =====
create or replace function migration.bf_cu_findability(p_client text, p_month date,
  out legacy_count bigint, out core_count bigint, out note text)
language plpgsql set search_path = '' as $$
declare
  v_tenant uuid;
  v_src text := case p_client when 'fender' then 'command.fmic_spec_findability_attempt'
                              when 'ledlenser' then 'ledlenser.spec_findability_attempt' end;
  v_since timestamptz; v_runs bigint;
begin
  select id into strict v_tenant from core.tenant where client_key = p_client;
  select coalesce(max(observed_at), timestamptz '2025-11-01') into v_since
  from core.spec_observation where tenant_id = v_tenant and surface = 'web_page';

  execute format($q$
    create temp table _cu_f on commit drop as
    select r.*, l.id as listing_id, %L || ':day:' || (r.attempt_at at time zone 'UTC')::date as k
    from %s r
    join core.listing l on l.tenant_id = $1 and l.retailer = 'amazon' and l.external_id = r.asin
    where r.attempt_at > $2
  $q$, v_src, v_src) using v_tenant, v_since;

  insert into core.reading_run (tenant_id, source, workflow_name, trigger_type, started_at, finished_at, status,
                                legacy_run_key, rows_read, detail)
  select v_tenant, 'spec_findability', 'spec findability', 'backfill', min(f.attempt_at), max(f.attempt_at), 'completed',
         f.k, count(*), jsonb_build_object('phase', '3c', 'legacy_table', v_src)
  from _cu_f f
  where not exists (select 1 from core.reading_run rr where rr.tenant_id = v_tenant and rr.legacy_run_key = f.k)
  group by f.k;
  get diagnostics v_runs = row_count;

  insert into core.spec_observation (tenant_id, listing_id, reading_run_id, observed_at, surface, page_url,
    page_found, fields_found, fields, completeness, detail)
  select v_tenant, f.listing_id,
         (select rr.id from core.reading_run rr where rr.tenant_id = v_tenant and rr.legacy_run_key = f.k
          order by rr.started_at limit 1),
         f.attempt_at, 'web_page', coalesce(f.resolved_url, f.canonical_url),
         f.findability_state in ('exact_official_product', 'official_family_page'),
         case jsonb_typeof(f.schema_fields_present)
           when 'array' then array(select jsonb_array_elements_text(f.schema_fields_present))
           when 'object' then array(select jsonb_object_keys(f.schema_fields_present)) end,
         coalesce(case when jsonb_typeof(f.structured_identifiers) = 'object' then f.structured_identifiers end, '{}'::jsonb),
         null,
         jsonb_strip_nulls(to_jsonb(f) - array['asin', 'attempt_at', 'resolved_url', 'listing_id', 'k'])
           || jsonb_build_object('legacy_table', v_src)
  from _cu_f f;
  get diagnostics core_count = row_count;

  select count(*) into legacy_count from _cu_f;
  note := format('new attempts after %s: %s; new reading runs %s', v_since, legacy_count, v_runs);
  if core_count <> legacy_count then
    raise exception 'findability catch-up % check failed: %', p_client, note;
  end if;
  drop table _cu_f;
end $$;

-- ===== AI answers (re-runnable; fills gaps) =====
create or replace function migration.bf_ai(p_client text, p_month date,
  out legacy_count bigint, out core_count bigint, out note text)
language plpgsql set search_path = '' as $$
declare
  v_tenant uuid;
  v_schema text := case p_client when 'fender' then 'command' when 'ledlenser' then 'ledlenser' end;
  v_sims text := case p_client when 'fender' then 'command.fmic_ai_simulations' when 'ledlenser' then 'ledlenser.ai_simulations' end;
  v_runs text := case p_client when 'fender' then 'command.fmic_audit_runs' when 'ledlenser' then 'ledlenser.audit_runs' end;
  v_cits text := case p_client when 'fender' then 'command.fmic_ai_citations' when 'ledlenser' then 'ledlenser.ai_citations' end;
  v_probe text := case p_client when 'fender' then 'command.fmic_ai_probe_plan' when 'ledlenser' then 'ledlenser.ai_probe_plan' end;
  v_phase text := case when exists (select 1 from migration.crosswalk x where x.legacy_schema = v_schema
                                      and x.new_table = 'llm_answer') then '3c' else '3b' end;
  v_n_runs bigint; v_upd_runs bigint; v_n_llm bigint; v_cit_leg bigint; v_cit_core bigint; v_probe_leg bigint;
  v_probe_core bigint; v_no_rev bigint; v_winner bigint; v_winner_raw bigint;
begin
  select id into strict v_tenant from core.tenant where client_key = p_client;
  if v_sims is null then raise exception 'no AI tables for client %', p_client; end if;

  drop table if exists pg_temp._bf_ar, pg_temp._bf_lr, pg_temp._bf_s;

  -- Audit runs not yet copied.
  execute format($q$
    create temp table _bf_ar on commit drop as
    select a.id as legacy_id, gen_random_uuid() as new_id, to_jsonb(a) as j
    from %s a
    where not exists (select 1 from migration.crosswalk x where x.legacy_schema = %L and x.legacy_table = %L
                        and x.legacy_pk = a.id::text and x.new_table = 'reading_run')
  $q$, v_runs, v_schema, split_part(v_runs, '.', 2));

  insert into core.reading_run (id, tenant_id, source, workflow_name, workflow_execution_id, trigger_type, started_at,
                                finished_at, status, expected_count, rows_read, legacy_run_key, detail)
  select a.new_id, v_tenant, 'ai_audit', coalesce(a.j->>'run_kind', 'ai audit'), a.j->>'workflow_execution_id',
         a.j->>'trigger_type', (a.j->>'started_at')::timestamptz, (a.j->>'completed_at')::timestamptz,
         a.j->>'status', (a.j->>'expected_calls')::integer, (a.j->>'answered_calls')::integer,
         v_runs || ':' || a.legacy_id,
         jsonb_strip_nulls(a.j - array['id', 'workflow_execution_id', 'trigger_type', 'started_at', 'completed_at', 'status'])
           || jsonb_build_object('phase', v_phase, 'legacy_table', v_runs)
  from _bf_ar a;
  get diagnostics v_n_runs = row_count;

  insert into migration.crosswalk (legacy_schema, legacy_table, legacy_pk, new_table, new_id, tenant_id)
  select v_schema, split_part(v_runs, '.', 2), a.legacy_id::text, 'reading_run', a.new_id, v_tenant from _bf_ar a;

  -- Audit runs copied earlier whose status, end or call counts have moved on since.
  execute format($q$
    update core.reading_run rr
       set status = a.status, finished_at = a.completed_at, expected_count = a.expected_calls,
           rows_read = a.answered_calls,
           detail = rr.detail || jsonb_strip_nulls(jsonb_build_object('run_state', a.run_state,
                      'attempted_calls', a.attempted_calls, 'error_calls', a.error_calls,
                      'is_published', a.is_published, 'published_at', a.published_at))
      from %s a
      join migration.crosswalk x on x.legacy_schema = %L and x.legacy_table = %L
        and x.legacy_pk = a.id::text and x.new_table = 'reading_run'
     where rr.id = x.new_id
       and (rr.status is distinct from a.status::text or rr.finished_at is distinct from a.completed_at
            or rr.rows_read is distinct from a.answered_calls
            or rr.detail->'is_published' is distinct from to_jsonb(a.is_published))
  $q$, v_runs, v_schema, split_part(v_runs, '.', 2));
  get diagnostics v_upd_runs = row_count;

  -- Simulations not yet copied, with their audit run's reading_run.
  execute format($q$
    create temp table _bf_s on commit drop as
    select s.id as legacy_id, gen_random_uuid() as new_id, s.audit_run_id, coalesce(s.engine, 'unknown') as engine,
           s.model, s.created_at, s.prompt_key, s.winner, s.outcome, to_jsonb(s) as j, x.new_id as reading_run_id
    from %s s
    left join migration.crosswalk x on x.legacy_schema = %L and x.legacy_table = %L
      and x.legacy_pk = s.audit_run_id::text and x.new_table = 'reading_run'
    where not exists (select 1 from migration.crosswalk y where y.legacy_schema = %L and y.legacy_table = %L
                        and y.legacy_pk = s.id::text and y.new_table = 'llm_answer')
  $q$, v_sims, v_schema, split_part(v_runs, '.', 2), v_schema, split_part(v_sims, '.', 2));
  select count(*) into legacy_count from _bf_s;

  -- One engine run per audit run and engine: reuse the one copied earlier when it exists.
  create temp table _bf_lr on commit drop as
  select g.*, coalesce(e.id, gen_random_uuid()) as new_id, e.id is not null as existing
  from (select s.audit_run_id, s.engine, max(s.reading_run_id::text)::uuid as reading_run_id,
               mode() within group (order by s.model) as model, min(s.created_at) as started_at,
               max(s.created_at) as finished_at, count(*) as answers
        from _bf_s s group by s.audit_run_id, s.engine) g
  left join lateral (select lr.id from core.llm_run lr
                     where g.reading_run_id is not null and lr.reading_run_id = g.reading_run_id and lr.engine = g.engine
                     order by lr.started_at limit 1) e on true;

  insert into core.llm_run (id, tenant_id, reading_run_id, engine, engine_model, started_at, finished_at, detail)
  select lr.new_id, v_tenant, lr.reading_run_id, lr.engine, lr.model, lr.started_at, lr.finished_at,
         jsonb_strip_nulls(jsonb_build_object('phase', v_phase, 'legacy_audit_run_id', lr.audit_run_id, 'answers', lr.answers))
  from _bf_lr lr where not lr.existing;
  get diagnostics v_n_llm = row_count;

  update core.llm_run r set finished_at = greatest(r.finished_at, lr.finished_at)
  from _bf_lr lr where lr.existing and r.id = lr.new_id;

  insert into core.llm_answer (id, tenant_id, llm_run_id, prompt_revision_id, repeat_no, answered_at, answer_text,
                               outcome, winner_brand_id, wrong_spec_flag, wrong_spec_reason, detail)
  select s.new_id, v_tenant, lr.new_id, pr.id, coalesce((s.j->>'repeat_no')::integer, 1), s.created_at,
         s.j->>'answer_text',
         case when s.outcome in ('fender_win', 'brand_win') then 'client_win' else s.outcome end,
         b.id, (s.j->>'hallucination_flag')::boolean, s.j->>'hallucination_evidence',
         jsonb_strip_nulls(s.j - array['answer_text', 'repeat_no', 'hallucination_flag', 'hallucination_evidence'])
           || jsonb_build_object('legacy_table', v_sims)
  from _bf_s s
  join _bf_lr lr on lr.audit_run_id is not distinct from s.audit_run_id and lr.engine = s.engine
  left join lateral (
    select r.id from core.prompt p join core.prompt_revision r on r.prompt_id = p.id
    where p.tenant_id = v_tenant and p.prompt_key = s.prompt_key
    order by (r.edited_at <= s.created_at) is true desc,
             case when r.edited_at <= s.created_at then -r.rev else r.rev end
    limit 1) pr on true
  left join lateral (
    select cb.id from core.competitor_brand cb
    where cb.tenant_id = v_tenant
      and lower(cb.name) in (lower(s.winner), lower(split_part(s.winner, '/', 1)))
    order by lower(cb.name) = lower(s.winner) desc limit 1) b on true;
  get diagnostics core_count = row_count;

  insert into migration.crosswalk (legacy_schema, legacy_table, legacy_pk, new_table, new_id, tenant_id)
  select v_schema, split_part(v_sims, '.', 2), s.legacy_id::text, 'llm_answer', s.new_id, v_tenant from _bf_s s;

  select count(*) filter (where a.prompt_revision_id is null), count(*) filter (where a.winner_brand_id is not null)
    into v_no_rev, v_winner
  from core.llm_answer a join _bf_s s on s.new_id = a.id;
  select count(*) into v_winner_raw from _bf_s s
  where s.winner is not null and s.winner not in ('Error', 'Unclear') and s.winner <> '';

  -- Citations of every copied answer that core does not have yet (matched on answer, position and URL).
  execute format($q$
    with want as (
      select x.new_id as answer_id, c.position, c.url, c.domain, c.title
      from %s c
      join migration.crosswalk x on x.legacy_schema = %L and x.legacy_table = %L
        and x.legacy_pk = c.simulation_id::text and x.new_table = 'llm_answer'
      where not exists (select 1 from core.llm_citation k where k.answer_id = x.new_id
                          and k.position is not distinct from c.position and k.url is not distinct from c.url)
    ), ins as (
      insert into core.llm_citation (tenant_id, answer_id, position, url, domain, title)
      select $1, w.answer_id, w.position, w.url, w.domain, w.title from want w
      returning 1
    )
    select (select count(*) from want), (select count(*) from ins)
  $q$, v_cits, v_schema, split_part(v_sims, '.', 2)) into v_cit_leg, v_cit_core using v_tenant;

  -- Probe plans of every copied audit run that core does not have yet (matched on the legacy id).
  execute format($q$
    with want as (
      select p.*, x.new_id as reading_run_id
      from %s p
      join migration.crosswalk x on x.legacy_schema = %L and x.legacy_table = %L
        and x.legacy_pk = p.audit_run_id::text and x.new_table = 'reading_run'
      where not exists (select 1 from core.probe_plan k where k.tenant_id = $1 and k.detail->>'id' = p.id::text)
    ), ins as (
      insert into core.probe_plan (tenant_id, llm_run_id, prompt_revision_id, listing_id, product_id, repeat_no,
                                   probe_kind, detail)
      select $1, null, pr.id, l.id, pd.id, w.repeat_no, 'spec',
             jsonb_strip_nulls(to_jsonb(w) - array['repeat_no', 'reading_run_id'])
               || jsonb_build_object('reading_run_id', w.reading_run_id)
      from want w
      left join core.listing l on l.tenant_id = $1 and l.retailer = 'amazon' and l.external_id = w.asin
      left join lateral (select x.id from core.product x where x.tenant_id = $1 and x.sku = w.sku
                         order by x.created_at limit 1) pd on true
      left join lateral (
        select r.id from core.prompt q join core.prompt_revision r on r.prompt_id = q.id
        where q.tenant_id = $1 and q.prompt_key = w.prompt_key
        order by (r.edited_at <= w.created_at) is true desc,
                 case when r.edited_at <= w.created_at then -r.rev else r.rev end
        limit 1) pr on true
      returning 1
    )
    select (select count(*) from want), (select count(*) from ins)
  $q$, v_probe, v_schema, split_part(v_runs, '.', 2)) into v_probe_leg, v_probe_core using v_tenant;

  note := format('audit runs new %s, refreshed %s; engine runs new %s; answers without a prompt revision %s; winners matched to a brand %s of %s named; citations missing %s, copied %s; probe plans missing %s, copied %s',
                 v_n_runs, v_upd_runs, v_n_llm, v_no_rev, v_winner, v_winner_raw, v_cit_leg, v_cit_core, v_probe_leg, v_probe_core);
  if core_count <> legacy_count or v_cit_leg <> v_cit_core or v_probe_leg <> v_probe_core then
    raise exception 'AI % check failed: %', p_client, note;
  end if;
end $$;

revoke all on function migration.bf_cu_keepa(text, date), migration.bf_cu_retail(text, date),
  migration.bf_cu_buybox(text, date), migration.bf_cu_content(text, date), migration.bf_cu_spec(text, date),
  migration.bf_cu_findability(text, date), migration.bf_ai(text, date)
  from public, anon, authenticated, service_role;

-- ===== Queue: one catch-up per function per client, marked with today's date =====
insert into migration.backfill_queue (phase, fn, client_key, month)
select '3c', f.fn, c.client_key, current_date
from (values (1, 'bf_cu_keepa'), (2, 'bf_cu_retail'), (3, 'bf_cu_buybox'), (4, 'bf_ai'), (5, 'bf_cu_content'),
             (6, 'bf_cu_spec'), (7, 'bf_cu_findability')) f(n, fn)
cross join (values ('fender'), ('ledlenser')) c(client_key)
order by f.n, c.client_key
on conflict do nothing;

do $do$
begin
  if to_regclass('cron.job') is not null then
    execute $s$
      select cron.schedule('core_phase3_backfill', '* * * * *',
        'set statement_timeout = ''25min''; select migration.run_backfill_chunk()')
      where not exists (select 1 from cron.job where jobname = 'core_phase3_backfill')$s$;
  end if;
end $do$;
