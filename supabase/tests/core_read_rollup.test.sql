-- Core migration Phase 5, rollup group (20261209155018): with made-up core and legacy rows for both tenants,
-- core_read.canvas_metrics counts the catalog, Buy Box, spec and AI figures per tenant (AI headline counts by the
-- tenant's ai_win_rule; Musician's Friend columns null for a tenant without that source); canvas_divisions keeps
-- the latest division-metrics run; canvas_freshness carries job state, the KPI recompute time and the current AI
-- run; canvas_issue_set_asides and canvas_site_types map the set-aside key ("fmic") to the tenant. Each client's
-- members see only their own rows, staff both, anon is refused, and every view runs as the caller.
-- Rolled back at the end.
\set ON_ERROR_STOP 1
begin;

grant select on command.ai_engine_error_marks to authenticated;

create temporary table actor (who text primary key, role text, uid uuid);
insert into actor values
  ('anon', 'anon', null),
  ('a_member', 'authenticated', '00000000-0000-0000-0000-0000000000a2'),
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
  exception when insufficient_privilege then v := null;
  end;
  reset role;
  reset session authorization;
  return v;
end $$;

-- Tenant settings as production holds them (20261209154150 and the Phase 2 client_config).
update core.tenant set client_config = client_config || '{"ai_win_rule": {"method": "winner_brand_family"},
  "set_aside_key": "fmic", "data_sources": {"musiciansfriend": true}}'::jsonb where client_key = 'fender';
update core.tenant set client_config = client_config || '{"ai_win_rule": {"method": "outcome"},
  "set_aside_key": "ledlenser", "data_sources": {"musiciansfriend": false}}'::jsonb where client_key = 'ledlenser';

create temporary table fx as
select t.id as tenant_id, t.client_key, k from core.tenant t
join (values ('fender', 1), ('ledlenser', 2)) v(ck, k) on v.ck = t.client_key;

-- Catalog: 3 Amazon listings per tenant, one a bundle, one with a Featured Offer reading (counted on top of
-- any listing the earlier fixtures left).
create temporary table base as
select client_key, catalog_skus, catalog_bundles, seller_harvested from core_read.canvas_metrics;
insert into core.listing (tenant_id, retailer, external_id, title, is_bundle)
select fx.tenant_id, 'amazon', 'TRU' || fx.k || g, 'Listing ' || g, g = 3 from fx, generate_series(1, 3) g;
insert into core.offer_observation (tenant_id, listing_id, observed_at, offer_status)
select l.tenant_id, l.id, '2027-01-05 10:00+00', 'Amazon 1P'
from core.listing l join fx on fx.tenant_id = l.tenant_id where l.external_id = 'TRU' || fx.k || '1';

-- AI: one run per tenant with three answers: a family-brand win recorded as competitor_win, a rival win, an
-- 'Unclear' answer recorded as unresolved. The two rules count them differently.
insert into core.competitor_brand (tenant_id, name, is_client_brand)
select tenant_id, 'RollClient' || k, true from fx union all select tenant_id, 'RollRival' || k, false from fx;
insert into core.reading_run (tenant_id, source, legacy_run_key, started_at, status, detail)
select tenant_id, 'ai_audit', 'legacy.audit_runs:0000000' || k || '-0099-0000-0000-000000000000', '2027-01-05',
       'completed', '{"run_kind": "ai_simulation"}' from fx;
insert into core.llm_run (tenant_id, reading_run_id, engine, started_at)
select rr.tenant_id, rr.id, 'chatgpt', rr.started_at from core.reading_run rr join fx on fx.tenant_id = rr.tenant_id
where rr.legacy_run_key like '%-0099-%';
insert into core.llm_answer (tenant_id, llm_run_id, repeat_no, answered_at, outcome, winner_brand_id, wrong_spec_flag, detail)
select lr.tenant_id, lr.id, 1, '2027-01-05 10:00+00', v.outcome,
       (select b.id from core.competitor_brand b where b.tenant_id = lr.tenant_id and b.name = v.brand || fx.k),
       v.wrong, jsonb_build_object('winner', v.winner, 'category', v.cat, 'call_status', 'answered')
