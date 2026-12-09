-- Core data fixes, 9 Dec 2026 (core_spec_gaps, core_ai_gaps):
--   * core.record_spec_checks writes a brand-site observation for a brand page that was not found (page_found false,
--     fields_found / fields_expected / missing_fields in detail) and migration.bf_spec_brand_site_gap fills the
--     ones missing for legacy rows already in core, once;
--   * core.record_findability_skips writes skips once, keeps unlisted ASINs, and
--     core_read.canvas_findability_unchecked_context shows the newest skip newer than the latest attempt;
--   * core.sync_ai_probe_facts copies and refreshes the legacy facts, and the probe views fill verified_claim /
--     verified_source_url / verified_at from them;
--   * migration.bf_ai_run1_archive copies the run-1 archive rows not in the live table once, under reading_run
--     source ai_audit_archive: they appear in core_read._ai_archive_call (same columns as _ai_call) and in no
--     existing AI view;
--   * only service_role may call the writers; authenticated sees only its own tenant's skips and facts.
-- Rolled back at the end.
\set ON_ERROR_STOP 1
begin;

-- ===== 1. Brand page not found =====
insert into core.listing (tenant_id, retailer, external_id)
select id, 'amazon', v.a from core.tenant, (values ('BGAPNF0001'), ('BGAPNF0002')) v(a) where client_key = 'fender';
insert into core.offer_observation (tenant_id, listing_id, observed_at, offer_status, seller_id)
select l.tenant_id, l.id, now() - interval '1 hour', '3P Confirmed',
       (select id from core.seller order by id limit 1)
from core.listing l where l.external_id like 'BGAPNF%';
insert into core.seller (marketplace, seller_key) values ('amazon', 'GAPSELLER') on conflict do nothing;
update core.offer_observation set seller_id = (select id from core.seller where seller_key = 'GAPSELLER')
where listing_id in (select id from core.listing where external_id like 'BGAPNF%');
-- Since core_offer_catalog_state the spec listing flags read the catalog state (Buy Box seller, current price).
insert into core.listing_catalog_state (listing_id, tenant_id, current_price_cents, buybox_seller_key)
select l.id, l.tenant_id, 9999, 'GAPSELLER' from core.listing l where l.external_id like 'BGAPNF%';

insert into command.fmic_spec_readiness (id, asin, amazon_completeness_pct, amazon_checked, fender_found,
  fender_fields_found, fender_fields_expected, fender_missing_fields, checked_at, created_at, batch_run_id, collector_version)
values ('gap-1', 'BGAPNF0001', 50, true, false, 0, 8, 'not_found: search_results_no_matching_model (x)',
        '2027-04-02 10:00+00', '2027-04-02 10:00+00', 'gap-run1', 'test'),
       ('gap-2', 'BGAPNF0002', 40, true, false, 0, 8, 'not_found_on_fender.com',
        '2027-04-02 10:00+00', '2027-04-02 10:00+00', 'gap-run0', 'test');

