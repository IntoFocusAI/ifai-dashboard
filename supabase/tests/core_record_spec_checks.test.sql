-- Core migration Phase 4 (20261208194003): core.record_spec_checks writes a spec collector run's readiness rows
-- (Amazon and brand-site observations) and findability attempts (web_page observations) to core once, keeps one
-- reading_run per collector run and source, counts ASINs not in core, and the catch-up copy adds nothing on top.
-- Only service_role may call it. Rolled back at the end.
\set ON_ERROR_STOP 1
begin;

insert into core.listing (tenant_id, retailer, external_id)
select id, 'amazon', 'BTESTL0006' from core.tenant where client_key = 'ledlenser';
insert into ledlenser.spec_readiness (id, asin, amazon_completeness_pct, amazon_checked, amazon_spec_values,
  brand_site_url, brand_site_found, brand_site_completeness_pct, checked_at, batch_run_id, collector_version) values
  ('sc-1', 'BTESTL0006', 46.2, true, '{"lumens":"1000"}', 'https://ledlenserusa.com/h7r', true, 75, '2027-04-01 10:00+00', 'sc-run1', 'test'),
  ('sc-2', 'BNOTINCORE', 10, true, null, null, false, null, '2027-04-01 10:00+00', 'sc-run1', 'test');
insert into ledlenser.spec_findability_attempt (attempt_key, asin, findability_state, matched_identifiers,
  conflicting_identifiers, match_confidence, collector_version, attempt_at, jsonld_status, resolved_url, schema_fields_present)
values ('sc-a1', 'BTESTL0006', 'exact_official_product', '["sku"]', '[]', 'high', 'test', '2027-04-01 10:00+00', 'checked',
        'https://ledlenserusa.com/h7r', '["name","sku"]');

do $$
declare r record; l uuid := (select id from core.listing where external_id = 'BTESTL0006');
  rd jsonb := (select jsonb_agg(to_jsonb(s)) from ledlenser.spec_readiness s where batch_run_id = 'sc-run1');
  at jsonb := (select jsonb_agg(to_jsonb(a)) from ledlenser.spec_findability_attempt a where attempt_key = 'sc-a1');
begin
  select * into r from core.record_spec_checks('ledlenser', 'sc-run1', rd, at);
  if (r.amazon_rows, r.brand_site_rows, r.web_page_rows, r.already, r.unlisted) <> (1, 1, 1, 0, 1) then
    raise exception 'run 1: %', r;
  end if;
  select * into r from core.record_spec_checks('ledlenser', 'sc-run1', rd, at);
  if (r.amazon_rows, r.web_page_rows, r.already) <> (0, 0, 2) then raise exception 'retry: %', r; end if;
  if (select completeness from core.spec_observation where listing_id = l and surface = 'amazon') <> 0.462
     or (select page_url from core.spec_observation where listing_id = l and surface = 'brand_site') <> 'https://ledlenserusa.com/h7r'
     or (select fields->>'lumens' from core.spec_observation where listing_id = l and surface = 'amazon') <> '1000' then
    raise exception 'readiness mapping';
  end if;
  if (select page_found::text || array_to_string(fields_found, ',') from core.spec_observation
      where listing_id = l and surface = 'web_page') <> 'truename,sku' then
    raise exception 'attempt mapping';
  end if;
  if (select count(*) from core.reading_run where legacy_run_key in
      ('ledlenser.spec_readiness:sc-run1', 'ledlenser.spec_findability_attempt:sc-run1')) <> 2 then
    raise exception 'expected one reading_run per source';
  end if;
  if exists (select 1 from core.spec_observation_default) then raise exception 'rows landed in a default partition'; end if;
  -- The catch-up copy adds nothing on top.
  select * into r from migration.bf_cu_spec('ledlenser', current_date);
  if r.core_count <> 0 then raise exception 'spec catch-up copied again: %', r; end if;
  select * into r from migration.bf_cu_findability('ledlenser', current_date);
  if r.core_count <> 0 then raise exception 'findability catch-up copied again: %', r; end if;
end $$;

set local role authenticated;
do $$
begin
  perform core.record_spec_checks('ledlenser', 'x', '[]', '[]');
  raise exception 'authenticated could call record_spec_checks';
exception when insufficient_privilege then null;
end $$;
reset role;

rollback;
