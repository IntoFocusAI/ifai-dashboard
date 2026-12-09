-- Staff access for marc.s@intofocus.ai: same as Brian Watson and Brian Magazu (every client).
--
-- Asked for by Brian Watson, 30 Nov 2026. Staff list per the 23 Nov login-roles decision
-- (Watson, Brian Magazu, Marc).
--
-- ADDITIVE (data only): adds one intofocus_admin row on the platform organization intofocus-ai.
-- Staff is that single row (command.is_intofocus_admin()); it covers every client, current and
-- future, so no per-client rows are needed. No table, policy, function or grant changes.
-- It is a permissions grant, so Brian Watson applies it.
--
-- The auth user must already exist (it does as of 30 Nov 2026). Safe to re-run.
--
-- Check after applying:
--   select o.slug, m.role, m.status from command.organization_memberships m
--     join command.organizations o on o.id = m.organization_id
--     join auth.users u on u.id = m.user_id
--    where lower(u.email) = 'marc.s@intofocus.ai';
--     -- intofocus-ai | intofocus_admin | active
--
-- Undo:
--   delete from command.organization_memberships m using auth.users u, command.organizations o
--    where m.user_id = u.id and m.organization_id = o.id
--      and lower(u.email) = 'marc.s@intofocus.ai' and o.slug = 'intofocus-ai';

begin;

insert into command.organization_memberships (organization_id, user_id, role, status)
select o.id, u.id, 'intofocus_admin'::command.organization_role, 'active'::command.membership_status
from command.organizations o
cross join auth.users u
where o.slug = 'intofocus-ai'
  and o.is_platform_org
  and lower(u.email) = 'marc.s@intofocus.ai'
on conflict (organization_id, user_id) do update
set role = excluded.role,
    status = excluded.status;

commit;