do $$
declare r record;
begin
  -- Row 2 was copied by the old function: an Amazon observation and no brand-site one.
  insert into core.spec_observation (tenant_id, listing_id, observed_at, surface, page_found, completeness, detail)
  select l.tenant_id, l.id, '2027-04-02 10:00+00', 'amazon', true, 0.4,
         '{"legacy_id": "gap-2", "legacy_table": "command.fmic_spec_readiness"}'
  from core.listing l where l.external_id = 'BGAPNF0002';

  select * into r from core.record_spec_checks('fender', 'gap-run1',
    (select jsonb_agg(to_jsonb(s)) from command.fmic_spec_readiness s where id = 'gap-1'), '[]');
  if (r.amazon_rows, r.brand_site_rows) <> (1, 1) then raise exception 'not-found row: %', r; end if;

  select * into r from migration.bf_spec_brand_site_gap('fender');
  if r.added <> 1 then raise exception 'gap fill: %', r; end if;
  select * into r from migration.bf_spec_brand_site_gap('fender');
  if r.added <> 0 then raise exception 'gap fill ran twice: %', r; end if;

  select * into strict r from core_read.canvas_spec_readiness where asin = 'BGAPNF0001';
  if (r.brand_site_found, r.brand_site_fields_found, r.brand_site_fields_expected, r.brand_site_url,
      left(r.brand_site_missing_fields, 10))
     is distinct from (false, 0, 8, null::text, 'not_found:') then
    raise exception 'not-found readiness: %', row_to_json(r);
  end if;
  select * into strict r from core_read.canvas_spec_readiness where asin = 'BGAPNF0002';
  if (r.brand_site_found, r.brand_site_fields_expected, r.brand_site_missing_fields)
     is distinct from (false, 8, 'not_found_on_fender.com') then
    raise exception 'gap-filled readiness: %', row_to_json(r);
  end if;
  -- Not-found pages do not count as missing brand-site fields (legacy: only where the page was found).
  if exists (select 1 from core_read.canvas_spec_missing_fields where field like 'not_found%') then
    raise exception 'not-found note counted as a missing field';
  end if;
end $$;

-- ===== 2. Findability skips =====
do $$
declare r record;
begin
  select * into r from core.record_findability_skips('fender', 'skip-run1', jsonb_build_array(
    jsonb_build_object('id', 1, 'asin', 'BGAPNF0001', 'skipped_at', '2027-04-03 10:00+00', 'reason', 'batch_aborted',
                       'detail', '4 of 6 blocked', 'collector_version', 'test'),
    jsonb_build_object('asin', 'BGAPNF0001', 'skipped_at', '2027-04-01 10:00+00', 'reason', 'time_budget',
                       'collector_version', 'test'),
    jsonb_build_object('asin', 'BNOTINCORE', 'skipped_at', '2027-04-03 10:00+00', 'reason', 'no_identifier',
                       'collector_version', 'test')));
  if (r.written, r.already, r.unlisted) <> (3, 0, 1) then raise exception 'skips: %', r; end if;
  select * into r from core.record_findability_skips('fender', 'skip-run1', jsonb_build_array(
    jsonb_build_object('asin', 'BGAPNF0001', 'skipped_at', '2027-04-03 10:00+00', 'reason', 'batch_aborted')));
  if (r.written, r.already) <> (0, 1) then raise exception 'skip retry: %', r; end if;
  if (select count(*) from core.reading_run where legacy_run_key = 'command.fmic_spec_findability_skip:skip-run1') <> 1 then
    raise exception 'expected one reading_run';
  end if;

  select * into strict r from core_read.canvas_findability_unchecked_context where asin = 'BGAPNF0001';
  if (r.latest_skip_reason, r.latest_skip_detail, r.latest_skip_at)
     is distinct from ('batch_aborted', '4 of 6 blocked', '2027-04-03 10:00+00'::timestamptz) then
    raise exception 'unchecked context: %', row_to_json(r);
  end if;
  -- An attempt after the skip hides it.
  insert into core.spec_observation (tenant_id, listing_id, observed_at, surface, page_found, detail)
  select l.tenant_id, l.id, '2027-04-04 10:00+00', 'web_page', false, '{"findability_state": "completed_not_found"}'
  from core.listing l where l.external_id = 'BGAPNF0001';
  if (select latest_skip_reason from core_read.canvas_findability_unchecked_context where asin = 'BGAPNF0001') is not null then
    raise exception 'skip older than the latest attempt still shown';
  end if;
end $$;

-- ===== 3. Probe facts =====
create temporary table fx as
select t.id as tenant_id, t.client_key, k,
       format('0000000%s-0001-0000-0000-0000000000ff', k)::uuid as r1
from core.tenant t join (values ('fender', 1), ('ledlenser', 2)) v(ck, k) on v.ck = t.client_key;

