-- Core migration Phase 5, AI answer read views (20261209153801; 23 views since 20261209155828 added _ai_archive_call): with made-up core rows for both tenants, the
-- core_read AI views show the legacy ids and brand-neutral values (client_win as brand_win, Fender's
-- probe_fender_sku as probe_brand_sku), pick each client's current run by the 97% rule, take brand-specific
-- values from core.tenant.client_config (lead_brand_label, collector_version_pin, ai_history_extra_runs,
-- ai_probe_models_in_scope, ai_win_rule as 20261209154150 sets them), count API runs against history questions,
-- give each client's members only their own rows, refuse anon, and run as the caller. Rolled back at the end.
\set ON_ERROR_STOP 1
begin;

-- Production grants this (the marks' client_read policy still applies); command.ai_run_is_complete reads it.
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

-- Tenant settings as 20261209154150 writes them (lead_brand_label and collector_version_pin exist in production).
update core.tenant set client_config = client_config || '{"lead_brand_label": "Lead F", "collector_version_pin": "v11",
  "ai_win_rule": {"method": "winner_brand_family", "include_archive": true}, "ai_history_extra_runs": [],
  "ai_probe_models_in_scope": 180}'::jsonb where client_key = 'fender';
update core.tenant set client_config = client_config || '{"lead_brand_label": "Lead L",
  "ai_win_rule": {"method": "outcome", "include_archive": false}, "ai_history_extra_runs": []}'::jsonb
 where client_key = 'ledlenser';

insert into core.product (tenant_id, sku, status)
select id, 'TESTAI-' || g, 'Complete' from core.tenant, generate_series(1, 2) g where client_key = 'ledlenser';

-- Per tenant (k = 1 fender, 2 ledlenser): brands, runs R0 (older, v10), R1 (current, v11), R2 (newer, not
-- published), R3 (API engines); legacy run ids 0000000k-000r-...; answers in R1 and R3, one citation.
create temporary table fx as
select t.id as tenant_id, t.client_key, k,
       format('0000000%s-0000-0000-0000-000000000000', k)::uuid as r0,
       format('0000000%s-0001-0000-0000-000000000000', k)::uuid as r1,
       format('0000000%s-0002-0000-0000-000000000000', k)::uuid as r2,
       format('0000000%s-0003-0000-0000-000000000000', k)::uuid as r3,
       case k when 1 then 'probe_fender_sku' else 'probe_brand_sku' end as sku_col
from core.tenant t join (values ('fender', 1), ('ledlenser', 2)) v(ck, k) on v.ck = t.client_key;

insert into core.competitor_brand (tenant_id, name, is_client_brand)
select tenant_id, 'TestClient' || k, true from fx union all select tenant_id, 'TestRival' || k, false from fx;

insert into core.reading_run (id, tenant_id, source, legacy_run_key, started_at, finished_at, status, expected_count,
                              rows_read, detail)
select gen_random_uuid(), fx.tenant_id, 'ai_audit', 'legacy.audit_runs:' || v.legacy_id, v.started, v.started + interval '2 hours',
       'completed', v.n, v.n,
       jsonb_build_object('run_kind', v.kind, 'run_state', 'completed', 'collector_version', v.ver,
         'prompt_set_hash', 'h' || v.tag, 'attempted_calls', v.n, 'error_calls', 0, 'is_published', v.pub,
         'published_at', v.started + interval '3 hours', 'metadata', '{"probe_rotation": {"cycle_no": 3}}'::jsonb)
from fx cross join lateral (values
  (fx.r0, '2027-01-01'::timestamptz, 1, 'v10', true, 'ai_simulation', '0'),
  (fx.r1, '2027-01-05'::timestamptz, 4, 'v11', true, 'ai_simulation', '1'),
  (fx.r2, '2027-01-06'::timestamptz, 4, 'v11', false, 'ai_simulation', '2'),
  (fx.r3, '2027-01-07'::timestamptz, 1, 'v11', false, 'api', '3')) v(legacy_id, started, n, ver, pub, kind, tag);

