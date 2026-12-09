-- Core migration Phase 5, group "rollup": the mixed rollup read views in core_read (docs/core-migration.md,
-- Phase 5). Each returns the rows of the current canvas view of the same name (public.<view> for Fender,
-- ledlenser.<view> for Ledlenser), client_key first, brand-neutral names.
--
-- ADDITIVE ONLY. Creates 1 helper view and 5 views in core_read. No existing object or row changes.
-- Applied to prod 9 Dec 2026 15:50 UTC by Claude for Brian Watson (version 20261209155018).
--
--   core_read.canvas_metrics          <- canvas_metrics (one row per tenant). Built on the other core_read views:
--                                        catalog = core.listing (Amazon); Buy Box and MAP = canvas_retail_listings;
--                                        spec = _spec_latest and canvas_spec_missing_fields; AI = _ai_call (every
--                                        run); weakest / strongest category = canvas_ai_category.
--                                        Fender's mf_* columns are kept, null for a tenant whose
--                                        client_config.data_sources.musiciansfriend is not true. Ledlenser's
--                                        bb_brand / bb_brand_pct are kept for every tenant.
--   core_read.canvas_freshness        <- canvas_freshness
--   core_read.canvas_divisions        <- canvas_divisions (the latest division-metrics run)
--   core_read.canvas_issue_set_asides <- public.canvas_issue_set_asides (thin: already multi-client)
--   core_read.canvas_site_types       <- public.canvas_site_types (thin: already multi-client)
--   Not built: public.canvas_set_aside_reasons is a global lookup with no client in it; it stays in public.
--
-- AI headline counts (sim_resolved, sim_wins, sim_win_pct, sim_unclear, sim_errors) follow the client's
-- client_config.ai_win_rule (20261209154150), through _ai_call.brand_win_by_rule / resolved_by_rule:
--   winner_brand_family  unclear = winner 'Unclear'; error = winner 'Error' or no winner
--   outcome              unclear = outcome 'unresolved'; error = outcome or call status 'error'
-- A wrong-spec answer is one flagged wrong (Fender's legacy hallucination_flag) or with a confirmed material
-- hallucination (Ledlenser's rule); both definitions give today's counts for both clients.
-- The Fender run-1 archive (include_archive) is not in core, so its 1,967 answers are not counted.
--
-- Read from legacy because core has no table for it (gaps; each branch is matched to its tenant by
-- core.tenant.legacy_schema, so no client key is written here):
--   brand KPI summary   command.fmic_brand_kpi_summary, ledlenser.brand_kpi_summary (helper _legacy_kpi)
--   division metrics    command.fmic_division_metrics, ledlenser.division_metrics
--   job state           command.fmic_job_state, ledlenser.job_state (job keys and cursors have no core home)
-- Set-aside and site-type rows are keyed by the set-aside key ("fmic" for Fender); client_config.set_aside_key
-- maps them to the tenant.
--
-- Every view: security_invoker (core RLS and the legacy tables' own RLS decide the tenants), select for
-- authenticated and service_role only.
--
-- Undo:
--   drop view core_read.canvas_metrics, core_read.canvas_freshness, core_read.canvas_divisions,
--     core_read._legacy_kpi, core_read.canvas_site_types, core_read.canvas_issue_set_asides;

begin;

-- ===== Helper: brand KPI summary rows (gap: no core table) =====
create view core_read._legacy_kpi with (security_invoker = true) as
select t.id as tenant_id, t.client_key, k.audit_run_id, k.metric_id, k.metric_value, k.created_at
from command.fmic_brand_kpi_summary k join core.tenant t on t.legacy_schema = 'command'
union all
select t.id, t.client_key, k.audit_run_id, k.metric_id, k.metric_value, k.created_at
from ledlenser.brand_kpi_summary k join core.tenant t on t.legacy_schema = 'ledlenser';

-- ===== canvas_divisions: each division of the latest division-metrics run (gap: no core table) =====
create view core_read.canvas_divisions with (security_invoker = true) as
with d as (
  select t.client_key, m.audit_run_id, m.division, m.monitored_skus, m.buybox_pct, m.splinter_bundles,
         m.schema_sync_pct, m.primary_threat, m.strategic_action, m.created_at
  from command.fmic_division_metrics m join core.tenant t on t.legacy_schema = 'command'
  union all
  select t.client_key, m.audit_run_id, m.division, m.monitored_skus, m.buybox_pct, m.splinter_bundles,
         m.schema_sync_pct, m.primary_threat, m.strategic_action, m.created_at
  from ledlenser.division_metrics m join core.tenant t on t.legacy_schema = 'ledlenser'
), latest_run as (
  select distinct on (client_key) client_key, audit_run_id from d order by client_key, created_at desc
)
select distinct on (d.client_key, d.division)
       d.client_key, d.division, d.monitored_skus, d.buybox_pct, d.splinter_bundles, d.schema_sync_pct,
       d.primary_threat, d.strategic_action, d.created_at
from d
join latest_run r on r.client_key = d.client_key and r.audit_run_id = d.audit_run_id
order by d.client_key, d.division, d.created_at desc;

-- ===== canvas_freshness: job state (gap), KPI recompute (gap) and the current AI run (core) =====
create view core_read.canvas_freshness with (security_invoker = true) as
select t.client_key, j.job_key, j.last_run_at, j.cursor_offset, j.updated_at
from command.fmic_job_state j join core.tenant t on t.legacy_schema = 'command'
union all
select t.client_key, j.job_key, j.last_run_at, j.cursor_offset, j.updated_at
from ledlenser.job_state j join core.tenant t on t.legacy_schema = 'ledlenser'
union all
select t.client_key, 'kpi_recompute'::varchar, max(k.created_at), null::integer, max(k.created_at)
from core.tenant t left join core_read._legacy_kpi k on k.tenant_id = t.id
group by t.client_key
union all
select c.client_key, 'ai_simulations'::varchar, c.completed_at, null::integer, c.published_at
from core_read.canvas_ai_current_run c;

-- ===== canvas_metrics: one row per tenant =====
create view core_read.canvas_metrics with (security_invoker = true) as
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
  from core_read._ai_call c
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

-- ===== Set-asides and site types: thin views over the multi-client public views =====
-- The public views are keyed by the set-aside key ("fmic" for Fender); client_config.set_aside_key maps it.
create view core_read.canvas_issue_set_asides with (security_invoker = true) as
select t.client_key, s.id, s.check_key, s.check_label, s.entity_type, s.entity_key, s.entity_label, s.status,
       s.reason_code, s.reason_label, s.note, s.set_by_name, s.set_at, s.reopened_by_name, s.reopened_at,
       s.reopen_note, s.updated_at, s.outcome
from public.canvas_issue_set_asides s
join core.tenant t on coalesce(t.client_config->>'set_aside_key', t.client_key) = s.client_key;

create view core_read.canvas_site_types with (security_invoker = true) as
select t.client_key, s.domain, s.site_type, s.source, s.confidence, s.model, s.classified_at, s.needs_review
from public.canvas_site_types s
join core.tenant t on coalesce(t.client_config->>'set_aside_key', t.client_key) = s.client_key;

-- ===== Grants =====
do $$
declare v text;
begin
  foreach v in array array['_legacy_kpi', 'canvas_divisions', 'canvas_freshness', 'canvas_metrics',
      'canvas_issue_set_asides', 'canvas_site_types'] loop
    execute format('revoke all on core_read.%I from public, anon', v);
    execute format('grant select on core_read.%I to authenticated, service_role', v);
  end loop;
end $$;

comment on view core_read.canvas_metrics is
  'Core Phase 5: dashboard headline metrics, one row per tenant. AI headline counts follow client_config.ai_win_rule. Gaps: KPI summary and division metrics read from legacy tables.';
comment on view core_read.canvas_freshness is
  'Core Phase 5: collector last-run times. Gap: job state and KPI recompute read from legacy tables; ai_simulations from the core current run.';

commit;