update core.tenant set client_config = client_config || '{"ai_win_rule": {"method": "winner_brand_family", "include_archive": true},
  "ai_history_extra_runs": ["00000001-0001-0000-0000-0000000000ff"]}'::jsonb where client_key = 'fender';
update core.tenant set client_config = client_config || '{"ai_win_rule": {"method": "outcome", "include_archive": false},
  "ai_history_extra_runs": ["00000002-0001-0000-0000-0000000000ff"]}'::jsonb where client_key = 'ledlenser';

delete from command.fmic_ai_probe_facts where prompt_key like 'gap%';
insert into command.fmic_ai_prompts (prompt_key, prompt_text, category, prompt_kind, active, created_at)
values ('gapp1', 'fact q', 'Cat', 'commercial', true, now()) on conflict do nothing;
insert into ledlenser.ai_prompts (prompt_key, prompt_text, category, prompt_kind, names_client_brand, active, created_at)
values ('gapp1', 'fact q', 'Cat', 'commercial', false, true, now()) on conflict do nothing;
insert into command.fmic_ai_probe_facts (prompt_key, claim, contradiction_pattern, source_url, verified_by, verified_at)
values ('gapp1', 'F claim', 'x', 'https://f.example/fact', 'test', '2026-11-04 13:00+00');
insert into ledlenser.ai_probe_facts (prompt_key, claim, contradiction_pattern, source_url, verified_by, verified_at)
values ('gapp1', 'L claim', 'x', 'https://l.example/fact', 'test', '2026-11-05 13:00+00');

-- A history run per tenant (listed as an extra run) with one probe answer on gapp1.
insert into core.reading_run (tenant_id, source, legacy_run_key, started_at, status, detail)
select tenant_id, 'ai_audit', 'legacy.audit_runs:' || r1, '2027-02-01', 'completed',
       '{"run_kind": "ai_simulation", "run_state": "completed"}' from fx;
insert into core.llm_run (tenant_id, reading_run_id, engine)
select rr.tenant_id, rr.id, 'chatgpt' from core.reading_run rr join fx on rr.legacy_run_key = 'legacy.audit_runs:' || fx.r1;
insert into core.llm_answer (tenant_id, llm_run_id, answered_at, detail)
select lr.tenant_id, lr.id, '2027-02-01 10:00+00',
       '{"sim_id": 901, "prompt_key": "gapp1", "prompt_kind": "probe", "engine": "chatgpt", "call_status": "answered"}'
from core.llm_run lr join core.reading_run rr on rr.id = lr.reading_run_id join fx on rr.legacy_run_key = 'legacy.audit_runs:' || fx.r1;

do $$
declare r record;
begin
  select * into r from core.sync_ai_probe_facts(null);
  if r.inserted < 2 then raise exception 'facts sync: %', r; end if;
  select * into r from core.sync_ai_probe_facts(null);
  if (r.inserted, r.updated) <> (0, 0) then raise exception 'facts sync twice: %', r; end if;
  update command.fmic_ai_probe_facts set claim = 'F claim 2' where prompt_key = 'gapp1';
  select * into r from core.sync_ai_probe_facts('fender');
  if (r.inserted, r.updated) <> (0, 1) then raise exception 'facts refresh: %', r; end if;

  if (select string_agg(client_key || ':' || verified_claim || ':' || verified_source_url || ':' || verified_at::date, ','
                        order by client_key)
      from core_read.canvas_ai_history_probes where prompt_key = 'gapp1' and client_key in ('fender', 'ledlenser'))
     is distinct from 'fender:F claim 2:https://f.example/fact:2026-11-04,ledlenser:L claim:https://l.example/fact:2026-11-05' then
    raise exception 'history probes verified columns: %',
      (select json_agg(p) from core_read.canvas_ai_history_probes p where prompt_key = 'gapp1');
  end if;
end $$;

