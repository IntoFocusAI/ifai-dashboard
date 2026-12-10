-- Core migration Phase 5, group "ai": the 18 AI-answer read views in core_read, built on core
-- (docs/core-migration.md, Phase 5). Each returns the rows of the current canvas view of the same name
-- (public.<view> for Fender, ledlenser.<view> for Ledlenser), client_key first, brand-neutral names.
--
-- ADDITIVE ONLY. Creates 5 helper views and 17 views in core_read (the 18th, canvas_ai_error_calls, is in
-- 20261209153805). No existing object or row changes.
-- Applied to prod 9 Dec 2026 15:38 UTC by Claude for Brian Watson (version 20261209153801).
--
-- Where the data comes from:
--   core.reading_run (source 'ai_audit')  the legacy audit run; its legacy id is the tail of legacy_run_key
--                                         ('<legacy table>:<id>'), other run columns are in detail
--   core.llm_answer / llm_run             one answer per legacy simulation; legacy columns with no native
--                                         core column are in detail (id, sim_id, category, prompt_*, probe_*,
--                                         call_status, winner, primary_brand, material_hallucination, ...).
--                                         outcome client_win is shown as brand_win; probe_brand_sku reads the
--                                         Fender column probe_fender_sku when that is the one stored
--   core.llm_citation                     citations (engine = the answer's engine)
--   core.remediation                      the latest note per answer (legacy remediation tables are empty)
--   core.tenant.client_config             per-client settings instead of literals in view SQL:
--                                           lead_brand_label         the client's name in share of voice
--                                           collector_version_pin    history counts only runs of this version
--                                                                    (absent: any version)
--                                           ai_history_extra_runs    legacy audit run ids always in history
--                                           ai_probe_models_in_scope models in scope when a run's metadata does
--                                                                    not say (absent: products with status
--                                                                    'Complete', i.e. the brand sheet)
--                                           ai_win_rule              {method: winner_brand_family | outcome,
--                                                                    include_archive}; used by
--                                                                    _ai_call.brand_win_by_rule for the rollups
--                                         The last three are written by 20261209154150 (waits for Brian Watson).
--   command.ai_engine_error_marks         GAP: no core table. canvas_ai_error_calls and the 97% completeness
--                                         rule (command.ai_run_is_complete) read it, joined by client_key.
--   probe facts                           GAP: command.fmic_ai_probe_facts / ledlenser.ai_probe_facts have no
--                                         core table and no client key, so verified_at is null and
--                                         verified_claim / verified_source_url come from the answer only.
--
-- Helper views (shared bases): core_read._ai_run, _ai_call, _ai_current_call, _ai_history_call, _ai_api_call.
-- Every view: security_invoker (core RLS decides the tenants), select for authenticated and service_role only.
--
-- Undo:
--   drop view core_read.canvas_ai_api_citations, core_read.canvas_ai_api_probes, core_read.canvas_ai_api_calls,
--     core_read._ai_api_call, core_read.canvas_ai_api_runs,
--     core_read.canvas_ai_history_citations_by_run, core_read.canvas_ai_history_probes,
--     core_read.canvas_ai_history_calls, core_read._ai_history_call, core_read.canvas_ai_history_runs,
--     core_read.canvas_ai_run_history, core_read.canvas_competitor_sov,
--     core_read.canvas_ai_engine, core_read.canvas_ai_category, core_read.canvas_ai_probe_coverage,
--     core_read.canvas_ai_citations, core_read.canvas_ai_probes, core_read.canvas_ai_simulations,
--     core_read._ai_current_call, core_read.canvas_ai_current_run, core_read._ai_call, core_read._ai_run;

begin;

-- ===== Helpers =====

-- Every AI audit run, with the legacy run columns.
create view core_read._ai_run with (security_invoker = true) as
select t.client_key,
       rr.tenant_id,
       rr.id as reading_run_id,
       case when rr.legacy_run_key ~ ':[0-9a-f-]{36}$' then right(rr.legacy_run_key, 36)::uuid else rr.id end
         as audit_run_id,
       rr.detail->>'run_kind' as run_kind,
       rr.detail->>'run_state' as run_state,
       rr.detail->>'collector_version' as collector_version,
       rr.detail->>'prompt_set_hash' as prompt_set_hash,
       rr.expected_count as expected_calls,
       (rr.detail->>'attempted_calls')::integer as attempted_calls,
       rr.rows_read as answered_calls,
       (rr.detail->>'error_calls')::integer as error_calls,
       (rr.detail->>'is_published')::boolean as is_published,
       (rr.detail->>'published_at')::timestamptz as published_at,
       rr.started_at,
       rr.finished_at as completed_at,
       rr.detail->'metadata' as metadata
from core.reading_run rr
join core.tenant t on t.id = rr.tenant_id
where rr.source = 'ai_audit';

-- Every AI answer, with the legacy simulation columns and its run's state.
create view core_read._ai_call with (security_invoker = true) as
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
         else a.outcome in ('client_win', 'competitor_win') end as resolved_by_rule
from core.llm_answer a
join core.llm_run lr on lr.id = a.llm_run_id
join core_read._ai_run r on r.reading_run_id = lr.reading_run_id
join core.tenant t on t.id = a.tenant_id
left join core.prompt_revision pv on pv.id = a.prompt_revision_id
left join core.competitor_brand cb on cb.id = a.winner_brand_id
left join lateral (select m.note from core.remediation m where m.answer_id = a.id
                   order by m.created_at desc limit 1) rem on true;

-- ===== Current run =====

-- Each client's latest published AI run that passes the 97% completeness rule.
create view core_read.canvas_ai_current_run with (security_invoker = true) as
select distinct on (r.tenant_id)
       r.client_key, r.audit_run_id, r.run_state, r.collector_version, r.prompt_set_hash, r.expected_calls,
       r.attempted_calls, r.answered_calls, r.error_calls, r.started_at, r.completed_at, r.published_at,
       r.expected_calls - r.answered_calls as missing_calls
from core_read._ai_run r
where r.is_published and r.run_kind = 'ai_simulation'
  and command.ai_run_is_complete(r.client_key, r.audit_run_id, r.run_state, r.expected_calls, r.answered_calls)
order by r.tenant_id, r.started_at desc, r.audit_run_id desc;

create view core_read._ai_current_call with (security_invoker = true) as
select c.*
from core_read._ai_call c
join core_read.canvas_ai_current_run cr on cr.client_key = c.client_key and cr.audit_run_id = c.audit_run_id;

create view core_read.canvas_ai_simulations with (security_invoker = true) as
select client_key, id, audit_run_id, 'current_run'::text as source_table, sim_id, engine, repeat_no, category,
       prompt_text as prompt, winner, outcome in ('brand_win', 'competitor_win') as is_resolved,
       material_hallucination = 'confirmed' as hallucination_flag, root_cause, remediation_text as remediation_patch,
       answer_text, citation_urls, created_at, prompt_key, prompt_kind, model, call_status, outcome, primary_brand,
       material_hallucination, hallucination_evidence, attempt_no, error_message, run_state, published_at
from core_read._ai_current_call;

create view core_read.canvas_ai_probes with (security_invoker = true) as
select client_key, audit_run_id, sim_id, prompt_key, prompt_text as prompt, engine, model, call_status,
       material_hallucination, hallucination_evidence, root_cause, remediation_text,
       probe_expected_value as verified_claim, probe_source_url as verified_source_url,
       null::timestamptz as verified_at, answer_text, created_at, probe_asin, probe_asins, probe_brand_sku,
       probe_category, probe_series, probe_spec_field, probe_expected_value, probe_source_url, probe_amazon_value,
       probe_is_anchor
from core_read._ai_current_call
where prompt_kind = 'probe';

create view core_read.canvas_ai_citations with (security_invoker = true) as
select s.client_key, s.audit_run_id, s.sim_id, s.id as simulation_id, s.prompt_key, s.prompt_kind, s.category,
       s.engine, ci.position, ci.url, ci.domain, ci.title
from core.llm_citation ci
join core_read._ai_current_call s on s.answer_id = ci.answer_id;

-- Fact-check coverage per run (every run, not only the current one).
create view core_read.canvas_ai_probe_coverage with (security_invoker = true) as
with s as (
  select s.client_key, s.id, s.audit_run_id, coalesce(s.probe_category, s.category) as category, s.engine,
         s.probe_source_url, s.probe_brand_sku, s.prompt_key, s.probe_asin, s.probe_asins, s.material_hallucination,
         (r.metadata->'probe_rotation'->>'cycle_no')::integer as cycle_no,
         coalesce((r.metadata->'probe_rotation'->>'in_scope_models')::integer,
                  (t.client_config->>'ai_probe_models_in_scope')::integer,
                  (select count(*)::integer from core.product p where p.tenant_id = t.id and p.status = 'Complete'))
           as models_in_scope
  from core_read._ai_call s
  join core_read._ai_run r on r.reading_run_id = s.reading_run_id
  join core.tenant t on t.id = s.tenant_id
  where s.prompt_kind = 'probe'
)
select s.client_key, s.audit_run_id, s.cycle_no, s.category, s.engine, s.models_in_scope,
       count(distinct coalesce(s.probe_source_url, s.probe_brand_sku, s.prompt_key)) as models_checked,
       count(distinct coalesce(a.asin, s.probe_asin, s.prompt_key)) as asins_covered,
       count(distinct s.id) filter (where s.material_hallucination = 'confirmed') as wrong_answers
from s
left join lateral unnest(s.probe_asins) a(asin) on true
group by s.client_key, s.audit_run_id, s.cycle_no, s.category, s.engine, s.models_in_scope;

create view core_read.canvas_ai_category with (security_invoker = true) as
with s as (
  select * from core_read._ai_current_call where prompt_kind = 'commercial'
), r as (
  select * from s where outcome in ('brand_win', 'competitor_win')
), c as (
  select client_key, category, count(*) as resolved,
         count(*) filter (where outcome = 'brand_win' and material_hallucination is distinct from 'confirmed') as brand_wins
  from r group by client_key, category
), comp as (
  select distinct on (client_key, category) client_key, category, primary_brand as top_competitor,
         count(*) as top_competitor_wins
  from r where outcome = 'competitor_win'
  group by client_key, category, primary_brand
  order by client_key, category, count(*) desc, primary_brand
), a as (
  select client_key, category, count(*) as total_sims,
         count(*) filter (where outcome = 'unresolved') as unclear,
         count(*) filter (where outcome = 'error') as errors,
         count(*) filter (where material_hallucination = 'confirmed') as hallucinations
  from s group by client_key, category
)
select a.client_key, a.category, a.total_sims, coalesce(c.resolved, 0) as resolved,
       coalesce(c.brand_wins, 0) as brand_wins,
       round(100.0 * c.brand_wins / nullif(c.resolved, 0), 1) as brand_win_pct,
       comp.top_competitor, coalesce(comp.top_competitor_wins, 0) as top_competitor_wins,
       round(100.0 * comp.top_competitor_wins / nullif(c.resolved, 0), 1) as top_competitor_pct,
       round(100.0 * (coalesce(c.brand_wins, 0) - coalesce(comp.top_competitor_wins, 0)) / nullif(c.resolved, 0), 1)
         as sov_gap_pts,
       a.unclear, a.errors, a.hallucinations
from a
left join c on c.client_key = a.client_key and c.category = a.category
left join comp on comp.client_key = a.client_key and comp.category = a.category;

create view core_read.canvas_ai_engine with (security_invoker = true) as
select client_key, coalesce(engine, 'unknown') as engine,
       count(*) filter (where prompt_kind = 'commercial') as total_sims,
       count(*) filter (where prompt_kind = 'commercial' and outcome in ('brand_win', 'competitor_win')) as resolved,
       count(*) filter (where prompt_kind = 'commercial' and outcome = 'brand_win'
                          and material_hallucination is distinct from 'confirmed') as brand_wins,
       round(100.0 * count(*) filter (where prompt_kind = 'commercial' and outcome = 'brand_win'
                                        and material_hallucination is distinct from 'confirmed')
             / nullif(count(*) filter (where prompt_kind = 'commercial' and outcome in ('brand_win', 'competitor_win')), 0), 1)
         as brand_win_pct,
       count(*) filter (where material_hallucination = 'confirmed') as hallucinations
from core_read._ai_current_call
group by client_key, coalesce(engine, 'unknown');

-- Share of voice: the client's wins appear under its lead_brand_label.
create view core_read.canvas_competitor_sov with (security_invoker = true) as
with r as (
  select c.client_key, c.category,
         case when c.outcome = 'brand_win' then t.client_config->>'lead_brand_label' else c.primary_brand end as winner
  from core_read._ai_current_call c
  join core.tenant t on t.id = c.tenant_id
  where c.prompt_kind = 'commercial' and c.outcome in ('brand_win', 'competitor_win')
), g as (
  select client_key, coalesce(category, 'all') as category, winner as competitor, count(*) as wins
  from r group by grouping sets ((client_key, category, winner), (client_key, winner))
), tot as (
  select client_key, coalesce(category, 'all') as category, count(*) as resolved
  from r group by grouping sets ((client_key, category), (client_key))
)
select g.client_key, g.category, g.competitor, g.wins, tot.resolved as category_resolved,
       round(100.0 * g.wins / nullif(tot.resolved, 0), 1) as sov_pct
from g join tot on tot.client_key = g.client_key and tot.category = g.category;

-- canvas_ai_error_calls is in 20261209153805 (it joins command.ai_engine_error_patterns).

-- ===== History =====

create view core_read.canvas_ai_run_history with (security_invoker = true) as
select client_key, audit_run_id, run_kind, run_state, collector_version, prompt_set_hash, expected_calls,
       attempted_calls, answered_calls, error_calls, is_published, published_at, started_at, completed_at
from core_read._ai_run
where run_kind = 'ai_simulation';

-- Runs that count in history: published, complete, every call attempted, no backfilled or unverified answer,
-- of the client's pinned collector version when it has one; plus the client's listed extra runs.
create view core_read.canvas_ai_history_runs with (security_invoker = true) as
select r.client_key, r.audit_run_id, r.run_kind, r.run_state, r.collector_version, r.prompt_set_hash,
       r.expected_calls, n.attempted as attempted_calls, n.answered as answered_calls, n.errors as error_calls,
       r.is_published, r.published_at, r.started_at, r.completed_at, r.expected_calls - n.answered as missing_calls
from core_read._ai_run r
join core.tenant t on t.id = r.tenant_id
join lateral (select count(*)::integer as attempted,
                     count(*) filter (where c.call_status = 'answered')::integer as answered,
                     count(*) filter (where c.call_status = 'error')::integer as errors
              from core_read._ai_call c where c.reading_run_id = r.reading_run_id) n on true
where r.run_kind = 'ai_simulation'
  and ((r.is_published and r.run_state in ('completed', 'partial') and r.prompt_set_hash is not null
        and (t.client_config->>'collector_version_pin' is null
             or r.collector_version = t.client_config->>'collector_version_pin')
        and r.expected_calls is not null and r.attempted_calls = r.expected_calls and r.published_at is not null
        and not exists (select 1 from core_read._ai_call c where c.reading_run_id = r.reading_run_id
                          and (c.record_origin = 'historical_backfill' or c.material_hallucination = 'historical_unverified')))
       or r.audit_run_id::text in (select jsonb_array_elements_text(
                                     coalesce(t.client_config->'ai_history_extra_runs', '[]'::jsonb))));

create view core_read._ai_history_call with (security_invoker = true) as
select c.*
from core_read._ai_call c
join core_read.canvas_ai_history_runs h on h.client_key = c.client_key and h.audit_run_id = c.audit_run_id
join core.tenant t on t.id = c.tenant_id
where c.audit_run_id::text in (select jsonb_array_elements_text(coalesce(t.client_config->'ai_history_extra_runs', '[]'::jsonb)))
   or (c.record_origin is distinct from 'historical_backfill'
       and c.material_hallucination is distinct from 'historical_unverified');

create view core_read.canvas_ai_history_calls with (security_invoker = true) as
select client_key, id, audit_run_id, 'history_run'::text as source_table, sim_id, engine, repeat_no, category,
       prompt_text as prompt, winner, outcome in ('brand_win', 'competitor_win') as is_resolved,
       material_hallucination = 'confirmed' as hallucination_flag, root_cause, remediation_text as remediation_patch,
       answer_text, citation_urls, created_at, prompt_key, prompt_kind, model, call_status, outcome, primary_brand,
       material_hallucination, hallucination_evidence, attempt_no, error_message, run_state, published_at
from core_read._ai_history_call;

create view core_read.canvas_ai_history_probes with (security_invoker = true) as
select client_key, audit_run_id, sim_id, prompt_key, prompt_text as prompt, engine, model, call_status,
       material_hallucination, hallucination_evidence, root_cause, remediation_text,
       probe_expected_value as verified_claim, probe_source_url as verified_source_url,
       null::timestamptz as verified_at, answer_text, created_at, probe_asin, probe_asins, probe_brand_sku,
       probe_category, probe_series, probe_spec_field, probe_expected_value, probe_source_url, probe_amazon_value,
       probe_is_anchor
from core_read._ai_history_call
where prompt_kind = 'probe';

create view core_read.canvas_ai_history_citations_by_run with (security_invoker = true) as
select s.client_key, s.audit_run_id, s.sim_id, s.id as simulation_id, s.prompt_key, s.prompt_kind, s.category,
       s.engine, ci.position, ci.url, ci.domain, ci.title
from core.llm_citation ci
join core_read._ai_history_call s on s.answer_id = ci.answer_id;

-- ===== API engines =====

create view core_read.canvas_ai_api_runs with (security_invoker = true) as
with api_calls as (
  select c.client_key, c.reading_run_id, c.engine, c.call_status, c.repeat_no, c.prompt_key, c.prompt_text,
         coalesce(c.prompt_key, '') || coalesce(c.prompt_text, '') as question
  from core_read._ai_call c
  where c.engine in ('openai_api', 'gemini_api', 'claude_api', 'grok_api', 'crescent_api')
    and c.record_origin is distinct from 'historical_backfill'
    and c.material_hallucination is distinct from 'historical_unverified'
), battery_questions as (
  select distinct b.client_key, b.prompt_key, b.prompt_text
  from core_read._ai_call b
  join core_read.canvas_ai_history_runs h on h.client_key = b.client_key and h.audit_run_id = b.audit_run_id
  where b.prompt_key is not null
), per_run as (
  select c.client_key, c.reading_run_id, count(*)::integer as attempted,
         count(*) filter (where c.call_status = 'answered')::integer as answered,
         count(*) filter (where c.call_status = 'error')::integer as errors,
         count(distinct c.question)::integer as questions_asked,
         count(distinct c.question) filter (where bq.prompt_key is not null)::integer as questions_matched,
         array_agg(distinct c.engine order by c.engine) as engines,
         max(c.repeat_no) as repeats
  from api_calls c
  left join battery_questions bq on bq.client_key = c.client_key and bq.prompt_key = c.prompt_key
                                and bq.prompt_text = c.prompt_text
  group by c.client_key, c.reading_run_id
), judged as (
  select r.client_key, r.audit_run_id, r.run_kind, r.run_state, r.collector_version, r.prompt_set_hash,
         r.expected_calls, p.attempted as attempted_calls, p.answered as answered_calls, p.errors as error_calls,
         r.is_published, r.published_at, r.started_at, r.completed_at, p.engines, p.repeats, p.questions_asked,
         p.questions_matched,
         p.questions_asked > 0 and p.questions_matched = p.questions_asked
           or exists (select 1 from core_read.canvas_ai_history_runs h
                      where h.client_key = r.client_key and r.prompt_set_hash is not null
                        and h.prompt_set_hash = r.prompt_set_hash) as question_set_match
  from per_run p
  join core_read._ai_run r on r.reading_run_id = p.reading_run_id
)
select client_key, audit_run_id, run_kind, run_state, collector_version, prompt_set_hash, expected_calls,
       attempted_calls, answered_calls, error_calls, is_published, published_at, started_at, completed_at,
       expected_calls - answered_calls as missing_calls, 'api'::text as engine_group, engines, repeats,
       questions_asked, questions_matched, question_set_match,
       run_state in ('completed', 'partial') and question_set_match and answered_calls > 0 as counted
from judged;

create view core_read._ai_api_call with (security_invoker = true) as
select c.*
from core_read._ai_call c
join core_read.canvas_ai_api_runs r on r.client_key = c.client_key and r.audit_run_id = c.audit_run_id and r.counted
where c.engine in ('openai_api', 'gemini_api', 'claude_api', 'grok_api', 'crescent_api')
  and c.record_origin is distinct from 'historical_backfill'
  and c.material_hallucination is distinct from 'historical_unverified';

create view core_read.canvas_ai_api_calls with (security_invoker = true) as
select client_key, id, audit_run_id, 'api_run'::text as source_table, sim_id, engine, repeat_no, category,
       prompt_text as prompt, winner, outcome in ('brand_win', 'competitor_win') as is_resolved,
       material_hallucination = 'confirmed' as hallucination_flag, root_cause, remediation_text as remediation_patch,
       answer_text, citation_urls, created_at, prompt_key, prompt_kind, model, call_status, outcome, primary_brand,
       material_hallucination, hallucination_evidence, attempt_no, error_message, run_state, published_at,
       'api'::text as engine_group
from core_read._ai_api_call;

create view core_read.canvas_ai_api_probes with (security_invoker = true) as
select client_key, audit_run_id, sim_id, prompt_key, prompt_text as prompt, engine, model, call_status,
       material_hallucination, hallucination_evidence, root_cause, remediation_text,
       probe_expected_value as verified_claim, probe_source_url as verified_source_url,
       null::timestamptz as verified_at, answer_text, created_at, probe_asin, probe_asins, probe_brand_sku,
       probe_category, probe_series, probe_spec_field, probe_expected_value, probe_source_url, probe_amazon_value,
       probe_is_anchor, 'api'::text as engine_group
from core_read._ai_api_call
where prompt_kind = 'probe';

create view core_read.canvas_ai_api_citations with (security_invoker = true) as
select s.client_key, s.audit_run_id, s.sim_id, s.id as simulation_id, s.prompt_key, s.prompt_kind, s.category,
       s.engine, ci.position, ci.url, ci.domain, ci.title, 'api'::text as engine_group
from core.llm_citation ci
join core_read._ai_api_call s on s.answer_id = ci.answer_id;

-- ===== Grants =====
do $$
declare v text;
begin
  foreach v in array array['_ai_run', '_ai_call', 'canvas_ai_current_run', '_ai_current_call', 'canvas_ai_simulations',
      'canvas_ai_probes', 'canvas_ai_citations', 'canvas_ai_probe_coverage', 'canvas_ai_category', 'canvas_ai_engine',
      'canvas_competitor_sov', 'canvas_ai_run_history', 'canvas_ai_history_runs',
      '_ai_history_call', 'canvas_ai_history_calls', 'canvas_ai_history_probes', 'canvas_ai_history_citations_by_run',
      'canvas_ai_api_runs', '_ai_api_call', 'canvas_ai_api_calls', 'canvas_ai_api_probes', 'canvas_ai_api_citations'] loop
    execute format('revoke all on core_read.%I from public, anon', v);
    execute format('grant select on core_read.%I to authenticated, service_role', v);
  end loop;
end $$;

comment on view core_read._ai_call is
  'Core Phase 5 helper: every AI answer with the legacy simulation columns (brand-neutral) and brand_win_by_rule / resolved_by_rule from core.tenant.client_config ai_win_rule.';

commit;
