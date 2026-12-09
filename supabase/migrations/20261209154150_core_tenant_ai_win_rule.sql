-- Core migration Phase 5, group "ai": per-client AI settings in core.tenant.client_config, so the core_read AI
-- views (20261209153801) need no client names, run ids or version strings in their SQL.
--
-- Decided by Brian Watson, 9 Dec 2026: each client keeps its own AI-win rule, as a tenant setting, not view code.
--
-- DATA CHANGE to existing rows (core.tenant.client_config of fender and ledlenser): approved by Brian Watson ("1. Yes", 9 Dec 2026);
-- applied to prod 9 Dec 2026 15:41 UTC by Claude (version 20261209154150). No table, view or permission changes. Re-runnable (jsonb merge).
--
-- Keys added (existing keys are kept; collector_version_pin and lead_brand_label are already there):
--   ai_win_rule               which answers count as the client's win in the AI rollups
--                             (core_read._ai_call.brand_win_by_rule / resolved_by_rule):
--                               method 'winner_brand_family'  the answer's winner is a brand in the client's
--                                                             family (core.competitor_brand.is_client_brand,
--                                                             through llm_answer.winner_brand_id); resolved =
--                                                             a winner other than Error / Unclear
--                               method 'outcome'              the recorded outcome is client_win; resolved =
--                                                             client_win or competitor_win
--                               include_archive               whether the run-1 archive counts. NOTE: the Fender
--                                                             run-1 archive (command.fmic_ai_simulations_run1_archive,
--                                                             1,967 rows not in the live table) is NOT in core yet,
--                                                             so this flag has no rows to act on until it is copied.
--   ai_history_extra_runs     legacy audit run ids that are always in history even when they fail the history
--                             rules (today written into canvas_private.ai_history_runs / ai_history_calls)
--   ai_probe_models_in_scope  models in scope for fact-check coverage when a run's metadata does not say
--                             (today 180 written into public.canvas_ai_probe_coverage). Absent: the count of
--                             the client's products with status 'Complete' (Ledlenser's brand sheet rule).
--
-- Fender:    winner_brand_family with the archive (public.canvas_metrics / canvas_private.sims_all today);
--            the two forced history runs; 180 models in scope.
-- Ledlenser: outcome, no archive (ledlenser.canvas_metrics today); no extra runs; brand sheet count.
--
-- Check after applying:
--   select client_key, client_config->'ai_win_rule', client_config->'ai_history_extra_runs',
--          client_config->'ai_probe_models_in_scope', client_config->'collector_version_pin'
--   from core.tenant order by 1;
--
-- Undo:
--   update core.tenant set client_config = client_config - 'ai_win_rule' - 'ai_history_extra_runs'
--     - 'ai_probe_models_in_scope', updated_at = now() where client_key in ('fender', 'ledlenser');

begin;

update core.tenant t
   set client_config = t.client_config || v.settings, updated_at = now()
  from (values
    ('fender', '{"ai_win_rule": {"method": "winner_brand_family", "include_archive": true},
                 "ai_history_extra_runs": ["7c3e9f52-4b1a-4d8e-9a6f-2e5d81b0c4a7", "e775ee16-ec5b-45b0-8918-579181b44aff"],
                 "ai_probe_models_in_scope": 180}'::jsonb),
    ('ledlenser', '{"ai_win_rule": {"method": "outcome", "include_archive": false},
                    "ai_history_extra_runs": []}'::jsonb)
  ) as v (client_key, settings)
 where t.client_key = v.client_key;

commit;