-- ===== 4. Run-1 archive =====
-- Remember the existing AI views' output to show the archive leaves them unchanged.
create temporary table before_views as
select v, md5(string_agg(x, '|' order by x)) as h
from (select 'sims' v, row_to_json(s)::text x from core_read.canvas_ai_simulations s
      union all select 'history_calls', row_to_json(s)::text from core_read.canvas_ai_history_calls s
      union all select 'history_runs', row_to_json(s)::text from core_read.canvas_ai_history_runs s
      union all select 'run_history', row_to_json(s)::text from core_read.canvas_ai_run_history s
      union all select 'api_runs', row_to_json(s)::text from core_read.canvas_ai_api_runs s
      union all select 'coverage', row_to_json(s)::text from core_read.canvas_ai_probe_coverage s
      union all select 'ai_call', count(*)::text from core_read._ai_call s) q
group by v;

insert into command.fmic_audit_runs (id, started_at)
select '00000001-0001-0000-0000-0000000000aa', '2026-10-01' where not exists
  (select 1 from command.fmic_audit_runs where id = '00000001-0001-0000-0000-0000000000aa');
insert into command.fmic_ai_simulations_run1_archive (id, audit_run_id, sim_id, category, prompt, winner,
  hallucination_flag, root_cause, remediation_patch, created_at, engine, repeat_no)
values ('aaaaaaaa-0000-0000-0000-000000000001', '00000001-0001-0000-0000-0000000000aa', 1, 'electrics', 'best strat?',
        'Fender/Squier', false, 'rc', 'patch', '2026-10-01 16:30+00', null, 1),
       ('aaaaaaaa-0000-0000-0000-000000000002', '00000001-0001-0000-0000-0000000000aa', 2, 'electrics', 'best tele?',
        'Unclear', true, null, null, '2026-10-01 16:31+00', null, 1);
insert into core.competitor_brand (tenant_id, name, is_client_brand)
select id, 'Fender', true from core.tenant where client_key = 'fender'
and not exists (select 1 from core.competitor_brand b join core.tenant t on t.id = b.tenant_id
                where t.client_key = 'fender' and lower(b.name) = 'fender');

do $$
declare r record; n_before bigint;
begin
  n_before := (select count(*) from core_read._ai_archive_call);
  select * into r from migration.bf_ai_run1_archive();
  if r.core_count <> r.legacy_count or r.core_count < 2 then raise exception 'archive copy: %', r; end if;
  select * into r from migration.bf_ai_run1_archive();
  if r.core_count <> 0 then raise exception 'archive copied twice: %', r; end if;

  select * into strict r from core_read._ai_archive_call where id = 'aaaaaaaa-0000-0000-0000-000000000001';
  if (r.client_key, r.audit_run_id, r.sim_id, r.category, r.prompt_text, r.winner, r.brand_win_by_rule,
      r.resolved_by_rule, r.wrong_spec_flag, r.root_cause, r.remediation_text, r.source_table, r.engine)
     is distinct from ('fender', '00000001-0001-0000-0000-0000000000aa'::uuid, 1, 'electrics', 'best strat?',
                       'Fender/Squier', true, true, false, 'rc', 'patch', 'run1_archive', null::text) then
    raise exception 'archive row: %', row_to_json(r);
  end if;
  select * into strict r from core_read._ai_archive_call where id = 'aaaaaaaa-0000-0000-0000-000000000002';
  if (r.brand_win_by_rule, r.resolved_by_rule, r.wrong_spec_flag) is distinct from (false, false, true) then
    raise exception 'archive unclear row: %', row_to_json(r);
  end if;
  -- Same columns as _ai_call: the documented union works.
  perform count(*) from (select * from core_read._ai_call union all select * from core_read._ai_archive_call) u;
  if exists (select 1 from core_read._ai_call where source_table <> 'live') then raise exception '_ai_call source_table'; end if;

  -- canvas_metrics counts the archive for Fender (include_archive true), not for Ledlenser.
  if (select sim_total from core_read.canvas_metrics where client_key = 'fender')
     <> (select count(*) from core_read._ai_call where client_key = 'fender')
        + (select count(*) from core_read._ai_archive_call where client_key = 'fender') then
    raise exception 'Fender canvas_metrics does not count the archive';
  end if;
  if (select sim_total from core_read.canvas_metrics where client_key = 'ledlenser')
     <> (select count(*) from core_read._ai_call where client_key = 'ledlenser') then
    raise exception 'Ledlenser canvas_metrics changed';
  end if;
  if (select sim_wins from core_read.canvas_metrics where client_key = 'fender')
     <> (select count(*) filter (where brand_win_by_rule) from core_read._ai_call where client_key = 'fender')
        + (select count(*) filter (where brand_win_by_rule) from core_read._ai_archive_call where client_key = 'fender') then
    raise exception 'Fender canvas_metrics wins';
  end if;

  -- No existing AI view changed.
  if exists (
    select 1 from pg_temp.before_views b
    full join (select v, md5(string_agg(x, '|' order by x)) as h
               from (select 'sims' v, row_to_json(s)::text x from core_read.canvas_ai_simulations s
                     union all select 'history_calls', row_to_json(s)::text from core_read.canvas_ai_history_calls s
                     union all select 'history_runs', row_to_json(s)::text from core_read.canvas_ai_history_runs s
                     union all select 'run_history', row_to_json(s)::text from core_read.canvas_ai_run_history s
                     union all select 'api_runs', row_to_json(s)::text from core_read.canvas_ai_api_runs s
                     union all select 'coverage', row_to_json(s)::text from core_read.canvas_ai_probe_coverage s
                     union all select 'ai_call', count(*)::text from core_read._ai_call s) q group by v) a
      on a.v = b.v
    where a.h is distinct from b.h) then
    raise exception 'the archive copy changed an existing AI view';
  end if;
