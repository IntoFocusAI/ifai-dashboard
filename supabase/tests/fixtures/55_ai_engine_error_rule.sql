-- Production pieces the core_read AI views (20261209170400) need and the 2026-11-18 snapshot lacks:
-- command.ai_run_is_complete (the 97% rule, 20261207194510) as defined in production on 9 Dec 2026.
-- Production also grants select on command.ai_engine_error_marks to authenticated (its client_read row policy
-- still applies); core_read_ai.test.sql grants that inside its own transaction, because
-- client_isolation.test.sql treats every command table as Fender-only and does not expect client_key rows.
-- command.ai_engine_error_patterns is left out on purpose: production gives it a `using (true)` policy, which
-- catalog_guard.test.sql refuses for a command table, so core_read.canvas_ai_error_calls (which joins it) is in
-- its own migration, 20261209170410, not loaded here.
create or replace function command.ai_run_is_complete(p_client_key text, p_run_id uuid, p_run_state text,
  p_expected integer, p_answered integer)
returns boolean language sql stable set search_path to '' as $function$
  SELECT coalesce(p_run_state IN ('completed', 'partial') AND p_expected > 0
                  AND (p_answered - m.n) >= 0.97 * (p_expected - m.n), false)
    FROM (SELECT count(*)::integer AS n FROM command.ai_engine_error_marks k
           WHERE k.client_key = p_client_key AND k.audit_run_id = p_run_id) m
$function$;
-- Production still lets anon execute it (default grant); catalog_guard refuses that, so here only signed-in
-- users and the backend may. Worth the same revoke in production.
revoke all on function command.ai_run_is_complete(text, uuid, text, integer, integer) from public, anon;
grant execute on function command.ai_run_is_complete(text, uuid, text, integer, integer) to authenticated, service_role;
