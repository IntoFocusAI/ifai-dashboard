-- Core multi-tenant migration, Phase 3a fix: retailer price checks with no retailer.
--
-- ADDITIVE ONLY (replaces migration.bf_retail_prices, a backfill function added the same day by
-- 20261208164607, and re-queues its two failed chunks; no legacy object or data changes).
--
-- Why: the two bf_retail_prices chunks failed on 8 Dec ("null value in column channel"): price-search rows
-- (collector r15_price_search_*) for retailers outside the retailer list have an empty retailer and only a
-- domain (Fender 23 rows, Ledlenser 5). The channel is now the retailer without hyphens; else the
-- command.retailers slug whose domains include the row's domain (hyphens dropped); else the domain itself
-- (for example chucklevins.com).
--
-- Applied: production, 8 Dec 2026 17:25 UTC, by Claude for Brian Watson (version 20261208172527; shorter header
-- in the applied text). Both chunks then passed: Fender 12,103 rows, Ledlenser 2,497.
--
-- Undo: re-apply the bf_retail_prices definition from 20261208164607, then
--   delete from core.price_observation where reading_run_id in
--     (select id from core.reading_run where source = 'retail_price_check');
--   delete from core.reading_run where source = 'retail_price_check';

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
      select $1, l.id, rr.id, r.observed_at,
             coalesce(replace(r.retailer, '-', ''),
                      (select replace(x.slug, '-', '') from command.retailers x
                       where regexp_replace(lower(r.domain), '^www\.', '') = any(x.domains) order by x.slug limit 1),
                      regexp_replace(lower(r.domain), '^www\.', '')),
             r.status, r.item_cents, r.shipping_cents,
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

revoke all on function migration.bf_retail_prices(text, date) from public, anon, authenticated, service_role;

update migration.backfill_queue set status = 'pending', error = null
where fn = 'bf_retail_prices' and status = 'failed';

do $do$
begin
  if to_regclass('cron.job') is not null then
    execute $s$
      select cron.schedule('core_phase3_backfill', '* * * * *',
        'set statement_timeout = ''25min''; select migration.run_backfill_chunk()')
      where not exists (select 1 from cron.job where jobname = 'core_phase3_backfill')$s$;
  end if;
end $do$;