insert into core.llm_run (tenant_id, reading_run_id, engine, started_at)
select rr.tenant_id, rr.id, case when rr.legacy_run_key like '%-0003-%' then 'openai_api' else 'chatgpt' end, rr.started_at
from core.reading_run rr join fx on fx.tenant_id = rr.tenant_id where rr.source = 'ai_audit';

create function pg_temp.llm_run(p_tenant uuid, p_legacy uuid) returns uuid language sql as $$
  select lr.id from core.llm_run lr join core.reading_run rr on rr.id = lr.reading_run_id
  where rr.tenant_id = p_tenant and rr.legacy_run_key = 'legacy.audit_runs:' || p_legacy
$$;

insert into core.llm_answer (tenant_id, llm_run_id, repeat_no, answered_at, answer_text, outcome, winner_brand_id,
                             wrong_spec_reason, detail)
select fx.tenant_id, pg_temp.llm_run(fx.tenant_id, v.run), 1, '2027-01-05 10:00+00', 'answer ' || v.sim, v.outcome,
       (select b.id from core.competitor_brand b where b.tenant_id = fx.tenant_id
          and b.name = case v.win when 'client' then 'TestClient' || fx.k when 'rival' then 'TestRival' || fx.k end),
       v.evidence,
       jsonb_strip_nulls(jsonb_build_object('id', format('a000000%s-0000-0000-0000-00000000000%s', fx.k, v.sim),
         'sim_id', v.sim, 'category', 'Cat', 'prompt_key', v.pkey, 'prompt_text', 'q ' || v.pkey, 'prompt_kind', v.kind,
         'engine', v.engine, 'call_status', 'answered', 'attempt_no', 1, 'primary_brand', v.prim,
         'winner', v.winner, 'material_hallucination', v.mh, 'root_cause', '', 'probe_asins',
         case when v.kind = 'probe' then '["B1", "B2"]'::jsonb end, 'probe_category', case when v.kind = 'probe' then 'PC' end,
         'legacy_table', 'legacy.ai_simulations')
         || case when v.kind = 'probe' then jsonb_build_object(fx.sku_col, 'SKU1') else '{}'::jsonb end)
from fx cross join lateral (values
  (fx.r1, 1, 'client_win', 'client', 'commercial', 'chatgpt', 'p1', 'TestClient' || fx.k, 'Lead', null, null),
  (fx.r1, 2, 'competitor_win', 'rival', 'commercial', 'chatgpt', 'p2', 'TestRival' || fx.k, 'TestRival' || fx.k, null, null),
  (fx.r1, 3, 'unresolved', null, 'probe', 'chatgpt', 'p3', null, null, 'confirmed', 'wrong wattage'),
  (fx.r1, 4, 'not_scored', 'client', 'commercial', 'chatgpt', 'p4', 'TestClient' || fx.k, 'Lead', null, null),
  (fx.r0, 5, 'client_win', 'client', 'commercial', 'chatgpt', 'p1', 'TestClient' || fx.k, 'Lead', null, null),
  (fx.r3, 6, 'competitor_win', 'rival', 'commercial', 'openai_api', 'p1', 'TestRival' || fx.k, 'TestRival' || fx.k, null, null)
) v(run, sim, outcome, win, kind, engine, pkey, winner, prim, mh, evidence);

insert into core.llm_citation (tenant_id, answer_id, position, url, domain)
select a.tenant_id, a.id, 1, 'https://example.com/' || (a.detail->>'sim_id'), 'example.com'
from core.llm_answer a join fx on fx.tenant_id = a.tenant_id where a.detail->>'sim_id' in ('1', '6');

