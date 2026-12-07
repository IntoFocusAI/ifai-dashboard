-- Current AI run views (20261207230000_ai_current_run_client_check): a Fender member reads only Fender's
-- current run, a Ledlenser member only Ledlenser's, staff both, a user with no org neither, anon is
-- refused. Also shows why the fix is needed: CREATE OR REPLACE VIEW without WITH (security_invoker = true)
-- drops the option and opens the other client's run, and the migration's ALTER closes it again.
-- Rolled back at the end.
\set ON_ERROR_STOP 1

begin;

create temporary table actor (who text primary key, role text, uid uuid);
insert into actor values
  ('anon', 'anon', null),
  ('a_member', 'authenticated', '00000000-0000-0000-0000-0000000000a2'),
  ('b_admin', 'authenticated', '00000000-0000-0000-0000-0000000000b1'),
  ('staff', 'authenticated', '00000000-0000-0000-0000-0000000000c1'),
  ('no_account', 'authenticated', '00000000-0000-0000-0000-0000000000d1');

-- Run one query as an actor, the way PostgREST does. Returns null when refused.
create function pg_temp.query_as(p_who text, p_sql text) returns text
language plpgsql as $$
declare v text; a record;
begin
  select * into a from pg_temp.actor where who = p_who;
  perform set_config('request.jwt.claims',
    jsonb_build_object('role', a.role, 'sub', coalesce(a.uid::text, ''))::text, true);
  set session authorization authenticator;
  execute format('set role %I', a.role);
  begin
    execute p_sql into v;
  exception when insufficient_privilege then v := null;
  end;
  reset role;
  reset session authorization;
  return v;
end $$;

-- One published run per client, newer than any filler row.
insert into command.fmic_audit_runs (id, started_at, status, run_kind, run_state, prompt_set_hash,
  expected_calls, attempted_calls, answered_calls, error_calls, is_published, published_at)
values ('00000000-0000-0000-0000-00000000f001', now(), 'completed', 'ai_simulation', 'completed', 'h',
  10, 10, 10, 0, true, now() + interval '1 day');
insert into ledlenser.audit_runs (id, started_at, status, run_kind, run_state, prompt_set_hash,
  expected_calls, attempted_calls, answered_calls, error_calls, is_published, published_at)
values ('00000000-0000-0000-0000-00000000b001', now(), 'completed', 'ai_simulation', 'completed', 'h',
  10, 10, 10, 0, true, now() + interval '1 day');

create function pg_temp.seen(p_who text) returns text language sql as $$
  select coalesce(pg_temp.query_as(p_who, 'select coalesce(string_agg(audit_run_id::text, '',''), '''') from public.canvas_ai_current_run'), 'refused')
      || ' | ' ||
         coalesce(pg_temp.query_as(p_who, 'select coalesce(string_agg(audit_run_id::text, '',''), '''') from ledlenser.canvas_ai_current_run'), 'refused')
$$;

create function pg_temp.check_isolated(p_when text) returns void language plpgsql as $$
declare f text := '00000000-0000-0000-0000-00000000f001'; l text := '00000000-0000-0000-0000-00000000b001';
begin
  if pg_temp.seen('a_member') <> f || ' | ' then
    raise exception '%: Fender member sees %', p_when, pg_temp.seen('a_member');
  end if;
  if pg_temp.seen('b_admin') <> ' | ' || l then
    raise exception '%: Ledlenser member sees %', p_when, pg_temp.seen('b_admin');
  end if;
  if pg_temp.seen('staff') <> f || ' | ' || l then
    raise exception '%: staff sees %', p_when, pg_temp.seen('staff');
  end if;
  if pg_temp.seen('no_account') <> ' | ' then
    raise exception '%: user with no org sees %', p_when, pg_temp.seen('no_account');
  end if;
  if pg_temp.seen('anon') <> 'refused | refused' then
    raise exception '%: anon sees %', p_when, pg_temp.seen('anon');
  end if;
end $$;

-- 1. As loaded (lockdown + 20261207230000): isolated, and both views run as the caller.
select pg_temp.check_isolated('as loaded');
do $$ begin
  if exists (select 1 from pg_class where oid in ('canvas_private.ai_current_run'::regclass, 'ledlenser_private.ai_current_run'::regclass)
              and not coalesce('security_invoker=true' = any (reloptions), false)) then
    raise exception 'a current-run view does not run as the caller';
  end if;
end $$;

-- 2. The 7 Dec regression: CREATE OR REPLACE without the option drops it, and members see the other client.
do $$ declare d text;
begin
  d := pg_get_viewdef('canvas_private.ai_current_run'::regclass);
  execute 'create or replace view canvas_private.ai_current_run as ' || d;
  d := pg_get_viewdef('ledlenser_private.ai_current_run'::regclass);
  execute 'create or replace view ledlenser_private.ai_current_run as ' || d;
end $$;
do $$ begin
  if pg_temp.seen('a_member') not like '%00000000-0000-0000-0000-00000000b001%' then
    raise exception 'expected the regression to expose Ledlenser''s run to a Fender member (test no longer reproduces it): %', pg_temp.seen('a_member');
  end if;
end $$;

-- 3. The migration's statements close it again.
alter view canvas_private.ai_current_run set (security_invoker = true);
alter view ledlenser_private.ai_current_run set (security_invoker = true);
select pg_temp.check_isolated('after the fix');

rollback;