from core.llm_run lr join core.reading_run rr on rr.id = lr.reading_run_id and rr.legacy_run_key like '%-0099-%'
join fx on fx.tenant_id = lr.tenant_id
cross join (values ('competitor_win', 'RollClient', 'Client', true, 'hallucinations'),
                   ('competitor_win', 'RollRival', 'Rival', false, 'c'),
                   ('unresolved', null, 'Unclear', false, 'c')) v(outcome, brand, winner, wrong, cat);

-- Legacy-only data (gaps): division metrics (an older run and the latest), KPI summary, job state.
-- Foreign keys to the legacy audit runs are not checked for these made-up rows.
set session_replication_role = replica;
insert into command.fmic_division_metrics (id, audit_run_id, division, monitored_skus, buybox_pct, splinter_bundles,
                                           schema_sync_pct, created_at, updated_at)
values (gen_random_uuid(), '00000000-0000-0000-0000-00000000d001', 'Old', 1, 1, 0, 1, '2027-01-01', now()),
       (gen_random_uuid(), '00000000-0000-0000-0000-00000000d002', 'Guitars', 5, 50, 1, 60, '2027-01-02', now()),
       (gen_random_uuid(), '00000000-0000-0000-0000-00000000d002', 'Basses', 2, 40, 0, 30, '2027-01-02', now());
insert into ledlenser.division_metrics (id, audit_run_id, division, monitored_skus, buybox_pct, splinter_bundles,
                                        schema_sync_pct, created_at, updated_at)
values (gen_random_uuid(), '00000000-0000-0000-0000-00000000d003', 'Headlamps', 3, 70, 0, 80, '2027-01-02', now());
insert into command.fmic_brand_kpi_summary (id, audit_run_id, metric_id, metric_name, metric_value, created_at, updated_at)
values (gen_random_uuid(), '00000000-0000-0000-0000-00000000e001', 'm1', 'M1', '42', '2027-01-03', now());
insert into command.fmic_job_state (job_key, cursor_offset, last_run_at, extra, updated_at)
values ('roll_test_job', 7, '2027-01-04', '{}', '2027-01-04');
insert into ledlenser.job_state (job_key, cursor_offset, last_run_at, extra, updated_at)
values ('roll_test_job', 3, '2027-01-04', '{}', '2027-01-04');
set session_replication_role = origin;

-- Set-asides and site types under the set-aside keys.
insert into public.set_aside_clients (client_key, label, created_at)
select v.k, v.k, now() from (values ('fmic'), ('ledlenser')) v(k)
where not exists (select 1 from public.set_aside_clients c where c.client_key = v.k);
insert into public.site_type_settings (id, review_below, updated_at)
select true, 0.7, now() where not exists (select 1 from public.site_type_settings);
insert into public.set_aside_checks (check_key, label, entity_type, surface, sort_order, created_at)
values ('roll_check', 'Roll check', 'asin', 'test', 1, now());
insert into public.issue_set_asides (id, client_key, check_key, entity_type, entity_key, status, set_by_name, set_at,
                                     created_at, updated_at, outcome)
values (gen_random_uuid(), 'fmic', 'roll_check', 'asin', 'TRU11', 'set_aside', 'Tester', now(), now(), now(), 'set_aside');
insert into public.site_type_classifications (domain, client_key, site_type, confidence, classified_at, origin)
values ('roll-fmic.example', 'fmic', 'retailer', 0.9, now(), 'ai'),
       ('roll-led.example', 'ledlenser', 'review', 0.5, now(), 'ai');

