-- Current AI run views: each signed-in client reads only its own run again (PR 366, 7 Dec 2026).
--
-- STATUS: APPLIED to production 7 Dec 2026 at 19:57 UTC (history version 20261207195716; the file keeps
-- 20261207230000 so it sorts after the 7 Dec files on main). Approved by Brian Watson (it changes options on
-- two existing views), applied by agent (Claude, PR 366). Checked after applying: no view over client data
-- lacks security_invoker; Fender test login reads only 0cb59a7d, Ledlenser test login only 3bd9b38e, staff
-- both, anon refused. Test: supabase/tests/ai_current_run_isolation.test.sql.
--
-- What went wrong. 20261207194510_ai_current_run_by_capture_window rebuilt canvas_private.ai_current_run
-- and ledlenser_private.ai_current_run with CREATE OR REPLACE VIEW and no WITH clause. Postgres replaces a
-- view's options on CREATE OR REPLACE, so both views lost security_invoker = true, which the 1.6 lockdown
-- (20261123130100_client_data_lockdown, step 4) had set on every view over client data. They then ran
-- with their owner's rights, which skip row security, and have no client filter of their own. From
-- 19:45 to 19:57 UTC on 7 Dec a signed-in Fender member could read Ledlenser's current run row (id, call
-- counts, times) through ledlenser.canvas_ai_current_run, and a Ledlenser member Fender's through
-- public.canvas_ai_current_run. Anon was refused throughout. No answers or other client data were
-- exposed: these views return one run row.
--
-- Scan before applying (7 Dec): every view in command, canvas_private, ledlenser, ledlenser_private and
-- sandbox, and every view that reads them (recursively, the same set the lockdown used), checked for
-- security_invoker. Only these two lacked it; every other view still runs as the caller.
--
-- Fix: the lockdown's own pattern, no new helper. security_invoker = true again, so the reader's rights
-- apply and the existing client_read policies decide: command.fmic_audit_runs allows
-- command.can_read_client_key('fender'), ledlenser.audit_runs allows can_read_client_key('ledlenser').
-- Staff (command.is_intofocus_admin) pass both. The 97% rule (command.ai_run_is_complete) already runs
-- as the caller; a member sees all A-13 marks of their own client, which are the only marks that count
-- for their client's runs, and staff see all marks, so the current run is the same for everyone who may
-- read it. Grants are unchanged (authenticated has SELECT on both views; anon has none).
--
-- Any later CREATE OR REPLACE of these views must say WITH (security_invoker = true).
--
-- Undo (reopens the leak; only to restore the state of 7 Dec 19:45-19:57 UTC):
--   alter view canvas_private.ai_current_run reset (security_invoker);
--   alter view ledlenser_private.ai_current_run reset (security_invoker);
--
-- Check after applying (read only; must return no rows):
--   with recursive client_rel as (
--     select c.oid from pg_class c join pg_namespace n on n.oid = c.relnamespace
--      where n.nspname in ('command','ledlenser','sandbox','canvas_private','ledlenser_private')
--     union
--     select rw.ev_class from pg_depend d join pg_rewrite rw on rw.oid = d.objid
--       join client_rel cr on cr.oid = d.refobjid
--      where d.classid = 'pg_rewrite'::regclass and d.refclassid = 'pg_class'::regclass)
--   select c.oid::regclass from pg_class c
--    where c.relkind = 'v' and c.oid in (select oid from client_rel)
--      and c.relnamespace not in ('pg_catalog'::regnamespace, 'information_schema'::regnamespace)
--      and not coalesce('security_invoker=true' = any (c.reloptions), false);

begin;

alter view canvas_private.ai_current_run set (security_invoker = true);
alter view ledlenser_private.ai_current_run set (security_invoker = true);

commit;
