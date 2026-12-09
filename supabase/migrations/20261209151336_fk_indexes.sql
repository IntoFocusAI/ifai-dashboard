-- Index every foreign key that had no covering index (66, found 9 Dec 2026 from pg_constraint).
--
-- Asked for by Brian Watson, 9 Dec 2026 ("Add indexes"; docs/core-migration.md, "Can be done now").
-- ADDITIVE: creates indexes only. No table, data, policy or grant changes. All tables are small
-- (largest about 28 MB), so the brief write lock each build takes is under a second.
-- core.content_snapshot is partitioned: one statement indexes every partition.
-- "if not exists" makes it safe to re-run.
--
-- Applied to prod 9 Dec 2026 15:13 UTC by Claude for Brian Watson (version 20261209151336). Check: the "foreign keys with no covering index" query in the PR returned 0 rows after applying.
-- Not in supabase/tests/load-order.txt: the local test structure lacks some prod-only tables (e.g. public.done_estimate_snapshots), and indexes change no tested behaviour.
--
-- Undo: drop index if exists <each index name below>;  (e.g. drop index if exists command.ai_engine_error_marks_pattern_key_fk_idx;)

create index if not exists ai_engine_error_marks_pattern_key_fk_idx on command.ai_engine_error_marks (pattern_key);
create index if not exists client_organizations_organization_id_fk_idx on command.client_organizations (organization_id);
create index if not exists fmic_ai_prompt_revisions_published_set_id_fk_idx on command.fmic_ai_prompt_revisions (published_set_id);
create index if not exists fmic_ai_prompt_set_members_revision_id_fk_idx on command.fmic_ai_prompt_set_members (revision_id);
create index if not exists fmic_brand_kpi_summary_audit_run_id_fk_idx on command.fmic_brand_kpi_summary (audit_run_id);
create index if not exists fmic_division_metrics_audit_run_id_fk_idx on command.fmic_division_metrics (audit_run_id);
create index if not exists fmic_retail_buybox_map_audit_run_id_fk_idx on command.fmic_retail_buybox_map (audit_run_id);
create index if not exists organization_memberships_user_id_fk_idx on command.organization_memberships (user_id);
create index if not exists price_match_results_observation_id_fk_idx on command.price_match_results (observation_id);
create index if not exists content_snapshot_reading_run_id_fk_idx on core.content_snapshot (reading_run_id);
create index if not exists member_scope_tenant_id_fk_idx on core.member_scope (tenant_id);
create index if not exists member_scope_user_id_fk_idx on core.member_scope (user_id);
create index if not exists brand_kpi_summary_audit_run_id_fk_idx on ledlenser.brand_kpi_summary (audit_run_id);
create index if not exists division_metrics_audit_run_id_fk_idx on ledlenser.division_metrics (audit_run_id);
create index if not exists retail_buybox_map_audit_run_id_fk_idx on ledlenser.retail_buybox_map (audit_run_id);
create index if not exists price_match_results_observation_id_fk_idx on ledlenser_private.price_match_results (observation_id);
create index if not exists crosswalk_tenant_id_fk_idx on migration.crosswalk (tenant_id);
create index if not exists audit_log_actor_user_id_fk_idx on public.audit_log (actor_user_id);
create index if not exists brand_tokens_winning_variant_id_fk_idx on public.brand_tokens (winning_variant_id);
create index if not exists departments_parent_department_id_fk_idx on public.departments (parent_department_id);
create index if not exists done_estimate_snapshots_captured_by_user_id_fk_idx on public.done_estimate_snapshots (captured_by_user_id);
create index if not exists done_estimate_snapshots_check_key_fk_idx on public.done_estimate_snapshots (check_key);
create index if not exists issue_set_asides_check_key_fk_idx on public.issue_set_asides (check_key);
create index if not exists issue_set_asides_reason_code_fk_idx on public.issue_set_asides (reason_code);
create index if not exists issue_set_asides_reopened_by_user_id_fk_idx on public.issue_set_asides (reopened_by_user_id);
create index if not exists issue_set_asides_set_by_user_id_fk_idx on public.issue_set_asides (set_by_user_id);
create index if not exists role_assignments_person_id_fk_idx on public.role_assignments (person_id);
create index if not exists role_assignments_role_seat_id_fk_idx on public.role_assignments (role_seat_id);
create index if not exists role_seats_department_id_fk_idx on public.role_seats (department_id);
create index if not exists set_aside_clients_organization_id_fk_idx on public.set_aside_clients (organization_id);
create index if not exists site_type_classifications_client_key_fk_idx on public.site_type_classifications (client_key);
create index if not exists site_type_overrides_client_key_fk_idx on public.site_type_overrides (client_key);
create index if not exists site_type_overrides_set_by_user_id_fk_idx on public.site_type_overrides (set_by_user_id);
create index if not exists variants_component_id_fk_idx on public.variants (component_id);
create index if not exists work_items_created_by_fk_idx on public.work_items (created_by);
create index if not exists work_items_owner_person_id_fk_idx on public.work_items (owner_person_id);
create index if not exists work_items_sponsor_person_id_fk_idx on public.work_items (sponsor_person_id);
create index if not exists work_items_updated_by_fk_idx on public.work_items (updated_by);
create index if not exists work_milestones_owner_person_id_fk_idx on public.work_milestones (owner_person_id);
create index if not exists action_item_client_id_fk_idx on sandbox.action_item (client_id);
create index if not exists action_item_listing_id_fk_idx on sandbox.action_item (listing_id);
create index if not exists action_item_registry_key_fk_idx on sandbox.action_item (registry_key);
create index if not exists ai_answer_ai_prompt_id_fk_idx on sandbox.ai_answer (ai_prompt_id);
create index if not exists ai_answer_client_id_fk_idx on sandbox.ai_answer (client_id);
create index if not exists ai_answer_reading_run_id_fk_idx on sandbox.ai_answer (reading_run_id);
create index if not exists ai_answer_winner_brand_id_fk_idx on sandbox.ai_answer (winner_brand_id);
create index if not exists client_organization_id_fk_idx on sandbox.client (organization_id);
create index if not exists client_seller_type_fk_idx on sandbox.client (seller_type);
create index if not exists estimate_client_id_fk_idx on sandbox.estimate (client_id);
create index if not exists estimate_registry_key_fk_idx on sandbox.estimate (registry_key);
create index if not exists estimate_input_client_id_fk_idx on sandbox.estimate_input (client_id);
create index if not exists listing_parent_listing_id_fk_idx on sandbox.listing (parent_listing_id);
create index if not exists listing_channel_price_client_id_fk_idx on sandbox.listing_channel_price (client_id);
create index if not exists listing_channel_price_reading_run_id_fk_idx on sandbox.listing_channel_price (reading_run_id);
create index if not exists listing_map_price_client_id_fk_idx on sandbox.listing_map_price (client_id);
create index if not exists listing_map_price_listing_id_fk_idx on sandbox.listing_map_price (listing_id);
create index if not exists listing_offer_reading_client_id_fk_idx on sandbox.listing_offer_reading (client_id);
create index if not exists listing_offer_reading_featured_offer_seller_id_fk_idx on sandbox.listing_offer_reading (featured_offer_seller_id);
create index if not exists listing_offer_reading_reading_run_id_fk_idx on sandbox.listing_offer_reading (reading_run_id);
create index if not exists metric_value_client_id_fk_idx on sandbox.metric_value (client_id);
create index if not exists metric_value_reading_run_id_fk_idx on sandbox.metric_value (reading_run_id);
create index if not exists metric_value_registry_key_fk_idx on sandbox.metric_value (registry_key);
create index if not exists reading_run_client_id_fk_idx on sandbox.reading_run (client_id);
create index if not exists seller_authorization_seller_id_fk_idx on sandbox.seller_authorization (seller_id);
create index if not exists spec_reading_client_id_fk_idx on sandbox.spec_reading (client_id);
create index if not exists spec_reading_reading_run_id_fk_idx on sandbox.spec_reading (reading_run_id);