-- Mapping (as the owner, who sees both tenants).
do $$
declare f record; l record;
begin
  select * into f from core_read.canvas_metrics where client_key = 'fender';
  select * into l from core_read.canvas_metrics where client_key = 'ledlenser';

  if (select (f.catalog_skus - b.catalog_skus, f.catalog_bundles - b.catalog_bundles,
              f.seller_harvested - b.seller_harvested) from pg_temp.base b where b.client_key = 'fender')
     is distinct from (3::bigint, 1::bigint, 1::bigint)
     or (f.division_count, f.kpi->>'m1') is distinct from (2::bigint, '42') then
    raise exception 'fender catalog / division / kpi wrong: %', row_to_json(f);
  end if;
  -- Fender: winner_brand_family. Resolved = a winner other than Error/Unclear; win = a family brand.
  if (f.sim_total, f.sim_runs, f.sim_resolved, f.sim_wins, f.sim_unclear, f.sim_hallucinations, f.sim_hallucination_risk)
     is distinct from (3::bigint, 1::bigint, 2::bigint, 1::bigint, 1::bigint, 1::bigint, 1::bigint) then
    raise exception 'fender AI counts wrong: %', row_to_json(f);
  end if;
  -- Ledlenser: outcome. Resolved = client_win or competitor_win; no client_win recorded, so no wins.
  if (l.sim_total, l.sim_resolved, l.sim_wins, l.sim_unclear, l.division_count, l.kpi)
     is distinct from (3::bigint, 2::bigint, 0::bigint, 1::bigint, 1::bigint, null::jsonb) then
    raise exception 'ledlenser counts wrong: %', row_to_json(l);
  end if;
  if f.mf_checked is null or l.mf_checked is not null then
    raise exception 'mf_* must be counted for fender and null for ledlenser: % / %', f.mf_checked, l.mf_checked;
  end if;

  if (select string_agg(division, ',' order by division) from core_read.canvas_divisions where client_key = 'fender')
     is distinct from 'Basses,Guitars' then
    raise exception 'divisions should be the latest run only';
  end if;

  if (select cursor_offset from core_read.canvas_freshness where client_key = 'fender' and job_key = 'roll_test_job') <> 7
     or (select last_run_at from core_read.canvas_freshness where client_key = 'fender' and job_key = 'kpi_recompute')
        is distinct from '2027-01-03'::timestamptz
     or (select count(*) from core_read.canvas_freshness where job_key = 'kpi_recompute'
           and client_key in ('fender', 'ledlenser')) <> 2 then
    raise exception 'freshness rows wrong: %', (select json_agg(x) from core_read.canvas_freshness x where job_key in
                                                 ('roll_test_job', 'kpi_recompute'));
  end if;

  if (select client_key || ':' || entity_key || ':' || check_label from core_read.canvas_issue_set_asides where check_key = 'roll_check')
     is distinct from 'fender:TRU11:Roll check' then
    raise exception 'set-aside should map fmic to fender';
  end if;
  if (select string_agg(client_key || ':' || domain || ':' || needs_review, ',' order by client_key)
      from core_read.canvas_site_types where domain like 'roll-%')
     is distinct from 'fender:roll-fmic.example:false,ledlenser:roll-led.example:true' then
    raise exception 'site types wrong: %', (select json_agg(s) from core_read.canvas_site_types s);
  end if;
end $$;

-- Who sees what.
do $$
declare r record; v text;
begin
  for r in select * from (values
      ('anon', null), ('a_member', 'fender'), ('b_admin', 'ledlenser'), ('staff', 'fender,ledlenser'), ('no_account', '')) x(who, want) loop
    foreach v in array array['canvas_metrics', 'canvas_freshness', 'canvas_divisions', 'canvas_site_types'] loop
      if pg_temp.query_as(r.who, format('select coalesce(string_agg(distinct client_key, '','' order by client_key), '''')
                                          from core_read.%I', v))
         is distinct from r.want then
        raise exception '% on %: expected %', r.who, v, r.want;
      end if;
    end loop;
    if pg_temp.query_as(r.who, 'select coalesce(string_agg(distinct client_key, '',''), '''') from core_read.canvas_issue_set_asides where check_key = ''roll_check''')
       is distinct from (case r.who when 'anon' then null when 'a_member' then 'fender' when 'staff' then 'fender' else '' end) then
      raise exception '% on canvas_issue_set_asides', r.who;
    end if;
  end loop;
end $$;

-- Every view of this migration runs as the caller, and anon has no grant.
do $$
declare bad text;
begin
  select string_agg(c.relname, ', ') into bad
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'core_read' and c.relname in ('_legacy_kpi', 'canvas_metrics', 'canvas_freshness', 'canvas_divisions',
                                                  'canvas_issue_set_asides', 'canvas_site_types')
    and (not coalesce(c.reloptions && array['security_invoker=true', 'security_invoker=on'], false)
         or has_table_privilege('anon', c.oid, 'select') or not has_table_privilege('authenticated', c.oid, 'select'));
  if bad is not null then raise exception 'views not invoker, open to anon or closed to authenticated: %', bad; end if;
end $$;

rollback;