end $$;

-- ===== Access =====
create temporary table actor (who text primary key, role text, uid uuid);
insert into actor values
  ('anon', 'anon', null),
  ('a_member', 'authenticated', '00000000-0000-0000-0000-0000000000a2'),
  ('b_admin', 'authenticated', '00000000-0000-0000-0000-0000000000b1');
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

do $$
declare got text;
begin
  got := pg_temp.query_as('a_member', $q$select string_agg(distinct t.client_key, ',') from core.findability_skip k
                                         join core.tenant t on t.id = k.tenant_id$q$);
  if got is distinct from 'fender' then raise exception 'Fender member skips: %', got; end if;
  got := pg_temp.query_as('b_admin', 'select count(*)::text from core.findability_skip');
  if got is distinct from '0' then raise exception 'Ledlenser admin saw Fender skips: %', got; end if;
  got := pg_temp.query_as('b_admin', $q$select string_agg(claim, ',') from core.ai_probe_fact where prompt_key = 'gapp1'$q$);
  if got is distinct from 'L claim' then raise exception 'Ledlenser admin facts: %', got; end if;
  got := pg_temp.query_as('b_admin', 'select count(*)::text from core_read._ai_archive_call');
  if got is distinct from '0' then raise exception 'Ledlenser admin saw the Fender archive: %', got; end if;
  got := pg_temp.query_as('anon', 'select count(*)::text from core.ai_probe_fact');
  if got is not null then raise exception 'anon read probe facts'; end if;
  got := pg_temp.query_as('anon', 'select count(*)::text from core_read._ai_archive_call');
  if got is not null then raise exception 'anon read the archive view'; end if;
end $$;

set local role authenticated;
do $$
begin
  perform core.record_findability_skips('fender', 'x', '[]');
  raise exception 'authenticated could call record_findability_skips';
exception when insufficient_privilege then null;
end $$;
do $$
begin
  perform core.sync_ai_probe_facts(null);
  raise exception 'authenticated could call sync_ai_probe_facts';
exception when insufficient_privilege then null;
end $$;
reset role;

rollback;