-- Mapping and per-client settings (as the owner, who sees both tenants).
do $$
declare r record; f record; l record;
begin
  select * into f from pg_temp.fx where client_key = 'fender';
  select * into l from pg_temp.fx where client_key = 'ledlenser';

  -- Current run: the newest published run that passes the 97% rule, under its legacy id.
  if (select string_agg(client_key || ':' || audit_run_id || ':' || missing_calls, ',' order by client_key)
      from core_read.canvas_ai_current_run where client_key in ('fender', 'ledlenser'))
     is distinct from format('fender:%s:0,ledlenser:%s:0', f.r1, l.r1) then
    raise exception 'current run wrong: %', (select json_agg(c) from core_read.canvas_ai_current_run c);
  end if;

  -- Simulations: legacy ids, brand_win, current run only.
  select * into r from core_read.canvas_ai_simulations where client_key = 'fender' and sim_id = 1;
  if (r.id, r.audit_run_id, r.outcome, r.is_resolved, r.source_table, r.prompt, r.root_cause)
     is distinct from ('a0000001-0000-0000-0000-000000000001'::uuid, f.r1, 'brand_win', true, 'current_run', 'q p1', null::text) then
    raise exception 'simulation row wrong: %', row_to_json(r);
  end if;
  if (select count(*) from core_read.canvas_ai_simulations where client_key = 'fender') <> 4 then
    raise exception 'expected the 4 answers of the current run';
  end if;

  -- Probes: Fender's probe_fender_sku reads as probe_brand_sku; evidence from wrong_spec_reason.
  if (select string_agg(client_key || ':' || probe_brand_sku || ':' || hallucination_evidence || ':' ||
                        array_to_string(probe_asins, '+'), ',' order by client_key)
      from core_read.canvas_ai_probes where client_key in ('fender', 'ledlenser'))
     is distinct from 'fender:SKU1:wrong wattage:B1+B2,ledlenser:SKU1:wrong wattage:B1+B2' then
    raise exception 'probe rows wrong';
  end if;

  -- Category and engine: outcome-based, as the current views.
  select * into r from core_read.canvas_ai_category where client_key = 'fender' and category = 'Cat';
  if (r.total_sims, r.resolved, r.brand_wins, r.brand_win_pct, r.top_competitor, r.sov_gap_pts)
     is distinct from (3::bigint, 2::bigint, 1::bigint, 50.0, 'TestRival1', 0.0) then
    raise exception 'category row wrong: %', row_to_json(r);
  end if;
  select * into r from core_read.canvas_ai_engine where client_key = 'ledlenser';
  if (r.engine, r.total_sims, r.resolved, r.brand_wins, r.hallucinations)
     is distinct from ('chatgpt', 3::bigint, 2::bigint, 1::bigint, 1::bigint) then
    raise exception 'engine row wrong: %', row_to_json(r);
  end if;

  -- Share of voice: the client's wins under its lead_brand_label.
  if (select string_agg(competitor || '=' || wins, ',' order by competitor) from core_read.canvas_competitor_sov
      where client_key = 'fender' and category = 'all') is distinct from 'Lead F=1,TestRival1=1' then
    raise exception 'share of voice wrong';
  end if;

  -- Citations of the current run carry the answer's legacy id and engine.
  if (select string_agg(client_key || ':' || simulation_id || ':' || engine, ',' order by client_key)
      from core_read.canvas_ai_citations where client_key in ('fender', 'ledlenser'))
     is distinct from 'fender:a0000001-0000-0000-0000-000000000001:chatgpt,ledlenser:a0000002-0000-0000-0000-000000000001:chatgpt' then
    raise exception 'citations wrong';
  end if;

  -- AI-win rule: Fender counts a family-brand winner (sim 4, not_scored), Ledlenser only the recorded outcome.
  if (select string_agg(client_key || ':' || sim_id, ',' order by client_key, sim_id) from core_read._ai_call
      where client_key in ('fender', 'ledlenser') and brand_win_by_rule)
     is distinct from 'fender:1,fender:4,fender:5,ledlenser:1,ledlenser:5' then
    raise exception 'win rule wrong';
  end if;

  -- Probe coverage: Fender's setting (180); Ledlenser counts its Complete products (2 here).
  if (select string_agg(client_key || ':' || models_in_scope || ':' || asins_covered || ':' || wrong_answers || ':' || cycle_no, ','
                        order by client_key)
      from core_read.canvas_ai_probe_coverage where client_key in ('fender', 'ledlenser'))
     is distinct from format('fender:180:2:1:3,ledlenser:%s:2:1:3',
                             (select count(*) from core.product where tenant_id = l.tenant_id and status = 'Complete')) then
    raise exception 'probe coverage wrong: %', (select json_agg(c) from core_read.canvas_ai_probe_coverage c);
  end if;

  -- History: Fender's version pin drops R0 (v10) until it is listed in ai_history_extra_runs.
  if (select string_agg(client_key || ':' || audit_run_id, ',' order by client_key, audit_run_id)
      from core_read.canvas_ai_history_runs where client_key in ('fender', 'ledlenser'))
     is distinct from format('fender:%s,ledlenser:%s,ledlenser:%s', f.r1, l.r0, l.r1) then
    raise exception 'history runs wrong (pin)';
  end if;
  update core.tenant set client_config = jsonb_set(client_config, '{ai_history_extra_runs}', to_jsonb(array[f.r0::text]))
   where client_key = 'fender';
  if (select count(*) from core_read.canvas_ai_history_runs where client_key = 'fender') <> 2
     or (select count(*) from core_read.canvas_ai_history_calls where client_key = 'fender') <> 5
     or (select count(*) from core_read.canvas_ai_history_probes where client_key = 'fender') <> 1
     or (select count(*) from core_read.canvas_ai_history_citations_by_run where client_key = 'fender') <> 1 then
    raise exception 'history with the extra run wrong';
  end if;
  if (select count(*) from core_read.canvas_ai_run_history where client_key = 'fender') <> 3 then
    raise exception 'run history should list the 3 ai_simulation runs';
  end if;

  -- API runs: R3 asks a history question, so it counts; its call and citation show.
  select * into r from core_read.canvas_ai_api_runs where client_key = 'ledlenser';
  if (r.audit_run_id, r.engines, r.questions_asked, r.questions_matched, r.question_set_match, r.counted, r.engine_group)
     is distinct from (l.r3, array['openai_api'], 1, 1, true, true, 'api') then
    raise exception 'api run wrong: %', row_to_json(r);
  end if;
  if (select count(*) from core_read.canvas_ai_api_calls where client_key = 'ledlenser') <> 1
     or (select count(*) from core_read.canvas_ai_api_citations where client_key = 'ledlenser') <> 1
     or (select count(*) from core_read.canvas_ai_api_probes where client_key = 'ledlenser') <> 0 then
    raise exception 'api calls wrong';
  end if;
