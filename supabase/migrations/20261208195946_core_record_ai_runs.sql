-- Core multi-tenant migration, Phase 4: AI answers (the AI-Search battery and the AI sub-chat lane) written to
-- core by the collector (docs/core-migration.md, Phase 4).
--
-- ADDITIVE ONLY. Adds core.record_ai_runs(client, audit run ids). The collectors call it when they close a run
-- (finalize), when the battery publishes one, and for runs the battery closes as stale. It copies the named runs
-- that are closed (a running run's cells are still retried and re-scored, so they are copied once it closes):
--   - the audit run becomes a reading_run (source 'ai_audit', legacy_run_key '<legacy table>:<id>');
--   - one llm_run per engine, each answer an llm_answer, each citation an llm_citation, each fact-check plan
--     row a probe_plan, with the same mapping the Phase 3 copy used (migration.bf_ai), detail phase '4';
--   - rows already copied (by an earlier call or the catch-up copy, through migration.crosswalk) are skipped,
--     so a retry or the catch-up copy adds nothing;
--   - copied runs whose status, end, counts or published flag have moved on are refreshed (every run of the
--     client, so the run a publish replaced is refreshed too).
-- The whole call fails, and writes nothing, if a count does not match; the collector records that error and
-- carries on.
--
-- Applied to prod 8 Dec 2026 by Claude (Watson session); additive.
--
-- Undo: drop function core.record_ai_runs(text, uuid[]); and re-save the collectors' previous versions.

create or replace function core.record_ai_runs(p_client text, p_audit_run_ids uuid[],
  out runs bigint, out answers bigint, out citations bigint, out probe_plans bigint, out note text)
language plpgsql set search_path = '' as $$
declare
  v_tenant uuid;
  v_schema text := case p_client when 'fender' then 'command' when 'ledlenser' then 'ledlenser' end;
  v_sims text := case p_client when 'fender' then 'command.fmic_ai_simulations' when 'ledlenser' then 'ledlenser.ai_simulations' end;
  v_runs text := case p_client when 'fender' then 'command.fmic_audit_runs' when 'ledlenser' then 'ledlenser.audit_runs' end;
  v_cits text := case p_client when 'fender' then 'command.fmic_ai_citations' when 'ledlenser' then 'ledlenser.ai_citations' end;
  v_probe text := case p_client when 'fender' then 'command.fmic_ai_probe_plan' when 'ledlenser' then 'ledlenser.ai_probe_plan' end;
  v_phase text := '4';
  v_n_runs bigint; v_upd_runs bigint; v_n_llm bigint; v_cit_leg bigint; v_cit_core bigint; v_probe_leg bigint;
  v_probe_core bigint; v_no_rev bigint; v_winner bigint; v_winner_raw bigint;
  v_ids text; legacy_count bigint; core_count bigint;
begin
  select id into strict v_tenant from core.tenant where client_key = p_client;
  if v_sims is null then raise exception 'no AI tables for client %', p_client; end if;

  -- The runs to copy: the ones named that have closed (a running run's cells are still retried and re-scored).
  execute format('select coalesce(array_agg(a.id), ''{}'')::text from %s a where a.id = any($1) and coalesce(a.run_state, a.status) is distinct from ''running''', v_runs)
    into v_ids using p_audit_run_ids;

  -- One copy at a time per client, so overlapping calls cannot copy the same row twice.
  perform pg_advisory_xact_lock(hashtext('core.record_ai_runs:' || p_client));

  drop table if exists pg_temp._rai_ar, pg_temp._rai_lr, pg_temp._rai_s;

  -- Audit runs not yet copied.
  execute format($q$
    create temp table _rai_ar on commit drop as
    select a.id as legacy_id, gen_random_uuid() as new_id, to_jsonb(a) as j
    from %s a
    where not exists (select 1 from migration.crosswalk x where x.legacy_schema = %L and x.legacy_table = %L
                        and x.legacy_pk = a.id::text and x.new_table = 'reading_run')
      and a.id = any(%L::uuid[])
  $q$, v_runs, v_schema, split_part(v_runs, '.', 2), v_ids);

  insert into core.reading_run (id, tenant_id, source, workflow_name, workflow_execution_id, trigger_type, started_at,
                                finished_at, status, expected_count, rows_read, legacy_run_key, detail)
  select a.new_id, v_tenant, 'ai_audit', coalesce(a.j->>'run_kind', 'ai audit'), a.j->>'workflow_execution_id',
         a.j->>'trigger_type', (a.j->>'started_at')::timestamptz, (a.j->>'completed_at')::timestamptz,
         a.j->>'status', (a.j->>'expected_calls')::integer, (a.j->>'answered_calls')::integer,
         v_runs || ':' || a.legacy_id,
         jsonb_strip_nulls(a.j - array['id', 'workflow_execution_id', 'trigger_type', 'started_at', 'completed_at', 'status'])
           || jsonb_build_object('phase', v_phase, 'legacy_table', v_runs)
  from _rai_ar a;
  get diagnostics v_n_runs = row_count;

  insert into migration.crosswalk (legacy_schema, legacy_table, legacy_pk, new_table, new_id, tenant_id)
  select v_schema, split_part(v_runs, '.', 2), a.legacy_id::text, 'reading_run', a.new_id, v_tenant from _rai_ar a;

  -- Audit runs copied earlier whose status, end or call counts have moved on since.
  execute format($q$
    update core.reading_run rr
       set status = a.status, finished_at = a.completed_at, expected_count = a.expected_calls,
           rows_read = a.answered_calls,
           detail = rr.detail || jsonb_strip_nulls(jsonb_build_object('run_state', a.run_state,
                      'attempted_calls', a.attempted_calls, 'error_calls', a.error_calls,
                      'is_published', a.is_published, 'published_at', a.published_at))
      from %s a
      join migration.crosswalk x on x.legacy_schema = %L and x.legacy_table = %L
        and x.legacy_pk = a.id::text and x.new_table = 'reading_run'
     where rr.id = x.new_id
       and (rr.status is distinct from a.status::text or rr.finished_at is distinct from a.completed_at
            or rr.rows_read is distinct from a.answered_calls
            or rr.detail->'is_published' is distinct from to_jsonb(a.is_published))
  $q$, v_runs, v_schema, split_part(v_runs, '.', 2));
  get diagnostics v_upd_runs = row_count;

  -- Simulations not yet copied, with their audit run's reading_run.
  execute format($q$
    create temp table _rai_s on commit drop as
    select s.id as legacy_id, gen_random_uuid() as new_id, s.audit_run_id, coalesce(s.engine, 'unknown') as engine,
           s.model, s.created_at, s.prompt_key, s.winner, s.outcome, to_jsonb(s) as j, x.new_id as reading_run_id
    from %s s
    left join migration.crosswalk x on x.legacy_schema = %L and x.legacy_table = %L
      and x.legacy_pk = s.audit_run_id::text and x.new_table = 'reading_run'
    where not exists (select 1 from migration.crosswalk y where y.legacy_schema = %L and y.legacy_table = %L
                        and y.legacy_pk = s.id::text and y.new_table = 'llm_answer')
      and s.audit_run_id = any(%L::uuid[])
  $q$, v_sims, v_schema, split_part(v_runs, '.', 2), v_schema, split_part(v_sims, '.', 2), v_ids);
  select count(*) into legacy_count from _rai_s;

  -- One engine run per audit run and engine: reuse the one copied earlier when it exists.
  create temp table _rai_lr on commit drop as
  select g.*, coalesce(e.id, gen_random_uuid()) as new_id, e.id is not null as existing
  from (select s.audit_run_id, s.engine, max(s.reading_run_id::text)::uuid as reading_run_id,
               mode() within group (order by s.model) as model, min(s.created_at) as started_at,
               max(s.created_at) as finished_at, count(*) as answers
        from _rai_s s group by s.audit_run_id, s.engine) g
  left join lateral (select lr.id from core.llm_run lr
                     where g.reading_run_id is not null and lr.reading_run_id = g.reading_run_id and lr.engine = g.engine
                     order by lr.started_at limit 1) e on true;

  insert into core.llm_run (id, tenant_id, reading_run_id, engine, engine_model, started_at, finished_at, detail)
  select lr.new_id, v_tenant, lr.reading_run_id, lr.engine, lr.model, lr.started_at, lr.finished_at,
         jsonb_strip_nulls(jsonb_build_object('phase', v_phase, 'legacy_audit_run_id', lr.audit_run_id, 'answers', lr.answers))
  from _rai_lr lr where not lr.existing;
  get diagnostics v_n_llm = row_count;

  update core.llm_run r set finished_at = greatest(r.finished_at, lr.finished_at)
  from _rai_lr lr where lr.existing and r.id = lr.new_id;

  insert into core.llm_answer (id, tenant_id, llm_run_id, prompt_revision_id, repeat_no, answered_at, answer_text,
                               outcome, winner_brand_id, wrong_spec_flag, wrong_spec_reason, detail)
  select s.new_id, v_tenant, lr.new_id, pr.id, coalesce((s.j->>'repeat_no')::integer, 1), s.created_at,
         s.j->>'answer_text',
         case when s.outcome in ('fender_win', 'brand_win') then 'client_win' else s.outcome end,
         b.id, (s.j->>'hallucination_flag')::boolean, s.j->>'hallucination_evidence',
         jsonb_strip_nulls(s.j - array['answer_text', 'repeat_no', 'hallucination_flag', 'hallucination_evidence'])
           || jsonb_build_object('legacy_table', v_sims)
  from _rai_s s
  join _rai_lr lr on lr.audit_run_id is not distinct from s.audit_run_id and lr.engine = s.engine
  left join lateral (
    select r.id from core.prompt p join core.prompt_revision r on r.prompt_id = p.id
    where p.tenant_id = v_tenant and p.prompt_key = s.prompt_key
    order by (r.edited_at <= s.created_at) is true desc,
             case when r.edited_at <= s.created_at then -r.rev else r.rev end
    limit 1) pr on true
  left join lateral (
    select cb.id from core.competitor_brand cb
    where cb.tenant_id = v_tenant
      and lower(cb.name) in (lower(s.winner), lower(split_part(s.winner, '/', 1)))
    order by lower(cb.name) = lower(s.winner) desc limit 1) b on true;
  get diagnostics core_count = row_count;

  insert into migration.crosswalk (legacy_schema, legacy_table, legacy_pk, new_table, new_id, tenant_id)
  select v_schema, split_part(v_sims, '.', 2), s.legacy_id::text, 'llm_answer', s.new_id, v_tenant from _rai_s s;

  select count(*) filter (where a.prompt_revision_id is null), count(*) filter (where a.winner_brand_id is not null)
    into v_no_rev, v_winner
  from core.llm_answer a join _rai_s s on s.new_id = a.id;
  select count(*) into v_winner_raw from _rai_s s
  where s.winner is not null and s.winner not in ('Error', 'Unclear') and s.winner <> '';

  -- Citations of every copied answer that core does not have yet (matched on answer, position and URL).
  execute format($q$
    with want as (
      select x.new_id as answer_id, c.position, c.url, c.domain, c.title
      from %s c
      join migration.crosswalk x on x.legacy_schema = %L and x.legacy_table = %L
        and x.legacy_pk = c.simulation_id::text and x.new_table = 'llm_answer'
      where c.audit_run_id = any(%L::uuid[])
        and not exists (select 1 from core.llm_citation k where k.answer_id = x.new_id
                          and k.position is not distinct from c.position and k.url is not distinct from c.url)
    ), ins as (
      insert into core.llm_citation (tenant_id, answer_id, position, url, domain, title)
      select $1, w.answer_id, w.position, w.url, w.domain, w.title from want w
      returning 1
    )
    select (select count(*) from want), (select count(*) from ins)
  $q$, v_cits, v_schema, split_part(v_sims, '.', 2), v_ids) into v_cit_leg, v_cit_core using v_tenant;

  -- Probe plans of every copied audit run that core does not have yet (matched on the legacy id).
  execute format($q$
    with want as (
      select p.*, x.new_id as reading_run_id
      from %s p
      join migration.crosswalk x on x.legacy_schema = %L and x.legacy_table = %L
        and x.legacy_pk = p.audit_run_id::text and x.new_table = 'reading_run'
      where p.audit_run_id = any(%L::uuid[])
        and not exists (select 1 from core.probe_plan k where k.tenant_id = $1 and k.detail->>'id' = p.id::text)
    ), ins as (
      insert into core.probe_plan (tenant_id, llm_run_id, prompt_revision_id, listing_id, product_id, repeat_no,
                                   probe_kind, detail)
      select $1, null, pr.id, l.id, pd.id, w.repeat_no, 'spec',
             jsonb_strip_nulls(to_jsonb(w) - array['repeat_no', 'reading_run_id'])
               || jsonb_build_object('reading_run_id', w.reading_run_id)
      from want w
      left join core.listing l on l.tenant_id = $1 and l.retailer = 'amazon' and l.external_id = w.asin
      left join lateral (select x.id from core.product x where x.tenant_id = $1 and x.sku = w.sku
                         order by x.created_at limit 1) pd on true
      left join lateral (
        select r.id from core.prompt q join core.prompt_revision r on r.prompt_id = q.id
        where q.tenant_id = $1 and q.prompt_key = w.prompt_key
        order by (r.edited_at <= w.created_at) is true desc,
                 case when r.edited_at <= w.created_at then -r.rev else r.rev end
        limit 1) pr on true
      returning 1
    )
    select (select count(*) from want), (select count(*) from ins)
  $q$, v_probe, v_schema, split_part(v_runs, '.', 2), v_ids) into v_probe_leg, v_probe_core using v_tenant;

  note := format('audit runs new %s, refreshed %s; engine runs new %s; answers without a prompt revision %s; winners matched to a brand %s of %s named; citations missing %s, copied %s; probe plans missing %s, copied %s',
                 v_n_runs, v_upd_runs, v_n_llm, v_no_rev, v_winner, v_winner_raw, v_cit_leg, v_cit_core, v_probe_leg, v_probe_core);
  runs := v_n_runs; answers := core_count; citations := v_cit_core; probe_plans := v_probe_core;
  if core_count <> legacy_count or v_cit_leg <> v_cit_core or v_probe_leg <> v_probe_core then
    raise exception 'AI % check failed: %', p_client, note;
  end if;
end $$;

revoke all on function core.record_ai_runs(text, uuid[]) from public, anon, authenticated;
grant execute on function core.record_ai_runs(text, uuid[]) to service_role;
comment on function core.record_ai_runs(text, uuid[]) is
  'Phase 4: the AI battery and sub-chat collectors copy closed audit runs (answers, citations, fact-check plans) to core. Skips rows already copied.';
