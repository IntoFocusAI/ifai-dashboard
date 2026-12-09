-- Core data fixes (Phase 4b/5), AI answers: probe facts and the Fender run-1 archive
-- (docs/core-migration.md, "Gaps found": "AI probe facts: no core home" and "Fender run-1 AI archive not in core").
--
-- ADDITIVE ONLY. Changes:
--   1. core.ai_probe_fact: the verified fact behind each fixed fact-check question (legacy
--      command.fmic_ai_probe_facts, ledlenser.ai_probe_facts, which have no client key), one row per tenant and
--      prompt_key. core.sync_ai_probe_facts(client or null for all) copies the legacy rows: inserts new ones and
--      updates rows whose claim, pattern, source, verifier or time changed (rows only this function writes).
--      The legacy tables are written only by migrations (seeds in 20261012150500, 20261103221322), never by a
--      collector, so pg_cron job core_ai_probe_facts_sync runs the copy hourly at :05; run it by hand after a
--      seed migration. Copied once below.
--   2. core_read.canvas_ai_probes, canvas_ai_history_probes, canvas_ai_api_probes (create or replace, same
--      columns): verified_claim = coalesce(probe_expected_value, fact claim), verified_source_url =
--      coalesce(probe_source_url, fact source_url), verified_at = the fact's verified_at, joined on tenant and
--      prompt_key, as the legacy views do.
--   3. Fender run-1 archive (command.fmic_ai_simulations_run1_archive): migration.bf_ai_run1_archive() copies the
--      archive rows whose (audit_run_id, sim_id) is not in the live table (the canvas_private.sims_all rule;
--      1,967 rows on 9 Dec 2026) with the Phase 3 answer mapping (migration.bf_ai): per archive audit run one
--      reading_run with source 'ai_audit_archive' (NOT 'ai_audit', so core_read._ai_run / _ai_call and every
--      existing AI view leave them out), legacy_run_key 'command.fmic_ai_simulations_run1_archive:<audit run id>',
--      detail run_kind 'run1_archive' and audit_reading_run_id (the live audit run's reading_run); one llm_run per
--      engine ('unknown': the archive has no engine); one llm_answer per row (winner matched to
--      core.competitor_brand by name, hallucination_flag as wrong_spec_flag, other columns in detail);
--      crosswalk rows under legacy_table 'fmic_ai_simulations_run1_archive'. Re-runnable: copies only what the
--      crosswalk does not have.
--   4. core_read._ai_archive_call (new): the archive answers with exactly the columns of core_read._ai_call, so
--      a reader that follows ai_win_rule.include_archive (canvas_metrics, like the legacy sims_all) can write
--        select * from core_read._ai_call
--        union all
--        select a.* from core_read._ai_archive_call a join core.tenant t on t.id = a.tenant_id
--        where (t.client_config->'ai_win_rule'->>'include_archive')::boolean
--      core_read._ai_call (create or replace) gains two columns at the end: wrong_spec_flag (the legacy
--      hallucination_flag) and source_table ('live'; 'run1_archive' in _ai_archive_call). Views built on
--      _ai_call keep their own column lists, so their output does not change.
--   5. core_read.canvas_metrics (create or replace of 20261209155018, same columns): its "ai" CTE reads
--      _ai_call plus _ai_archive_call for a tenant whose ai_win_rule.include_archive is true (Fender), so
--      sim_total / sim_runs / sim_wins / ... count the archive as public.canvas_metrics (sims_all) does.
--
-- Applied to prod 9 Dec 2026 15:58 UTC by Claude for Brian Watson (version 20261209155828; shorter header in the
-- applied text). Copied 7 Fender probe facts (Ledlenser has none) and 1,967 archive answers in 72 reading runs
-- (1,714 winners matched to a brand).
--
-- Undo:
--   select cron.unschedule('core_ai_probe_facts_sync');
--   re-apply core_read.canvas_metrics from 20261209155018;
--   re-apply core_read.canvas_ai_probes, canvas_ai_history_probes, canvas_ai_api_probes and _ai_call from
--     20261209153801 (drop core_read._ai_archive_call first; _ai_call cannot drop columns with create or
--     replace: drop and re-create it with its dependants, or leave the two extra columns);
--   delete the archive copy: answers, llm_runs and reading_runs whose reading_run source = 'ai_audit_archive',
--     and migration.crosswalk rows with legacy_table 'fmic_ai_simulations_run1_archive';
--   drop function migration.bf_ai_run1_archive(), core.sync_ai_probe_facts(text); drop table core.ai_probe_fact;

-- ===== 1. Probe facts =====

create table core.ai_probe_fact (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references core.tenant(id),
  prompt_key text not null,
  claim text not null,
  contradiction_pattern text,
  source_url text,
  verified_by text,
  verified_at timestamptz,
  legacy_table text,
  synced_at timestamptz not null default now(),
  unique (tenant_id, prompt_key)
);
comment on table core.ai_probe_fact is
  'Verified fact per fixed AI fact-check question (prompt_key), per tenant. Copied from the legacy probe-facts tables by core.sync_ai_probe_facts (pg_cron core_ai_probe_facts_sync, hourly).';

alter table core.ai_probe_fact enable row level security;
create policy ai_probe_fact_read on core.ai_probe_fact for select to authenticated
  using (tenant_id in (select t.id from core.tenant t where command.can_read_organization(t.org_id)));
revoke all on core.ai_probe_fact from public, anon, authenticated, service_role;
grant select on core.ai_probe_fact to authenticated;
grant select, insert, update on core.ai_probe_fact to service_role;

create or replace function core.sync_ai_probe_facts(p_client text default null,
  out inserted integer, out updated integer)
language plpgsql set search_path = '' as $$
declare
  t record; v_src text; n integer;
begin
  inserted := 0; updated := 0;
  for t in select id, client_key from core.tenant where p_client is null or client_key = p_client loop
    v_src := case t.client_key when 'fender' then 'command.fmic_ai_probe_facts' else t.client_key || '.ai_probe_facts' end;
    continue when to_regclass(v_src) is null;
    execute format($q$
      update core.ai_probe_fact c
         set claim = f.claim, contradiction_pattern = f.contradiction_pattern, source_url = f.source_url,
             verified_by = f.verified_by, verified_at = f.verified_at, synced_at = now()
        from %s f
       where c.tenant_id = $1 and c.prompt_key = f.prompt_key
         and (c.claim, c.contradiction_pattern, c.source_url, c.verified_by, c.verified_at)
             is distinct from (f.claim, f.contradiction_pattern, f.source_url, f.verified_by, f.verified_at)
    $q$, v_src) using t.id;
    get diagnostics n = row_count; updated := updated + n;
    execute format($q$
      insert into core.ai_probe_fact (tenant_id, prompt_key, claim, contradiction_pattern, source_url, verified_by,
                                      verified_at, legacy_table)
      select $1, f.prompt_key, f.claim, f.contradiction_pattern, f.source_url, f.verified_by, f.verified_at, %L
      from %s f
      on conflict (tenant_id, prompt_key) do nothing
    $q$, v_src, v_src) using t.id;
    get diagnostics n = row_count; inserted := inserted + n;
  end loop;
end $$;

revoke all on function core.sync_ai_probe_facts(text) from public, anon, authenticated;
grant execute on function core.sync_ai_probe_facts(text) to service_role;
comment on function core.sync_ai_probe_facts(text) is
  'Copies the legacy AI probe facts (command.fmic_ai_probe_facts, <client>.ai_probe_facts) to core.ai_probe_fact: new rows inserted, changed rows updated. Hourly by pg_cron core_ai_probe_facts_sync.';

select * from core.sync_ai_probe_facts(null);

do $do$
begin
  if to_regclass('cron.job') is not null then
    execute $s$
      select cron.schedule('core_ai_probe_facts_sync', '5 * * * *', 'select core.sync_ai_probe_facts(null)')
      where not exists (select 1 from cron.job where jobname = 'core_ai_probe_facts_sync')$s$;
  end if;
end $do$;

-- ===== 3. Fender run-1 archive =====

create or replace function migration.bf_ai_run1_archive(out legacy_count bigint, out core_count bigint, out note text)
language plpgsql set search_path = '' as $$
declare
  v_tenant uuid;
  v_src text := 'command.fmic_ai_simulations_run1_archive';
  v_runs bigint; v_llm bigint; v_winner bigint; v_winner_raw bigint;
begin
  select id into strict v_tenant from core.tenant where client_key = 'fender';
  legacy_count := 0; core_count := 0;
  if to_regclass(v_src) is null then note := 'no archive table'; return; end if;

  drop table if exists pg_temp._ra_s, pg_temp._ra_lr;
  create temp table _ra_s on commit drop as
  select a.id as legacy_id, gen_random_uuid() as new_id, a.audit_run_id, coalesce(a.engine, 'unknown') as engine,
         a.created_at, a.winner, to_jsonb(a) as j
  from command.fmic_ai_simulations_run1_archive a
  where a.id is not null  -- every production row has an id (the crosswalk needs one)
    and not exists (select 1 from command.fmic_ai_simulations l where l.audit_run_id = a.audit_run_id and l.sim_id = a.sim_id)
    and not exists (select 1 from migration.crosswalk x where x.legacy_schema = 'command'
                      and x.legacy_table = 'fmic_ai_simulations_run1_archive' and x.legacy_pk = a.id::text
                      and x.new_table = 'llm_answer');
  select count(*) into legacy_count from _ra_s;
  if legacy_count = 0 then note := 'nothing to copy'; return; end if;

  -- One reading_run per archive audit run (reused when an earlier copy made it).
  insert into core.reading_run (tenant_id, source, workflow_name, trigger_type, started_at, finished_at, status,
                                expected_count, rows_read, legacy_run_key, detail)
  select v_tenant, 'ai_audit_archive', 'ai audit run-1 archive', 'backfill', coalesce(min(s.created_at), now()), max(s.created_at),
         'completed', null, count(*), v_src || ':' || coalesce(s.audit_run_id::text, 'none'),
         jsonb_strip_nulls(jsonb_build_object('run_kind', 'run1_archive', 'legacy_table', v_src,
           'audit_reading_run_id', (select x.new_id from migration.crosswalk x where x.legacy_schema = 'command'
                                      and x.legacy_table = 'fmic_audit_runs' and x.legacy_pk = s.audit_run_id::text
                                      and x.new_table = 'reading_run'),
           'phase', 'fix-9dec'))
  from _ra_s s
  where not exists (select 1 from core.reading_run rr where rr.tenant_id = v_tenant and rr.source = 'ai_audit_archive'
                      and rr.legacy_run_key = v_src || ':' || coalesce(s.audit_run_id::text, 'none'))
  group by s.audit_run_id;
  get diagnostics v_runs = row_count;

  create temp table _ra_lr on commit drop as
  select g.*, coalesce(e.id, gen_random_uuid()) as new_id, e.id is not null as existing
  from (select s.audit_run_id, s.engine, rr.id as reading_run_id, min(s.created_at) as started_at,
               max(s.created_at) as finished_at, count(*) as answers
        from _ra_s s
        join core.reading_run rr on rr.tenant_id = v_tenant and rr.source = 'ai_audit_archive'
          and rr.legacy_run_key = v_src || ':' || coalesce(s.audit_run_id::text, 'none')
        group by s.audit_run_id, s.engine, rr.id) g
  left join lateral (select lr.id from core.llm_run lr where lr.reading_run_id = g.reading_run_id and lr.engine = g.engine
                     order by lr.started_at limit 1) e on true;

  insert into core.llm_run (id, tenant_id, reading_run_id, engine, engine_model, started_at, finished_at, detail)
  select lr.new_id, v_tenant, lr.reading_run_id, lr.engine, null, lr.started_at, lr.finished_at,
         jsonb_build_object('phase', 'fix-9dec', 'legacy_audit_run_id', lr.audit_run_id, 'answers', lr.answers,
                            'run_kind', 'run1_archive')
  from _ra_lr lr where not lr.existing;
  get diagnostics v_llm = row_count;

  insert into core.llm_answer (id, tenant_id, llm_run_id, prompt_revision_id, repeat_no, answered_at, answer_text,
                               outcome, winner_brand_id, wrong_spec_flag, wrong_spec_reason, detail)
  select s.new_id, v_tenant, lr.new_id, null, coalesce((s.j->>'repeat_no')::integer, 1), s.created_at, null, null,
         b.id, (s.j->>'hallucination_flag')::boolean, null,
         jsonb_strip_nulls(s.j - array['repeat_no', 'hallucination_flag']) || jsonb_build_object('legacy_table', v_src)
  from _ra_s s
  join _ra_lr lr on lr.audit_run_id is not distinct from s.audit_run_id and lr.engine = s.engine
  left join lateral (
    select cb.id from core.competitor_brand cb
    where cb.tenant_id = v_tenant
      and lower(cb.name) in (lower(s.winner), lower(split_part(s.winner, '/', 1)))
    order by lower(cb.name) = lower(s.winner) desc limit 1) b on true;
  get diagnostics core_count = row_count;

  insert into migration.crosswalk (legacy_schema, legacy_table, legacy_pk, new_table, new_id, tenant_id)
  select 'command', 'fmic_ai_simulations_run1_archive', s.legacy_id::text, 'llm_answer', s.new_id, v_tenant from _ra_s s;

  select count(*) filter (where a.winner_brand_id is not null) into v_winner
  from core.llm_answer a join _ra_s s on s.new_id = a.id;
  select count(*) into v_winner_raw from _ra_s s where s.winner is not null and s.winner not in ('Error', 'Unclear', '');
  note := format('archive answers %s copied %s; reading runs new %s; engine runs new %s; winners matched to a brand %s of %s named',
                 legacy_count, core_count, v_runs, v_llm, v_winner, v_winner_raw);
  if core_count <> legacy_count then raise exception 'run-1 archive check failed: %', note; end if;
end $$;

revoke all on function migration.bf_ai_run1_archive() from public, anon, authenticated, service_role;

do $$
declare r record;
begin
  if exists (select 1 from core.tenant where client_key = 'fender') then
    select * into r from migration.bf_ai_run1_archive();
    raise notice '%', r.note;
  end if;
end $$;

-- ===== 4. Archive read helper; _ai_call gains wrong_spec_flag and source_table =====

create or replace view core_read._ai_call with (security_invoker = true) as
select r.client_key,
       a.tenant_id,
       a.id as answer_id,
       r.reading_run_id,
       coalesce((a.detail->>'id')::uuid, a.id) as id,
       r.audit_run_id,
       (a.detail->>'sim_id')::integer as sim_id,
       a.detail->>'category' as category,
       a.detail->>'prompt_key' as prompt_key,
       coalesce(a.detail->>'prompt_text', pv.prompt_text) as prompt_text,
       a.detail->>'prompt_kind' as prompt_kind,
       a.detail->>'engine' as engine,
       a.detail->>'model' as model,
       a.repeat_no,
       (a.detail->>'attempt_no')::integer as attempt_no,
       a.detail->>'call_status' as call_status,
       case a.outcome when 'client_win' then 'brand_win' else a.outcome end as outcome,
       a.detail->>'primary_brand' as primary_brand,
       a.detail->>'winner' as winner,
       a.detail->>'material_hallucination' as material_hallucination,
       a.wrong_spec_reason as hallucination_evidence,
       nullif(a.detail->>'root_cause', '') as root_cause,
       rem.note as remediation_text,
       a.detail->>'error_message' as error_message,
       a.answer_text,
       a.detail->>'citation_urls' as citation_urls,
       a.answered_at as created_at,
       r.run_state,
       r.published_at,
       a.detail->>'probe_asin' as probe_asin,
       case when jsonb_typeof(a.detail->'probe_asins') = 'array'
            then array(select jsonb_array_elements_text(a.detail->'probe_asins')) end as probe_asins,
       coalesce(a.detail->>'probe_brand_sku', a.detail->>'probe_fender_sku') as probe_brand_sku,
       a.detail->>'probe_category' as probe_category,
       a.detail->>'probe_series' as probe_series,
       a.detail->>'probe_spec_field' as probe_spec_field,
       a.detail->>'probe_expected_value' as probe_expected_value,
       a.detail->>'probe_source_url' as probe_source_url,
       a.detail->>'probe_amazon_value' as probe_amazon_value,
       (a.detail->>'probe_is_anchor')::boolean as probe_is_anchor,
       a.detail->>'record_origin' as record_origin,
       -- The client's AI-win rule (core.tenant.client_config ai_win_rule), for the rollup views.
       case coalesce(t.client_config->'ai_win_rule'->>'method', 'outcome')
         when 'winner_brand_family' then coalesce(cb.is_client_brand, false)
         else a.outcome = 'client_win' end as brand_win_by_rule,
       case coalesce(t.client_config->'ai_win_rule'->>'method', 'outcome')
         when 'winner_brand_family' then a.detail->>'winner' is not null
                                         and a.detail->>'winner' not in ('Error', 'Unclear')
         else a.outcome in ('client_win', 'competitor_win') end as resolved_by_rule,
       -- Added by the core data fixes (9 Dec 2026): the legacy hallucination_flag, and where the row comes from.
       a.wrong_spec_flag,
       'live'::text as source_table
from core.llm_answer a
join core.llm_run lr on lr.id = a.llm_run_id
join core_read._ai_run r on r.reading_run_id = lr.reading_run_id
join core.tenant t on t.id = a.tenant_id
left join core.prompt_revision pv on pv.id = a.prompt_revision_id
left join core.competitor_brand cb on cb.id = a.winner_brand_id
left join lateral (select m.note from core.remediation m where m.answer_id = a.id
                   order by m.created_at desc limit 1) rem on true;

create view core_read._ai_archive_call with (security_invoker = true) as
select t.client_key,
       a.tenant_id,
       a.id as answer_id,
       rr.id as reading_run_id,
       coalesce((a.detail->>'id')::uuid, a.id) as id,
       case when rr.legacy_run_key ~ ':[0-9a-f-]{36}$' then right(rr.legacy_run_key, 36)::uuid else rr.id end
         as audit_run_id,
       (a.detail->>'sim_id')::integer as sim_id,
       a.detail->>'category' as category,
       a.detail->>'prompt_key' as prompt_key,
       coalesce(a.detail->>'prompt_text', a.detail->>'prompt', pv.prompt_text) as prompt_text,
       a.detail->>'prompt_kind' as prompt_kind,
       a.detail->>'engine' as engine,
       a.detail->>'model' as model,
       a.repeat_no,
       (a.detail->>'attempt_no')::integer as attempt_no,
       a.detail->>'call_status' as call_status,
       case a.outcome when 'client_win' then 'brand_win' else a.outcome end as outcome,
       a.detail->>'primary_brand' as primary_brand,
       a.detail->>'winner' as winner,
       a.detail->>'material_hallucination' as material_hallucination,
       a.wrong_spec_reason as hallucination_evidence,
       nullif(a.detail->>'root_cause', '') as root_cause,
       coalesce(rem.note, nullif(a.detail->>'remediation_patch', '')) as remediation_text,
       a.detail->>'error_message' as error_message,
       a.answer_text,
       a.detail->>'citation_urls' as citation_urls,
       a.answered_at as created_at,
       rr.detail->>'run_state' as run_state,
       (rr.detail->>'published_at')::timestamptz as published_at,
       a.detail->>'probe_asin' as probe_asin,
       case when jsonb_typeof(a.detail->'probe_asins') = 'array'
            then array(select jsonb_array_elements_text(a.detail->'probe_asins')) end as probe_asins,
       coalesce(a.detail->>'probe_brand_sku', a.detail->>'probe_fender_sku') as probe_brand_sku,
       a.detail->>'probe_category' as probe_category,
       a.detail->>'probe_series' as probe_series,
       a.detail->>'probe_spec_field' as probe_spec_field,
       a.detail->>'probe_expected_value' as probe_expected_value,
       a.detail->>'probe_source_url' as probe_source_url,
       a.detail->>'probe_amazon_value' as probe_amazon_value,
       (a.detail->>'probe_is_anchor')::boolean as probe_is_anchor,
       a.detail->>'record_origin' as record_origin,
       -- The client's AI-win rule (core.tenant.client_config ai_win_rule), for the rollup views.
       case coalesce(t.client_config->'ai_win_rule'->>'method', 'outcome')
         when 'winner_brand_family' then coalesce(cb.is_client_brand, false)
         else a.outcome = 'client_win' end as brand_win_by_rule,
       case coalesce(t.client_config->'ai_win_rule'->>'method', 'outcome')
         when 'winner_brand_family' then a.detail->>'winner' is not null
                                         and a.detail->>'winner' not in ('Error', 'Unclear')
         else a.outcome in ('client_win', 'competitor_win') end as resolved_by_rule,
       a.wrong_spec_flag,
       coalesce(rr.detail->>'run_kind', 'archive') as source_table
from core.llm_answer a
join core.llm_run lr on lr.id = a.llm_run_id
join core.reading_run rr on rr.id = lr.reading_run_id and rr.source = 'ai_audit_archive'
join core.tenant t on t.id = a.tenant_id
left join core.prompt_revision pv on pv.id = a.prompt_revision_id
left join core.competitor_brand cb on cb.id = a.winner_brand_id
left join lateral (select m.note from core.remediation m where m.answer_id = a.id
                   order by m.created_at desc limit 1) rem on true;


-- ===== 2. Probe views with the verified fact =====

create or replace view core_read.canvas_ai_probes with (security_invoker = true) as
select c.client_key, c.audit_run_id, c.sim_id, c.prompt_key, c.prompt_text as prompt, c.engine, c.model, c.call_status,
       c.material_hallucination, c.hallucination_evidence, c.root_cause, c.remediation_text,
       coalesce(c.probe_expected_value, f.claim) as verified_claim,
       coalesce(c.probe_source_url, f.source_url) as verified_source_url,
       f.verified_at, c.answer_text, c.created_at, c.probe_asin, c.probe_asins, c.probe_brand_sku,
       c.probe_category, c.probe_series, c.probe_spec_field, c.probe_expected_value, c.probe_source_url,
       c.probe_amazon_value, c.probe_is_anchor
from core_read._ai_current_call c
left join core.ai_probe_fact f on f.tenant_id = c.tenant_id and f.prompt_key = c.prompt_key
where c.prompt_kind = 'probe';

create or replace view core_read.canvas_ai_history_probes with (security_invoker = true) as
select c.client_key, c.audit_run_id, c.sim_id, c.prompt_key, c.prompt_text as prompt, c.engine, c.model, c.call_status,
       c.material_hallucination, c.hallucination_evidence, c.root_cause, c.remediation_text,
       coalesce(c.probe_expected_value, f.claim) as verified_claim,
       coalesce(c.probe_source_url, f.source_url) as verified_source_url,
       f.verified_at, c.answer_text, c.created_at, c.probe_asin, c.probe_asins, c.probe_brand_sku,
       c.probe_category, c.probe_series, c.probe_spec_field, c.probe_expected_value, c.probe_source_url,
       c.probe_amazon_value, c.probe_is_anchor
from core_read._ai_history_call c
left join core.ai_probe_fact f on f.tenant_id = c.tenant_id and f.prompt_key = c.prompt_key
where c.prompt_kind = 'probe';

create or replace view core_read.canvas_ai_api_probes with (security_invoker = true) as
select c.client_key, c.audit_run_id, c.sim_id, c.prompt_key, c.prompt_text as prompt, c.engine, c.model, c.call_status,
       c.material_hallucination, c.hallucination_evidence, c.root_cause, c.remediation_text,
       coalesce(c.probe_expected_value, f.claim) as verified_claim,
       coalesce(c.probe_source_url, f.source_url) as verified_source_url,
       f.verified_at, c.answer_text, c.created_at, c.probe_asin, c.probe_asins, c.probe_brand_sku,
       c.probe_category, c.probe_series, c.probe_spec_field, c.probe_expected_value, c.probe_source_url,
       c.probe_amazon_value, c.probe_is_anchor, 'api'::text as engine_group
from core_read._ai_api_call c
left join core.ai_probe_fact f on f.tenant_id = c.tenant_id and f.prompt_key = c.prompt_key
where c.prompt_kind = 'probe';

-- ===== Grants =====
revoke all on core_read._ai_archive_call from public, anon;
grant select on core_read._ai_archive_call to authenticated, service_role;
comment on view core_read._ai_archive_call is
  'Core helper: the Fender run-1 archive answers (reading_run source ai_audit_archive) with exactly the columns of core_read._ai_call (source_table run1_archive). Union it with _ai_call where the tenant''s ai_win_rule.include_archive is true, as the legacy sims_all does.';
comment on view core_read._ai_call is
  'Core Phase 5 helper: every AI answer with the legacy simulation columns (brand-neutral) and brand_win_by_rule / resolved_by_rule from core.tenant.client_config ai_win_rule; wrong_spec_flag is the legacy hallucination_flag; source_table live. Archive answers are in _ai_archive_call.';

-- ===== 5. canvas_metrics counts the archive when the tenant's ai_win_rule.include_archive is true =====
-- (create or replace of 20261209155018's view; only the "ai" CTE's source changes)

create or replace view core_read.canvas_metrics with (security_invoker = true) as
with kr as (
  select distinct on (k.tenant_id) k.tenant_id, k.audit_run_id, k.created_at
  from core_read._legacy_kpi k where k.metric_id is not null
  order by k.tenant_id, k.created_at desc
), kpi as (
  select k.tenant_id, jsonb_object_agg(k.metric_id, k.metric_value) as j
  from core_read._legacy_kpi k join kr on kr.tenant_id = k.tenant_id and kr.audit_run_id = k.audit_run_id
  group by k.tenant_id
), cat as (
  select l.tenant_id, count(*) as catalog_skus,
         count(*) filter (where o.listing_id is not null) as seller_harvested,
         count(*) filter (where l.is_bundle) as catalog_bundles
  from core.listing l
  left join (select distinct listing_id from core.offer_observation) o on o.listing_id = l.id
  where l.retailer = 'amazon'
  group by l.tenant_id
), bb as (
  select b.client_key, count(*) as bb_total,
         count(*) filter (where b.buybox_status = 'Brand Seller') as bb_brand,
         count(*) filter (where b.buybox_status = 'Amazon 1P') as bb_1p,
         count(*) filter (where b.buybox_status = '3P Confirmed') as bb_3p,
         count(*) filter (where b.buybox_status = 'Unknown/Not Harvested') as bb_unharvested,
         count(*) filter (where b.buybox_status = 'No Active Offer') as bb_no_offer,
         count(*) filter (where b.amz_leakage < 0) as amz_below_map,
         round(avg(b.amz_leakage) filter (where b.amz_leakage < 0), 2) as amz_avg_drift,
         count(*) filter (where b.wmt_checked_at is not null) as wmt_checked,
         count(*) filter (where b.wmt_price is not null) as wmt_priced,
         count(*) filter (where b.wmt_leakage < 0) as wmt_leaks,
         count(*) filter (where b.mf_checked_at is not null) as mf_checked,
         count(*) filter (where b.mf_price is not null) as mf_priced,
         count(*) filter (where b.mf_leakage < 0) as mf_leaks,
         round(avg(least(coalesce(b.wmt_leakage, 0), coalesce(b.mf_leakage, 0)))
               filter (where b.wmt_leakage < 0 or b.mf_leakage < 0), 2) as offamz_avg_leak,
         count(*) filter (where b.is_map_violation) as map_violation_skus,
         nullif(sum(b.reviews_count), 0) as bundle_reviews
  from core_read.canvas_retail_listings b
  group by b.client_key
), sp as (
  select s.client_key, count(*) as spec_checked,
         round(avg(s.amazon_completeness_pct)::numeric, 1) as spec_avg_amazon_pct,
         count(*) filter (where s.brand_site_found) as spec_brand_site_found,
         round(100.0 * count(*) filter (where s.brand_site_found) / nullif(count(*), 0), 1) as spec_brand_site_found_pct,
         round(avg(s.brand_site_completeness_pct) filter (where s.brand_site_found)::numeric, 1) as spec_avg_brand_site_pct,
         count(*) filter (where s.brand_site_found and s.brand_site_missing_fields ilike '%additionalProperty%')
           as spec_missing_additional_property
  from core_read._spec_latest s
  group by s.client_key
), mfx as (
  select f.client_key, count(distinct f.field) as spec_missing_field_types
  from core_read.canvas_spec_missing_fields f where f.source = 'amazon'
  group by f.client_key
), ai as (
  select c.client_key, count(*) as sim_total, count(distinct c.audit_run_id) as sim_runs,
         count(*) filter (where c.resolved_by_rule) as sim_resolved,
         count(*) filter (where c.brand_win_by_rule) as sim_wins,
         count(*) filter (where case when t.client_config->'ai_win_rule'->>'method' = 'winner_brand_family'
                                     then c.winner = 'Unclear' else c.outcome = 'unresolved' end) as sim_unclear,
         count(*) filter (where case when t.client_config->'ai_win_rule'->>'method' = 'winner_brand_family'
                                     then c.winner = 'Error' or c.winner is null
                                     else c.outcome = 'error' or c.call_status = 'error' end) as sim_errors,
         count(*) filter (where a.wrong_spec_flag or c.material_hallucination = 'confirmed') as sim_hallucinations,
         count(*) filter (where c.category = 'hallucinations') as sim_hallucination_risk,
         max(c.created_at) as sim_last_at
  -- Live answers plus, for a tenant whose ai_win_rule.include_archive is true, the run-1 archive answers
  -- (core_read._ai_archive_call), as the legacy sims_all does.
  from (select x.client_key, x.tenant_id, x.answer_id, x.audit_run_id, x.resolved_by_rule, x.brand_win_by_rule, x.winner,
               x.outcome, x.call_status, x.material_hallucination, x.category, x.created_at
        from core_read._ai_call x
        union all
        select x.client_key, x.tenant_id, x.answer_id, x.audit_run_id, x.resolved_by_rule, x.brand_win_by_rule, x.winner,
               x.outcome, x.call_status, x.material_hallucination, x.category, x.created_at
        from core_read._ai_archive_call x
        join core.tenant xt on xt.id = x.tenant_id
        where coalesce((xt.client_config->'ai_win_rule'->>'include_archive')::boolean, false)) c
  join core.tenant t on t.id = c.tenant_id
  join core.llm_answer a on a.id = c.answer_id
  group by c.client_key
), dv as (
  select d.client_key, count(distinct d.division) as division_count
  from core_read.canvas_divisions d group by d.client_key
)
select t.client_key,
       kr.audit_run_id as kpi_audit_run_id,
       kr.created_at as kpi_computed_at,
       kpi.j as kpi,
       coalesce(cat.catalog_skus, 0) as catalog_skus,
       coalesce(cat.catalog_bundles, 0) as catalog_bundles,
       coalesce(cat.seller_harvested, 0) as seller_harvested,
       round(100.0 * cat.seller_harvested / nullif(cat.catalog_skus, 0), 1) as seller_harvested_pct,
       coalesce(dv.division_count, 0) as division_count,
       coalesce(bb.bb_total, 0) as bb_total,
       coalesce(bb.bb_1p, 0) as bb_1p,
       coalesce(bb.bb_3p, 0) as bb_3p,
       coalesce(bb.bb_unharvested, 0) as bb_unharvested,
       coalesce(bb.bb_no_offer, 0) as bb_no_offer,
       round(100.0 * bb.bb_1p / nullif(bb.bb_total, 0), 1) as bb_1p_pct,
       round(100.0 * bb.bb_3p / nullif(bb.bb_total, 0), 1) as bb_3p_pct,
       round(100.0 * bb.bb_unharvested / nullif(bb.bb_total, 0), 1) as bb_unharvested_pct,
       round(100.0 * bb.bb_total / nullif(cat.catalog_skus, 0), 1) as active_offer_coverage_pct,
       coalesce(bb.amz_below_map, 0) as amz_below_map,
       bb.amz_avg_drift,
       coalesce(bb.wmt_checked, 0) as wmt_checked,
       coalesce(bb.wmt_priced, 0) as wmt_priced,
       coalesce(bb.wmt_leaks, 0) as wmt_leaks,
       case when mf.on then coalesce(bb.mf_checked, 0) end as mf_checked,
       case when mf.on then coalesce(bb.mf_priced, 0) end as mf_priced,
       case when mf.on then coalesce(bb.mf_leaks, 0) end as mf_leaks,
       bb.offamz_avg_leak,
       coalesce(bb.map_violation_skus, 0) as map_violation_skus,
       bb.bundle_reviews,
       coalesce(sp.spec_checked, 0) as spec_checked,
       sp.spec_avg_amazon_pct,
       coalesce(sp.spec_brand_site_found, 0) as spec_brand_site_found,
       sp.spec_brand_site_found_pct,
       sp.spec_avg_brand_site_pct,
       coalesce(sp.spec_missing_additional_property, 0) as spec_missing_additional_property,
       coalesce(mfx.spec_missing_field_types, 0) as spec_missing_field_types,
       coalesce(ai.sim_total, 0) as sim_total,
       coalesce(ai.sim_runs, 0) as sim_runs,
       coalesce(ai.sim_resolved, 0) as sim_resolved,
       coalesce(ai.sim_wins, 0) as sim_wins,
       round(100.0 * ai.sim_wins / nullif(ai.sim_resolved, 0), 1) as sim_win_pct,
       coalesce(ai.sim_unclear, 0) as sim_unclear,
       coalesce(ai.sim_errors, 0) as sim_errors,
       coalesce(ai.sim_hallucinations, 0) as sim_hallucinations,
       coalesce(ai.sim_hallucination_risk, 0) as sim_hallucination_risk,
       ai.sim_last_at,
       wk.category as weakest_category,
       wk.brand_win_pct as weakest_win_pct,
       wk.top_competitor as weakest_top_competitor,
       wk.top_competitor_pct as weakest_competitor_pct,
       wk.sov_gap_pts as weakest_sov_gap_pts,
       st.category as strongest_category,
       st.brand_win_pct as strongest_win_pct,
       st.brand_wins as strongest_wins,
       st.resolved as strongest_resolved,
       now() as served_at,
       coalesce(bb.bb_brand, 0) as bb_brand,
       round(100.0 * bb.bb_brand / nullif(bb.bb_total, 0), 1) as bb_brand_pct
from core.tenant t
cross join lateral (select coalesce((t.client_config->'data_sources'->>'musiciansfriend')::boolean, false) as on) mf
left join kr on kr.tenant_id = t.id
left join kpi on kpi.tenant_id = t.id
left join cat on cat.tenant_id = t.id
left join bb on bb.client_key = t.client_key
left join sp on sp.client_key = t.client_key
left join mfx on mfx.client_key = t.client_key
left join ai on ai.client_key = t.client_key
left join dv on dv.client_key = t.client_key
left join lateral (
  select c.category, c.brand_win_pct, c.top_competitor, c.top_competitor_pct, c.sov_gap_pts
  from core_read.canvas_ai_category c
  where c.client_key = t.client_key and c.resolved >= 10
  order by c.brand_win_pct limit 1) wk on true
left join lateral (
  select c.category, c.brand_win_pct, c.resolved, c.brand_wins
  from core_read.canvas_ai_category c
  where c.client_key = t.client_key and c.resolved >= 10
  order by c.brand_win_pct desc, c.resolved desc limit 1) st on true;