end $$;

-- Who sees what: each client's members only their own tenant; staff both; no org nothing; anon refused.
do $$
declare r record; got text;
begin
  for r in select * from (values
      ('anon', null), ('a_member', 'fender'), ('b_admin', 'ledlenser'), ('staff', 'fender,ledlenser'), ('no_account', '')) v(who, want) loop
    foreach got in array array['canvas_ai_current_run', 'canvas_ai_simulations', 'canvas_ai_history_runs',
                               'canvas_ai_api_runs', 'canvas_competitor_sov'] loop
      if pg_temp.query_as(r.who, format('select coalesce(string_agg(distinct client_key, '','' order by client_key), '''')
                                          from core_read.%I where client_key in (''fender'', ''ledlenser'')', got))
         is distinct from r.want then
        raise exception '% on %: expected %', r.who, got, r.want;
      end if;
    end loop;
  end loop;
end $$;

-- Every view of this migration runs as the caller, and anon has no grant.
do $$
declare bad text;
begin
  select string_agg(c.relname, ', ') into bad
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'core_read' and c.relkind = 'v' and (c.relname like '\_ai\_%' or c.relname like 'canvas\_ai\_%'
        or c.relname = 'canvas_competitor_sov')
    and (not coalesce(c.reloptions && array['security_invoker=true', 'security_invoker=on'], false)
         or has_table_privilege('anon', c.oid, 'select') or not has_table_privilege('authenticated', c.oid, 'select'));
  if bad is not null then raise exception 'views not invoker, open to anon or closed to authenticated: %', bad; end if;
  if (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'core_read' and c.relkind = 'v' and (c.relname like '\_ai\_%' or c.relname like 'canvas\_ai\_%'
            or c.relname = 'canvas_competitor_sov')) <> 23 then
    raise exception 'expected 23 AI views in core_read (17 + 6 helpers, _ai_archive_call from the 9 Dec fixes)';
  end if;
end $$;

rollback;
