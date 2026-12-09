-- Core multi-tenant migration, Phase 4: spec readiness and findability checks written to core by the collector
-- (docs/core-migration.md, Phase 4).
--
-- Applied to prod 8 Dec 2026 by Claude (Watson session); additive.
--
-- ADDITIVE ONLY. Adds core.record_spec_checks(client, run key, readiness rows, attempt rows). The spec collector
-- calls it after it writes its legacy rows, with the same rows: readiness rows keyed like spec_readiness
-- (amazon_*, fender_* or brand_site_* columns) and attempt rows keyed like spec_findability_attempt. Each call:
--   - keeps one reading_run per collector run for readiness (source 'spec_readiness', legacy_run_key
--     '<readiness table>:<run key>', the key the Phase 3 copy used for a batch) and one for findability
--     (source 'spec_findability', '<attempt table>:<run key>');
--   - writes, with the mapping the Phase 3 copy used (migration.bf_cu_spec, migration.bf_cu_findability), an
--     Amazon spec_observation per readiness row, a brand-site observation when the row has a brand page or found
--     one, and a web_page observation per findability attempt;
--   - skips a row already in core (same listing, surface and time), so a retry adds nothing;
--   - returns the rows written per surface, the rows already there, and the rows whose ASIN is not in core.
--
-- Undo: drop function core.record_spec_checks(text, text, jsonb, jsonb); and re-save the collector's previous
-- version.

create or replace function core.record_spec_checks(p_client text, p_run_key text, p_readiness jsonb, p_attempts jsonb,
  out amazon_rows integer, out brand_site_rows integer, out web_page_rows integer, out already integer,
  out unlisted integer)
language plpgsql set search_path = '' as $$
declare
  v_tenant uuid;
  v_src text := case p_client when 'fender' then 'command.fmic_spec_readiness' else p_client || '.spec_readiness' end;
  v_att text := case p_client when 'fender' then 'command.fmic_spec_findability_attempt'
                              else p_client || '.spec_findability_attempt' end;
  v_bp text := case p_client when 'fender' then 'fender_' else 'brand_site_' end;
  v_run uuid; v_frun uuid; v_n integer;
