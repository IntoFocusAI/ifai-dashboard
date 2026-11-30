-- X-16 isolation test logins: one single-client account per role the tests need.
--
-- Brian Magazu's condition for X-16 (Slack DM, 30 Nov 2026,
-- https://intofocusai.slack.com/archives/D0BTDQQDVJB/p1796052596350539): a browser test that each
-- client's login sees no other client's domains, ASINs or prompts (with a staff client switch and
-- the exports), and a test that an Org Lead cannot list or invite another org's users. The tests
-- are e2e/client-isolation.spec.ts. The review-bot cannot run them: it is on every client.
--
-- APPLIED to production 30 Nov 2026 by Brian Watson (SQL editor); check query returned the three rows below.
--
-- ADDITIVE (data only): membership rows for three test accounts. No table, policy, function or
-- grant changes. It is a permissions grant, so Brian Watson applies it.
--
--   isolation-fender@intofocus.ai        Org User (org_viewer) on Fender only
--   isolation-ledlenser@intofocus.ai     Org User (org_viewer) on Ledlenser only
--   isolation-fender-lead@intofocus.ai   Org Lead (org_admin) on Fender only
--
-- None is staff: no row on the platform organization intofocus-ai. The staff switch test signs in
-- with an existing staff login set locally (IFAI_STAFF_EMAIL / IFAI_STAFF_PASSWORD); no staff
-- password is stored for agents.
--
-- Before applying: create the three auth users in Supabase (Authentication > Users > Add user >
-- Create new user, Auto Confirm on). The inserts are no-ops until those users exist and are safe
-- to re-run. Passwords never go in the repo: they live in the password manager and the Claude
-- cloud environment as IFAI_ISO_FENDER_EMAIL, IFAI_ISO_LEDLENSER_EMAIL, IFAI_ISO_FENDER_LEAD_EMAIL
-- and one shared IFAI_ISO_PASSWORD.
--
-- Check after applying:
--   select u.email, o.slug, m.role, m.status from command.organization_memberships m
--     join command.organizations o on o.id = m.organization_id
--     join auth.users u on u.id = m.user_id
--    where lower(u.email) like 'isolation-%@intofocus.ai' order by 1, 2;
--     -- isolation-fender-lead | fender | org_admin | active
--     -- isolation-fender      | fender | org_viewer | active
--     -- isolation-ledlenser   | ledlenser | org_viewer | active   (exactly these three rows)
--
-- Undo (removes their access; delete the auth users in the Supabase UI if no longer wanted):
--   delete from command.organization_memberships m using auth.users u
--    where m.user_id = u.id and lower(u.email) like 'isolation-%@intofocus.ai';

begin;

insert into command.organization_memberships (organization_id, user_id, role, status)
select o.id, u.id, a.role::command.organization_role, 'active'::command.membership_status
from (values
  ('isolation-fender@intofocus.ai', 'fender', 'org_viewer'),
  ('isolation-ledlenser@intofocus.ai', 'ledlenser', 'org_viewer'),
  ('isolation-fender-lead@intofocus.ai', 'fender', 'org_admin')
) as a(email, org_slug, role)
join command.organizations o on o.slug = a.org_slug and not o.is_platform_org
join auth.users u on lower(u.email) = a.email
on conflict (organization_id, user_id) do update
set role = excluded.role,
    status = excluded.status;

commit;
