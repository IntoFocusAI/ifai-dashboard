-- Core data fixes (Phase 4b/5), spec readiness and findability: brand page not found, findability skips.
-- (docs/core-migration.md, "Gaps found": "Brand page not found" and "Findability skips ... no core home").
--
-- ADDITIVE ONLY. Changes:
--   1. core.record_spec_checks (same signature, create or replace): a readiness row now gets a brand-site
--      observation whenever any of its brand-site columns (fender_* / brand_site_*) has a value, not only when it
--      has a brand page URL or found one. A brand page that was not found is kept as page_found = false with its
--      fields_found / fields_expected / missing_fields ('not_found: ...') in detail, as the legacy rows hold them.
--      Everything else is unchanged.
--   2. migration.bf_spec_brand_site_gap(client): adds the missing brand-site observation for every legacy
--      readiness row already in core (matched to its Amazon observation by legacy id, same listing and time, same
--      reading_run), with the mapping above. Re-runnable: adds only what is missing. Run once below for both
--      clients (all history). Run it again after any Phase 3 catch-up copy (migration.bf_cu_spec still uses the
--      old brand-site rule).
--   3. core.findability_skip: one row each time a findability collector skips a listing (legacy
--      command.fmic_spec_findability_skip / ledlenser.spec_findability_skip), tenant-scoped, read through RLS,
--      service_role inserts only.
--      core.record_findability_skips(client, run key, skip rows): takes rows shaped like the legacy skip table
--      (asin, skipped_at, reason, detail, collector_version, id), one reading_run per collector run (source
--      'spec_findability_skip', legacy_run_key '<legacy skip table>:<run key>'), skips a row already in core
--      (same tenant, ASIN, time and reason). Rows whose ASIN is not a core listing are kept with listing_id null.
--      migration.bf_findability_skips(client): copies the legacy skip table (0 rows in both on 9 Dec 2026).
--      No collector writes skips today (the D-09 collector changes in 20261130160000 were never made), so no
--      collector calls the writer yet: whichever collector starts writing legacy skips calls it after that write.
--   4. core_read.canvas_findability_unchecked_context (create or replace, same columns): latest_skip_* now come
--      from core.findability_skip (the newest skip newer than the listing's latest findability attempt), as the
--      legacy views do.
--
-- Applied to prod 9 Dec 2026 15:53 UTC by Claude for Brian Watson (version 20261209155329; shorter header in the
-- applied text). Backfill added 11,765 brand-site observations (Fender 7,679, Ledlenser 4,086); 0 legacy skips.
--
-- Undo:
--   re-apply core.record_spec_checks from 20261208194003;
--   re-apply core_read.canvas_findability_unchecked_context from 20261209153339;
--   delete from core.spec_observation where surface = 'brand_site' and detail->>'gap_fill' = 'brand_site_not_found';
--   drop function migration.bf_spec_brand_site_gap(text), migration.bf_findability_skips(text),
--     core.record_findability_skips(text, text, jsonb);
--   drop table core.findability_skip;

-- ===== 1. Brand-site observation for a brand page that was not found =====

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
  select j, l.id as listing_id, coalesce((j->>'checked_at')::timestamptz, (j->>'created_at')::timestamptz) as t,
         -- A brand-site observation when any brand-site column has a value (a page found or not found).
         exists (select 1 from jsonb_each(j) e where e.key like v_bp || '%' and jsonb_typeof(e.value) <> 'null') as has_brand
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
    where v.surface = 'amazon' or s.has_brand;

    amazon_rows := (select count(*) from _rsc);
    brand_site_rows := (select count(*) from _rsc s where s.has_brand);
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
  'Phase 4: spec collectors write their readiness rows and findability attempts to core (same rows as the legacy inserts). A brand-site observation is written whenever a brand-site column has a value (page found or not found). Skips rows already in core.';

-- ===== 2. Gap fill: brand-site observations missing for legacy rows already in core =====

create or replace function migration.bf_spec_brand_site_gap(p_client text,
  out legacy_rows bigint, out added bigint, out note text)
language plpgsql set search_path = '' as $$
declare
  v_tenant uuid;
  v_src text := case p_client when 'fender' then 'command.fmic_spec_readiness' else p_client || '.spec_readiness' end;
  v_bp text := case p_client when 'fender' then 'fender_' else 'brand_site_' end;
begin
  select id into strict v_tenant from core.tenant where client_key = p_client;
  if to_regclass(v_src) is null then raise exception 'no legacy readiness table %', v_src; end if;

  drop table if exists pg_temp._bsg;
  execute format($q$
    create temp table _bsg on commit drop as
    select to_jsonb(r) as j, a.listing_id, a.observed_at as t, a.reading_run_id
    from %s r
    join core.listing l on l.tenant_id = $1 and l.retailer = 'amazon' and l.external_id = r.asin
    join core.spec_observation a on a.listing_id = l.id and a.surface = 'amazon'
      and a.observed_at = coalesce(r.checked_at, r.created_at) and a.detail->>'legacy_id' = r.id::text
    where exists (select 1 from jsonb_each(to_jsonb(r)) e where e.key like $2 || '%%' and jsonb_typeof(e.value) <> 'null')
      and not exists (select 1 from core.spec_observation b where b.listing_id = l.id and b.surface = 'brand_site'
                        and b.observed_at = coalesce(r.checked_at, r.created_at))
  $q$, v_src) using v_tenant, v_bp;
  select count(*) into legacy_rows from _bsg;

  insert into core.spec_observation (tenant_id, listing_id, reading_run_id, observed_at, surface, page_url,
    page_found, fields_found, fields, completeness, detail)
  select distinct on (s.listing_id, s.t)
         v_tenant, s.listing_id, s.reading_run_id, s.t, 'brand_site',
         s.j->>(v_bp || 'url'),
         (s.j->>(v_bp || 'found'))::boolean,
         case when jsonb_typeof(s.j->(v_bp || 'spec_values')) = 'object'
              then array(select jsonb_object_keys(s.j->(v_bp || 'spec_values'))) end,
         case when jsonb_typeof(s.j->(v_bp || 'spec_values')) = 'object' then s.j->(v_bp || 'spec_values') else '{}'::jsonb end,
         round((s.j->>(v_bp || 'completeness_pct'))::numeric / 100, 4),
         jsonb_strip_nulls(
           (select coalesce(jsonb_object_agg(substr(e.key, length(v_bp) + 1), e.value), '{}'::jsonb)
            from jsonb_each(s.j) e
            where e.key like v_bp || '%'
              and e.key not in (v_bp || 'spec_values', v_bp || 'completeness_pct', v_bp || 'url', v_bp || 'found'))
           || jsonb_build_object('legacy_id', s.j->>'id', 'title', s.j->>'title', 'category', s.j->>'category',
                'batch_run_id', s.j->>'batch_run_id', 'collector_version', s.j->>'collector_version',
                'created_at', s.j->>'created_at', 'legacy_table', v_src, 'gap_fill', 'brand_site_not_found'))
  from _bsg s
  order by s.listing_id, s.t, s.j->>'id';
  get diagnostics added = row_count;
  note := format('%s: legacy rows with brand-site values and no core brand-site observation %s, added %s',
                 p_client, legacy_rows, added);
  drop table _bsg;
end $$;

revoke all on function migration.bf_spec_brand_site_gap(text) from public, anon, authenticated, service_role;

-- ===== 3. Findability skips =====

create table core.findability_skip (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references core.tenant(id),
  listing_id uuid references core.listing(id),
  external_id text not null,
  reading_run_id uuid references core.reading_run(id),
  skipped_at timestamptz not null,
  reason text not null,
  detail text,
  collector_version text,
  legacy_id bigint,
  created_at timestamptz not null default now(),
  unique (tenant_id, external_id, skipped_at, reason)
);
create index findability_skip_listing on core.findability_skip (listing_id, skipped_at desc);
create index findability_skip_run on core.findability_skip (reading_run_id);
comment on table core.findability_skip is
  'One row each time a findability collector skips a listing without saving an attempt (legacy spec_findability_skip). reason is a code: batch_aborted, time_budget, no_identifier, out_of_scope, site_blocked. listing_id is null when the ASIN is not a core listing. Append-only.';

alter table core.findability_skip enable row level security;
create policy findability_skip_read on core.findability_skip for select to authenticated
  using (tenant_id in (select t.id from core.tenant t where command.can_read_organization(t.org_id)));
revoke all on core.findability_skip from public, anon, authenticated, service_role;
grant select on core.findability_skip to authenticated;
grant select, insert on core.findability_skip to service_role;

create or replace function core.record_findability_skips(p_client text, p_run_key text, p_skips jsonb,
  out written integer, out already integer, out unlisted integer)
language plpgsql set search_path = '' as $$
declare
  v_tenant uuid;
  v_src text := case p_client when 'fender' then 'command.fmic_spec_findability_skip' else p_client || '.spec_findability_skip' end;
  v_run uuid; v_n integer;
begin
  select id into strict v_tenant from core.tenant where client_key = p_client;
  if p_run_key is null or p_run_key = '' then raise exception 'run key required'; end if;
  perform pg_advisory_xact_lock(hashtext('core.record_findability_skips:' || p_client || ':' || p_run_key));
  written := 0; already := 0; unlisted := 0;

  drop table if exists pg_temp._rfs;
  create temp table _rfs on commit drop as
  select distinct on (j->>'asin', coalesce((j->>'skipped_at')::timestamptz, now()), j->>'reason')
         j, j->>'asin' as asin, coalesce((j->>'skipped_at')::timestamptz, now()) as t, j->>'reason' as reason,
         l.id as listing_id
  from jsonb_array_elements(coalesce(p_skips, '[]'::jsonb)) j
  left join core.listing l on l.tenant_id = v_tenant and l.retailer = 'amazon' and l.external_id = j->>'asin';
  if exists (select 1 from _rfs where asin is null or reason is null) then
    raise exception 'every skip row needs asin and reason';
  end if;
  unlisted := (select count(*) from _rfs where listing_id is null);
  v_n := (select count(*) from _rfs);
  delete from _rfs s where exists (select 1 from core.findability_skip k
    where k.tenant_id = v_tenant and k.external_id = s.asin and k.skipped_at = s.t and k.reason = s.reason);
  already := v_n - (select count(*) from _rfs)::integer;

  if exists (select 1 from _rfs) then
    select id into v_run from core.reading_run
    where tenant_id = v_tenant and source = 'spec_findability_skip' and legacy_run_key = v_src || ':' || p_run_key
    order by started_at limit 1;
    if v_run is null then
      insert into core.reading_run (tenant_id, source, workflow_name, trigger_type, started_at, finished_at, status,
                                    legacy_run_key, rows_read, detail)
      values (v_tenant, 'spec_findability_skip', 'findability skips', 'collector', (select min(t) from _rfs), now(),
              'completed', v_src || ':' || p_run_key, 0, jsonb_build_object('legacy_table', v_src))
      returning id into v_run;
    end if;
    insert into core.findability_skip (tenant_id, listing_id, external_id, reading_run_id, skipped_at, reason, detail,
                                       collector_version, legacy_id)
    select v_tenant, s.listing_id, s.asin, v_run, s.t, s.reason, s.j->>'detail', s.j->>'collector_version',
           (s.j->>'id')::bigint
    from _rfs s
    on conflict do nothing;
    get diagnostics written = row_count;
    update core.reading_run set rows_read = coalesce(rows_read, 0) + written, finished_at = now() where id = v_run;
  end if;
  drop table _rfs;
end $$;

revoke all on function core.record_findability_skips(text, text, jsonb) from public, anon, authenticated;
grant execute on function core.record_findability_skips(text, text, jsonb) to service_role;
comment on function core.record_findability_skips(text, text, jsonb) is
  'Findability collectors write the listings they skipped (rows shaped like the legacy spec_findability_skip insert) to core.findability_skip. Skips rows already in core.';

-- Copies the client's legacy skip table (absent table: nothing to copy).
create or replace function migration.bf_findability_skips(p_client text,
  out legacy_count bigint, out written integer, out already integer)
language plpgsql set search_path = '' as $$
declare
  v_src text := case p_client when 'fender' then 'command.fmic_spec_findability_skip' else p_client || '.spec_findability_skip' end;
  v_rows jsonb; r record;
begin
  legacy_count := 0; written := 0; already := 0;
  if to_regclass(v_src) is null then return; end if;
  execute format('select count(*), coalesce(jsonb_agg(to_jsonb(k)), ''[]''::jsonb) from %s k', v_src)
    into legacy_count, v_rows;
  if legacy_count = 0 then return; end if;
  select * into r from core.record_findability_skips(p_client, 'backfill', v_rows);
  written := r.written; already := r.already;
end $$;

revoke all on function migration.bf_findability_skips(text) from public, anon, authenticated, service_role;

-- ===== 4. Unchecked-listing context with the latest skip =====

create or replace view core_read.canvas_findability_unchecked_context with (security_invoker = true) as
select s.client_key,
       s.external_id::varchar as asin,
       s.first_seen_at as catalog_added_at,
       k.reason as latest_skip_reason,
       k.detail as latest_skip_detail,
       k.skipped_at as latest_skip_at
from core_read._spec_listing s
left join core_read._findability_current f on f.listing_id = s.listing_id
left join lateral (
  select k.reason, k.detail, k.skipped_at
  from core.findability_skip k
  where k.tenant_id = s.tenant_id and k.external_id = s.external_id
    and k.skipped_at > coalesce(f.attempt_at, '-infinity'::timestamptz)
  order by k.skipped_at desc
  limit 1) k on true
where s.has_featured_seller and s.in_scope;

-- ===== Backfills (both clients) =====

do $$
declare r record; c text;
begin
  foreach c in array array['fender', 'ledlenser'] loop
    if exists (select 1 from core.tenant where client_key = c) then
      select * into r from migration.bf_spec_brand_site_gap(c);
      raise notice '%', r.note;
      select * into r from migration.bf_findability_skips(c);
      raise notice '% skips: legacy %, written %, already %', c, r.legacy_count, r.written, r.already;
    end if;
  end loop;
end $$;
