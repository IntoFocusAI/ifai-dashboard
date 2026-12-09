-- Core migration Phase 5: schema core_read for the dashboard read views built on core.
--
-- Asked for by Brian Watson, 9 Dec 2026 (Phase 5 plan approved: "Deploy whatever workers you need").
-- ADDITIVE: creates an empty schema and its usage grants. No existing object changes.
-- Every core_read view will be security_invoker, so core's row-level security (can_read_organization per
-- tenant) decides which tenants' rows a signed-in user sees. Each view starts with client_key, then the
-- columns of the current canvas view under the brand-neutral (Ledlenser) names. The app does not read
-- core_read yet: it is not in the API's exposed schemas, and switching the app over is a later step.
--
-- Applied to prod 9 Dec 2026 15:20 UTC (version 20261209152017).
--
-- Undo: drop schema core_read;  (only while it is empty; later view migrations carry their own undo)

create schema if not exists core_read;
revoke all on schema core_read from public, anon;
grant usage on schema core_read to authenticated, service_role;
comment on schema core_read is
  'Core migration Phase 5: dashboard read views over core (security_invoker; client_key first; brand-neutral column names). docs/core-migration.md';
