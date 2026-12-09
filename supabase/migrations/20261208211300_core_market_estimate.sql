-- Core multi-tenant migration, Phase 4: SmartScout product estimates in core (docs/core-migration.md, Phase 4).
--
-- ADDITIVE ONLY. Adds:
--   - core.market_estimate: one row per ASIN per SmartScout snapshot (estimated monthly units and revenue,
--     TTM and previous-12-month revenue, Buy Box price, ranks, reviews, sellers, 90-day Amazon in-stock rate,
--     page score). Every ASIN SmartScout returns is kept (decision: Brian Watson, 8 Dec 2026, option A):
--     listing_id links to core.listing when the ASIN is a core Amazon listing and is null otherwise (most
--     Fender SmartScout ASINs are not core listings). Append-only. Not partitioned: weekly snapshots of a few
--     thousand ASINs per client are small, and this leaves core.ensure_month_partitions unchanged.
--   - core.record_smartscout(client, snapshot_date): copies that snapshot from the client's legacy table
--     (ledlenser.smartscout_products or command.fmic_smartscout_products) to core. The SmartScout collector
--     calls it right after its legacy upsert; the catch-up copy calls it once per existing snapshot date.
--     One reading_run per legacy load (source 'smartscout', legacy_run_key 'smartscout:<date>:<loaded_at>').
--     An ASIN whose latest core row for that snapshot has the same values is skipped, so retries add nothing;
--     a same-day re-run that changed values adds a newer row (readers take the latest row per ASIN and date).
--     Money is stored in cents. Returns rows read, written, skipped as unchanged, and how many are not core
--     listings (they are still written).
--
-- Applied to prod 8 Dec 2026 by Claude (Watson session); additive. Version 20261208211300 (shorter header in
-- the applied text). Catch-up copy of existing snapshots run the same day. Collector: Ledlenser SmartScout wrench
-- cf36be66 v3.
--
-- Undo: drop function core.record_smartscout(text, date); drop table core.market_estimate;
--       and re-save the SmartScout collector's previous version.

create table core.market_estimate (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references core.tenant(id),
  listing_id uuid references core.listing(id),
  asin text not null,
  parent_asin text,
  reading_run_id uuid references core.reading_run(id),
  observed_at timestamptz not null,
  snapshot_date date not null,
  source text not null default 'smartscout',
  title text,
  tracking_status text,
  est_monthly_units integer,
  est_monthly_revenue_cents bigint,
  ttm_revenue_cents bigint,
  prev_12m_revenue_cents bigint,
  buybox_price_cents integer,
  main_category_rank integer,
  primary_subcategory_rank integer,
  review_count integer,
  review_rating numeric(2,1),
  seller_count integer,
  fba_seller_count integer,
  amazon_in_stock_rate_90 numeric(5,4),
  page_score numeric(4,1),
  listed_since date,
  source_refreshed_on date,
  is_out_of_stock boolean,
  brand_query text
);
create index market_estimate_asin on core.market_estimate (tenant_id, asin, snapshot_date desc);
create index market_estimate_listing on core.market_estimate (listing_id, snapshot_date desc);
create index market_estimate_run on core.market_estimate (reading_run_id);
comment on table core.market_estimate is
  'SmartScout product estimates, one row per ASIN per snapshot (listing_id null when the ASIN is not a core listing). Append-only; readers take the latest row per ASIN and snapshot_date. Money in cents.';

alter table core.market_estimate enable row level security;
create policy market_estimate_read on core.market_estimate for select to authenticated
  using (tenant_id in (select t.id from core.tenant t where command.can_read_organization(t.org_id)));
revoke all on core.market_estimate from public, anon, authenticated, service_role;
grant select on core.market_estimate to authenticated;
grant select, insert on core.market_estimate to service_role;

create or replace function core.record_smartscout(p_client text, p_snapshot_date date,
  out rows_read integer, out written integer, out unchanged integer, out unlisted integer)
language plpgsql set search_path = '' as $$
declare
  v_tenant uuid;
  v_legacy text;
  v_loaded timestamptz;
  v_key text;
  v_run uuid;
