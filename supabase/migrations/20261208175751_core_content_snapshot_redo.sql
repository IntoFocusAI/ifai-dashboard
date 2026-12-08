-- Core multi-tenant migration, Phase 3b redo: listing content snapshots.
--
-- NOT ADDITIVE: empties core.content_snapshot (rows the Phase 3b copy wrote on 8 Dec; nothing reads core yet)
-- and copies it again.
--
-- Applied: production, 8 Dec 2026 17:57 UTC, by Claude after Brian Watson said "apply the redo" (version
-- 20261208175751; shorter header in the applied text). Result: Fender 17,266 snapshots, Ledlenser 1,696; 57 MB.
--
-- Why: the first copy kept 318,306 snapshots (Fender 316,610, Ledlenser 1,696; 679 MB) because older legacy
-- rows carry three bookkeeping fields that change on every read (checked_at, raw_payload_ref,
-- keepa_last_update), so nearly every row looked like a content change. With those three fields added to the
-- list of non-content fields, Fender has 17,266 content changes in 363,177 legacy rows.
--
-- Undo: none needed (core is not read); re-running this file gives the same result.

delete from migration.backfill_check where phase = '3b' and step like 'bf_content%';
truncate core.content_snapshot;
delete from core.reading_run where source = 'listing_content' and detail->>'phase' = '3b';

-- ===== Listing content =====
create or replace function migration.bf_content(p_client text, p_month date,
  out legacy_count bigint, out core_count bigint, out note text)
language plpgsql set search_path = '' as $$
declare
  v_tenant uuid;
  v_run uuid;
  v_src text := case p_client when 'fender' then 'command.fmic_listing_content_history'
                              when 'ledlenser' then 'ledlenser.listing_content_history' end;
  v_from date := date_trunc('month', p_month)::date;
  v_to date := (date_trunc('month', p_month) + interval '1 month')::date;
  -- Stock, fee, price and tracking metrics: a change in these alone is not a content change.
  v_volatile text[] := array['new_oos_pct_90', 'amazon_oos_pct_90', 'amazon_oos_count_30', 'amazon_oos_count_90',
    'last_price_change_at', 'last_rating_update_at', 'suggested_lower_price', 'competitive_price_threshold',
    'referral_fee_pct', 'fba_pick_pack_fee', 'sales_rank_reference', 'availability_amazon_delay', 'has_reviews',
    'rating_state', 'tracking_since', 'source',
    -- bookkeeping fields that change on every read (older rows only)
    'checked_at', 'raw_payload_ref', 'keepa_last_update'];
  v_changes bigint; v_unlisted bigint;
begin
  select id into strict v_tenant from core.tenant where client_key = p_client;
  if v_src is null then raise exception 'no content history table for client %', p_client; end if;

  insert into core.reading_run (tenant_id, source, workflow_name, trigger_type, started_at, finished_at, status,
                                legacy_run_key, detail)
  values (v_tenant, 'listing_content', 'core phase 3b backfill', 'backfill',
          v_from::timestamp at time zone 'UTC', v_to::timestamp at time zone 'UTC', 'completed',
          format('%s:%s', v_src, to_char(v_from, 'YYYY-MM')),
          jsonb_build_object('phase', '3b', 'legacy_table', v_src, 'month', v_from))
  returning id into v_run;

  execute format($q$
    with h as (
      select h.entity_key as asin, h.updated_at, h.op, h.row_hash, h.row_data as d,
             md5((h.row_data - $4)::text) as ch
      from %s h
      where h.updated_at < $3 and h.updated_at >= '2025-11-01'
    ), c as (
      select h.*, lag(h.ch) over (partition by h.asin order by h.updated_at, h.row_hash) as prev_ch from h
    ), m as (
      select * from c where c.updated_at >= $2 and c.prev_ch is distinct from c.ch
    ), ins as (
      insert into core.content_snapshot (tenant_id, listing_id, reading_run_id, observed_at, content_hash, title,
        bullets, description, image_count, video_count, aplus_state, attributes)
      select $1, l.id, $5, m.updated_at, m.ch, m.d->>'title',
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
    select (select count(*) from h where h.updated_at >= $2), (select count(*) from m), (select count(*) from ins),
           (select count(*) from m where not exists (select 1 from core.listing l where l.tenant_id = $1
              and l.retailer = 'amazon' and l.external_id = m.asin))
  $q$, v_src)
  into legacy_count, v_changes, core_count, v_unlisted
  using v_tenant, v_from, v_to, v_volatile, v_run;

  update core.reading_run set rows_read = legacy_count, expected_count = v_changes where id = v_run;
  note := format('legacy hash-log rows %s, of which content changes %s; copied %s; changes whose ASIN is not a core listing: %s',
                 legacy_count, v_changes, core_count, v_unlisted);
  if core_count + v_unlisted <> v_changes then
    raise exception 'content % % check failed: %', p_client, v_from, note;
  end if;
end $$;

revoke all on function migration.bf_content(text, date) from public, anon, authenticated, service_role;

update migration.backfill_queue
   set status = 'pending', error = null, legacy_count = null, core_count = null, note = null,
       started_at = null, finished_at = null
 where fn = 'bf_content';

do $do$
begin
  if to_regclass('cron.job') is not null then
    execute $s$
      select cron.schedule('core_phase3_backfill', '* * * * *',
        'set statement_timeout = ''25min''; select migration.run_backfill_chunk()')
      where not exists (select 1 from cron.job where jobname = 'core_phase3_backfill')$s$;
  end if;
end $do$;
