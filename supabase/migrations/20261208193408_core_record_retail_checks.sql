-- Core multi-tenant migration, Phase 4: retailer price checks (Walmart and the other retailer checkers) written
-- to core by the collector (docs/core-migration.md, Phase 4).
--
-- Applied to prod 8 Dec 2026 by Claude (Watson session); additive.
--
-- ADDITIVE ONLY. Adds core.record_retail_checks(client, run key, rows). A retailer checker calls it after it
-- appends its rows to the legacy retail_price_observations table, with the same rows (asin, retailer, domain,
-- observed_at, status, item_cents, shipping_cents, msrp_cents, url, title, seller, match_confidence, collector,
-- source). Each call:
--   - finds or creates the reading_run for that collector run (source 'retail_price_check'; legacy_run_key is
--     '<legacy table>:<run key>', the key the Phase 3 copy used, so the catch-up copy joins the same run);
--   - writes one price_observation per row whose ASIN is a core listing, with the mapping the Phase 3 copy used
--     (migration.bf_cu_retail): channel = retailer without '-', else the retailer whose domain matches, else the
--     domain; status -> match_status; item_cents -> price_cents; title -> store_title; seller -> store_seller_name;
--   - skips a row already in core (same listing, channel and time), so a retry or the catch-up copy adds nothing;
--   - returns how many rows it received, wrote, skipped as already there, and could not place (ASIN not in core).
--
-- Undo: drop function core.record_retail_checks(text, text, jsonb); and re-save the collector's previous version.

create or replace function core.record_retail_checks(p_client text, p_run_key text, p_rows jsonb,
  out received integer, out written integer, out already integer, out unlisted integer)
language plpgsql set search_path = '' as $$
declare
  v_tenant uuid;
  v_run uuid;
  v_key text;
begin
  select id into strict v_tenant from core.tenant where client_key = p_client;
  if p_run_key is null or p_run_key = '' then raise exception 'run key required'; end if;
  v_key := coalesce(case p_client when 'fender' then 'command.retail_price_observations'
                                  when 'ledlenser' then 'ledlenser_private.retail_price_observations' end,
                    'retail_price_observations') || ':' || p_run_key;

  drop table if exists pg_temp._rrc;
  create temp table _rrc on commit drop as
  select l.id as listing_id, r->>'asin' as asin,
         (r->>'observed_at')::timestamptz as observed_at,
         coalesce(replace(nullif(r->>'retailer', ''), '-', ''),
                  (select replace(x.slug, '-', '') from command.retailers x
                   where regexp_replace(lower(r->>'domain'), '^www\.', '') = any(x.domains) order by x.slug limit 1),
                  regexp_replace(lower(r->>'domain'), '^www\.', '')) as channel,
         nullif(r->>'status', '') as status,
         (nullif(r->>'item_cents', ''))::numeric::integer as item_cents,
         (nullif(r->>'shipping_cents', ''))::numeric::integer as shipping_cents,
         (nullif(r->>'msrp_cents', ''))::numeric::integer as msrp_cents,
         nullif(r->>'url', '') as url, nullif(r->>'title', '') as title, nullif(r->>'seller', '') as seller,
         (nullif(r->>'match_confidence', ''))::numeric(4,3) as match_confidence,
         coalesce(nullif(r->>'collector', ''), nullif(r->>'source', '')) as source
  from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) r
  left join core.listing l on l.tenant_id = v_tenant and l.retailer = 'amazon' and l.external_id = r->>'asin';

  if exists (select 1 from _rrc where observed_at is null or channel is null) then
    raise exception 'every row needs observed_at and a retailer or domain';
  end if;

  received := (select count(*) from _rrc);
  unlisted := (select count(*) from _rrc where listing_id is null);
  delete from _rrc where listing_id is null;
  delete from _rrc c where exists (select 1 from core.price_observation p
    where p.listing_id = c.listing_id and p.channel = c.channel and p.observed_at = c.observed_at);
  already := received - unlisted - (select count(*) from _rrc)::integer;

  if not exists (select 1 from _rrc) then
    written := 0; drop table _rrc; return;
  end if;

  -- One reading_run per collector run, even when calls overlap.
  perform pg_advisory_xact_lock(hashtext('core.record_retail_checks:' || p_client || ':' || p_run_key));
  select id into v_run from core.reading_run
  where tenant_id = v_tenant and source = 'retail_price_check' and legacy_run_key = v_key
  order by started_at limit 1;
  if v_run is null then
    insert into core.reading_run (tenant_id, source, workflow_name, trigger_type, started_at, status, legacy_run_key,
                                  rows_read, detail)
    values (v_tenant, 'retail_price_check', (select min(source) from _rrc), 'collector',
            coalesce((select min(observed_at) from _rrc), now()), 'running', v_key, 0,
            jsonb_build_object('phase', '4', 'legacy_run_id', p_run_key))
    returning id into v_run;
  end if;

  insert into core.price_observation (tenant_id, listing_id, reading_run_id, observed_at, channel, match_status,
    price_cents, shipping_cents, msrp_cents, url, store_title, store_seller_name, match_confidence, source)
  select v_tenant, c.listing_id, v_run, c.observed_at, c.channel, c.status, c.item_cents, c.shipping_cents,
         c.msrp_cents, c.url, c.title, c.seller, c.match_confidence, c.source
  from _rrc c;
  get diagnostics written = row_count;

  update core.reading_run
     set rows_read = coalesce(rows_read, 0) + received, finished_at = now(), status = 'completed'
   where id = v_run;
  drop table _rrc;
end $$;

revoke all on function core.record_retail_checks(text, text, jsonb) from public, anon, authenticated;
grant execute on function core.record_retail_checks(text, text, jsonb) to service_role;
comment on function core.record_retail_checks(text, text, jsonb) is
  'Phase 4: retailer checkers write their checks to core (same rows as the legacy retail_price_observations insert). Skips rows already in core.';