begin
  select id into strict v_tenant from core.tenant where client_key = p_client;
  if p_run_key is null or p_run_key = '' then raise exception 'run key required'; end if;
  perform pg_advisory_xact_lock(hashtext('core.record_spec_checks:' || p_client || ':' || p_run_key));
  amazon_rows := 0; brand_site_rows := 0; web_page_rows := 0; already := 0; unlisted := 0;

  -- ----- Readiness rows: Amazon and brand-site observations -----
  drop table if exists pg_temp._rsc;
  create temp table _rsc on commit drop as
  select j, l.id as listing_id, coalesce((j->>'checked_at')::timestamptz, (j->>'created_at')::timestamptz) as t
  from jsonb_array_elements(coalesce(p_readiness, '[]'::jsonb)) j
  left join core.listing l on l.tenant_id = v_tenant and l.retailer = 'amazon' and l.external_id = j->>'asin';
  if exists (select 1 from _rsc where t is null) then raise exception 'every readiness row needs checked_at'; end if;
  unlisted := (select count(*) from _rsc where listing_id is null);
  delete from _rsc where listing_id is null;
  v_n := (select count(*) from _rsc);
  delete from _rsc s where exists (select 1 from core.spec_observation o
    where o.listing_id = s.listing_id and o.surface = 'amazon' and o.observed_at = s.t);
  already := v_n - (select count(*) from _rsc)::integer;

  if exists (select 1 from _rsc) then
    select id into v_run from core.reading_run
    where tenant_id = v_tenant and source = 'spec_readiness' and legacy_run_key = v_src || ':' || p_run_key
    order by started_at limit 1;
    if v_run is null then
      insert into core.reading_run (tenant_id, source, workflow_name, trigger_type, started_at, status, legacy_run_key,
                                    rows_read, detail)
      values (v_tenant, 'spec_readiness', 'spec readiness', 'collector', (select min(t) from _rsc), 'running',
              v_src || ':' || p_run_key, 0,
              jsonb_build_object('phase', '4', 'legacy_table', v_src, 'collector_version', (select min(j->>'collector_version') from _rsc)))
      returning id into v_run;
    end if;

    insert into core.spec_observation (tenant_id, listing_id, reading_run_id, observed_at, surface, page_url,
      page_found, fields_found, fields, completeness, detail)
    select v_tenant, s.listing_id, v_run, s.t, v.surface,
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
    from _rsc s
    cross join lateral (values ('amazon', 'amazon_'), ('brand_site', v_bp)) v(surface, prefix)
    where v.surface = 'amazon' or s.j->>(v_bp || 'url') is not null or (s.j->>(v_bp || 'found'))::boolean;

    amazon_rows := (select count(*) from _rsc);
    brand_site_rows := (select count(*) from _rsc s where s.j->>(v_bp || 'url') is not null or (s.j->>(v_bp || 'found'))::boolean);
    update core.reading_run set rows_read = coalesce(rows_read, 0) + amazon_rows, finished_at = now(), status = 'completed'
    where id = v_run;
  end if;
  drop table _rsc;

  -- ----- Findability attempts: web_page observations -----
  drop table if exists pg_temp._rfa;
  create temp table _rfa on commit drop as
  select j, l.id as listing_id, (j->>'attempt_at')::timestamptz as t
  from jsonb_array_elements(coalesce(p_attempts, '[]'::jsonb)) j
  left join core.listing l on l.tenant_id = v_tenant and l.retailer = 'amazon' and l.external_id = j->>'asin';
  if exists (select 1 from _rfa where t is null) then raise exception 'every attempt row needs attempt_at'; end if;
  unlisted := unlisted + (select count(*) from _rfa where listing_id is null)::integer;
  delete from _rfa where listing_id is null;
  v_n := (select count(*) from _rfa);
  delete from _rfa f where exists (select 1 from core.spec_observation o
    where o.listing_id = f.listing_id and o.surface = 'web_page' and o.observed_at = f.t);
  already := already + v_n - (select count(*) from _rfa)::integer;

  if exists (select 1 from _rfa) then
    select id into v_frun from core.reading_run
    where tenant_id = v_tenant and source = 'spec_findability' and legacy_run_key = v_att || ':' || p_run_key
    order by started_at limit 1;
    if v_frun is null then
      insert into core.reading_run (tenant_id, source, workflow_name, trigger_type, started_at, status, legacy_run_key,
                                    rows_read, detail)
      values (v_tenant, 'spec_findability', 'spec findability', 'collector', (select min(t) from _rfa), 'running',
              v_att || ':' || p_run_key, 0, jsonb_build_object('phase', '4', 'legacy_table', v_att))
      returning id into v_frun;
    end if;

    insert into core.spec_observation (tenant_id, listing_id, reading_run_id, observed_at, surface, page_url,
      page_found, fields_found, fields, completeness, detail)
    select v_tenant, f.listing_id, v_frun, f.t, 'web_page', coalesce(f.j->>'resolved_url', f.j->>'canonical_url'),
           f.j->>'findability_state' in ('exact_official_product', 'official_family_page'),
           case jsonb_typeof(f.j->'schema_fields_present')
             when 'array' then array(select jsonb_array_elements_text(f.j->'schema_fields_present'))
             when 'object' then array(select jsonb_object_keys(f.j->'schema_fields_present')) end,
           coalesce(case when jsonb_typeof(f.j->'structured_identifiers') = 'object' then f.j->'structured_identifiers' end, '{}'::jsonb),
           null,
           jsonb_strip_nulls(f.j - array['asin', 'attempt_at', 'resolved_url']) || jsonb_build_object('legacy_table', v_att)
    from _rfa f;
    get diagnostics web_page_rows = row_count;
    update core.reading_run set rows_read = coalesce(rows_read, 0) + web_page_rows, finished_at = now(), status = 'completed'
    where id = v_frun;
  end if;
  drop table _rfa;
end $$;

revoke all on function core.record_spec_checks(text, text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function core.record_spec_checks(text, text, jsonb, jsonb) to service_role;
comment on function core.record_spec_checks(text, text, jsonb, jsonb) is
  'Phase 4: spec collectors write their readiness rows and findability attempts to core (same rows as the legacy inserts). Skips rows already in core.';
