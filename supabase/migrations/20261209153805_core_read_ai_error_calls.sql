-- Core migration Phase 5, group "ai" (part 2 of 2): core_read.canvas_ai_error_calls, the calls A-13 marked as
-- engine errors (docs/core-migration.md, Phase 5). Apply after 20261209153801.
--
-- ADDITIVE ONLY. Creates one view in core_read. No existing object or row changes. Applied to prod 9 Dec 2026 15:38 UTC by Claude for Brian Watson (version 20261209153805).
--
-- GAP: engine error marks have no core table, so the view reads command.ai_engine_error_marks and
-- command.ai_engine_error_patterns (multi-client tables keyed by client_key) and joins core.tenant by client key,
-- instead of the client_key literal in public / ledlenser.canvas_ai_error_calls. The marks table's client_read
-- policy and core.tenant's RLS both limit the rows to the caller's clients.
-- In its own file because the local test structure has no command.ai_engine_error_patterns (production gives it
-- a `using (true)` policy, which supabase/tests/catalog_guard.test.sql refuses for a command table), so this
-- file is not in supabase/tests/load-order.txt.
--
-- Undo: drop view core_read.canvas_ai_error_calls;

begin;

create view core_read.canvas_ai_error_calls with (security_invoker = true) as
select t.client_key, m.simulation_id as id, m.audit_run_id, m.sim_id, m.engine, m.pattern_key, p.label,
       m.stored_at, m.marked_at
from command.ai_engine_error_marks m
join command.ai_engine_error_patterns p on p.pattern_key = m.pattern_key
join core.tenant t on t.client_key = m.client_key;

revoke all on core_read.canvas_ai_error_calls from public, anon;
grant select on core_read.canvas_ai_error_calls to authenticated, service_role;

commit;