begin
  select id into strict v_tenant from core.tenant where client_key = p_client;
  v_legacy := case p_client when 'ledlenser' then 'ledlenser.smartscout_products'
                            when 'fender' then 'command.fmic_smartscout_products' end;
  if v_legacy is null then raise exception 'no SmartScout table for client %', p_client; end if;
  if p_snapshot_date is null then raise exception 'snapshot date required'; end if;

  perform pg_advisory_xact_lock(hashtext('core.record_smartscout:' || p_client));

  drop table if exists pg_temp._rss;
  execute format($q$
    create temp table _rss on commit drop as
    select s.*, l.id as listing_id, false as changed
    from %s s
    left join core.listing l on l.tenant_id = %L and l.retailer = 'amazon' and l.external_id = s.asin
    where s.snapshot_date = %L$q$, v_legacy, v_tenant, p_snapshot_date);

  rows_read := (select count(*) from _rss);
  unlisted := (select count(*) from _rss where listing_id is null);
  written := 0;
  unchanged := 0;
  if rows_read = 0 then drop table _rss; return; end if;

  -- Changed = differs from the latest core row for that ASIN and snapshot (or there is none).
  update _rss s set changed = true
  where not exists (
    select 1 from (select m.* from core.market_estimate m
                   where m.tenant_id = v_tenant and m.asin = s.asin and m.snapshot_date = s.snapshot_date
                   order by m.observed_at desc, m.id desc limit 1) m
    where m.listing_id is not distinct from s.listing_id and m.parent_asin is not distinct from s.parent_asin
      and m.title is not distinct from s.title and m.tracking_status is not distinct from s.tracking_status
      and m.est_monthly_units is not distinct from s.est_monthly_units
      and m.est_monthly_revenue_cents is not distinct from round(s.est_monthly_revenue * 100)::bigint
      and m.ttm_revenue_cents is not distinct from round(s.ttm_revenue * 100)::bigint
      and m.prev_12m_revenue_cents is not distinct from round(s.prev_12m_revenue * 100)::bigint
      and m.buybox_price_cents is not distinct from round(s.buybox_price * 100)::integer
      and m.main_category_rank is not distinct from s.main_category_rank
      and m.primary_subcategory_rank is not distinct from s.primary_subcategory_rank
      and m.review_count is not distinct from s.review_count and m.review_rating is not distinct from s.review_rating
      and m.seller_count is not distinct from s.seller_count and m.fba_seller_count is not distinct from s.fba_seller_count
      and m.amazon_in_stock_rate_90 is not distinct from s.amazon_in_stock_rate_90
      and m.page_score is not distinct from s.page_score and m.listed_since is not distinct from s.listed_since
      and m.source_refreshed_on is not distinct from s.smartscout_last_refreshed
      and m.is_out_of_stock is not distinct from s.is_out_of_stock and m.brand_query is not distinct from s.brand_query);

  if exists (select 1 from _rss where changed) then
    v_loaded := (select max(loaded_at) from _rss);
    v_key := 'smartscout:' || p_snapshot_date || ':' || coalesce(to_char(v_loaded at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'unknown');
    select id into v_run from core.reading_run
    where tenant_id = v_tenant and source = 'smartscout' and legacy_run_key = v_key
    order by started_at limit 1;
    if v_run is null then
      insert into core.reading_run (tenant_id, source, workflow_name, trigger_type, started_at, finished_at, status,
                                    legacy_run_key, rows_read, detail)
      values (v_tenant, 'smartscout', (select max(collector_version) from _rss), 'collector',
              coalesce(v_loaded, now()), coalesce(v_loaded, now()), 'completed', v_key, rows_read,
              jsonb_build_object('phase', '4', 'snapshot_date', p_snapshot_date))
      returning id into v_run;
    end if;

    insert into core.market_estimate (tenant_id, listing_id, asin, parent_asin, reading_run_id, observed_at,
      snapshot_date, source, title, tracking_status, est_monthly_units, est_monthly_revenue_cents, ttm_revenue_cents,
      prev_12m_revenue_cents, buybox_price_cents, main_category_rank, primary_subcategory_rank, review_count,
      review_rating, seller_count, fba_seller_count, amazon_in_stock_rate_90, page_score, listed_since,
      source_refreshed_on, is_out_of_stock, brand_query)
    select v_tenant, s.listing_id, s.asin, s.parent_asin, v_run, coalesce(s.loaded_at, now()), s.snapshot_date,
           'smartscout', s.title, s.tracking_status, s.est_monthly_units, round(s.est_monthly_revenue * 100)::bigint,
           round(s.ttm_revenue * 100)::bigint, round(s.prev_12m_revenue * 100)::bigint,
           round(s.buybox_price * 100)::integer, s.main_category_rank, s.primary_subcategory_rank, s.review_count,
           s.review_rating, s.seller_count, s.fba_seller_count, s.amazon_in_stock_rate_90, s.page_score,
           s.listed_since, s.smartscout_last_refreshed, s.is_out_of_stock, s.brand_query
    from _rss s where s.changed;
    get diagnostics written = row_count;
  end if;

  unchanged := rows_read - written;
  drop table _rss;
end $$;

revoke all on function core.record_smartscout(text, date) from public, anon, authenticated;
grant execute on function core.record_smartscout(text, date) to service_role;
comment on function core.record_smartscout(text, date) is
  'Phase 4: copies one SmartScout snapshot from the client''s legacy table to core.market_estimate. Skips ASINs unchanged since their latest core row for that snapshot.';

notify pgrst, 'reload schema';
