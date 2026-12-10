-- Done estimate snapshots (20261203120000, NOT APPLIED): the estimate a to-do carried when it was
-- marked Done. Grants and the read rule mirror public.issue_set_asides; a member writes and reads
-- only their own client's snapshots; staff read both; anon nothing; a reopen and Done again
-- appends; a repeat call keeps the first snapshot; the function checks its inputs.
-- Accounts from fixtures/90_test_accounts.sql: a1 Fender Lead, a2 Fender User, b1 Ledlenser Lead,
-- c1 staff, d1 signed in with no org. Set-aside clients fmic and ledlenser, check amazon_specs.
\set ON_ERROR_STOP 1

-- The migration is loaded here until supabase/tests/load-order.txt can list it (that file is
-- changed by open pull requests). Skipped when load-order.txt already loaded it.
select to_regclass('public.done_estimate_snapshots') is null as need_migration \gset
\if :need_migration
\ir ../migrations/20261203120000_done_estimate_snapshots.sql
\endif

-- Grants: the same effect as public.issue_set_asides.
do $$ begin
  if has_table_privilege('anon', 'public.done_estimate_snapshots', 'select') then
    raise exception 'anon can read done_estimate_snapshots';
  end if;
  if not has_table_privilege('authenticated', 'public.done_estimate_snapshots', 'select') then
    raise exception 'authenticated cannot read done_estimate_snapshots';
  end if;
  if has_table_privilege('authenticated', 'public.done_estimate_snapshots', 'insert')
     or has_table_privilege('authenticated', 'public.done_estimate_snapshots', 'update')
     or has_table_privilege('authenticated', 'public.done_estimate_snapshots', 'delete') then
    raise exception 'authenticated can write done_estimate_snapshots directly';
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.done_estimate_snapshots'::regclass) then
    raise exception 'done_estimate_snapshots has no RLS';
  end if;
  if (select pg_get_expr(polqual, polrelid) from pg_policy
      where polrelid = 'public.done_estimate_snapshots'::regclass and polname = 'client_read')
     is distinct from
     (select pg_get_expr(polqual, polrelid) from pg_policy
      where polrelid = 'public.issue_set_asides'::regclass and polname = 'client_read') then
    raise exception 'done_estimate_snapshots read rule differs from issue_set_asides';
  end if;
  if has_function_privilege('anon',
       'public.save_done_estimate_snapshot(text,text,text,numeric,numeric,numeric,text,text,jsonb,text,boolean)', 'execute')
     or not has_function_privilege('authenticated',
       'public.save_done_estimate_snapshot(text,text,text,numeric,numeric,numeric,text,text,jsonb,text,boolean)', 'execute') then
    raise exception 'save_done_estimate_snapshot grants wrong';
  end if;
end $$;

-- anon cannot call the function.
select public.test_act_as('anon');
do $$ begin
  perform public.save_done_estimate_snapshot('fmic', 'amazon_specs', 'S000000001', 1, 2, 3, 'buy_box', null);
  raise exception 'anon saved a snapshot';
exception when insufficient_privilege then null;
end $$;
reset role;
reset session authorization;

-- Fender User: Done, then the snapshot (each statement is its own transaction, as in the app).
select public.test_act_as('authenticated', '00000000-0000-0000-0000-0000000000a2');
select public.mark_issue_done('fmic', 'amazon_specs', 'S000000001', 'Ann A') is not null;
select public.save_done_estimate_snapshot('fmic', 'amazon_specs', 'S000000001',
  1000.004, 2500.5, 4000, 'buy_box', null,
  '{"formula": "x", "inputs": [{"key": "days", "value": 30}]}'::jsonb, 'bm-test', false) is not null;
-- A repeat call for the same Done keeps the first snapshot.
select public.save_done_estimate_snapshot('fmic', 'amazon_specs', 'S000000001',
  1, 1, 1, 'buy_box', null) is not null;
-- An item with no approved estimate: null amounts and a reason.
select public.mark_issue_done('fmic', 'amazon_specs', 'S000000002', 'Ann A') is not null;
select public.save_done_estimate_snapshot('fmic', 'amazon_specs', 'S000000002',
  null, null, null, null, 'no_estimate') is not null;

-- Bad inputs are refused.
do $$
declare calls text[] := array[
  -- amounts out of order
  $q$select public.save_done_estimate_snapshot('fmic', 'amazon_specs', 'S000000001', 5, 2, 3, 'buy_box', null)$q$,
  -- an estimate without its line
  $q$select public.save_done_estimate_snapshot('fmic', 'amazon_specs', 'S000000001', 1, 2, 3, null, null)$q$,
  -- a reason with amounts
  $q$select public.save_done_estimate_snapshot('fmic', 'amazon_specs', 'S000000001', 1, 2, 3, 'buy_box', 'no_estimate')$q$,
  -- an unknown reason
  $q$select public.save_done_estimate_snapshot('fmic', 'amazon_specs', 'S000000001', null, null, null, null, 'made_up')$q$,
  -- a trail that is not an object
  $q$select public.save_done_estimate_snapshot('fmic', 'amazon_specs', 'S000000001', 1, 2, 3, 'buy_box', null, '[1]'::jsonb)$q$,
  -- an item id that does not fit the check
  $q$select public.save_done_estimate_snapshot('fmic', 'amazon_specs', 'not an asin', 1, 2, 3, 'buy_box', null)$q$,
  -- an item that is not marked Done
  $q$select public.save_done_estimate_snapshot('fmic', 'amazon_specs', 'S000000099', 1, 2, 3, 'buy_box', null)$q$];
  c text;
begin
  foreach c in array calls loop
    begin
      execute c;
      raise exception 'accepted: %', c;
    exception when sqlstate '22023' then null;
    end;
  end loop;
end $$;

-- A member cannot write for another client, even for an item that is Done there.
do $$ begin
  perform public.save_done_estimate_snapshot('ledlenser', 'amazon_specs', 'L000000001', 1, 2, 3, 'buy_box', null);
  raise exception 'Fender member saved a Ledlenser snapshot';
exception when insufficient_privilege then null;
end $$;
-- Nor insert directly.
do $$ begin
  insert into public.done_estimate_snapshots (set_aside_id, client_key, check_key, entity_key, done_at, reason_code)
  select id, client_key, check_key, entity_key, set_at, 'no_estimate' from public.issue_set_asides limit 1;
  raise exception 'a signed-in user inserted a snapshot directly';
exception when insufficient_privilege then null;
end $$;
reset role;
reset session authorization;

-- Ledlenser Lead: one snapshot on a Ledlenser item.
select public.test_act_as('authenticated', '00000000-0000-0000-0000-0000000000b1');
select public.mark_issue_done('ledlenser', 'amazon_specs', 'L000000001', 'Bo B') is not null;
select public.save_done_estimate_snapshot('ledlenser', 'amazon_specs', 'L000000001',
  10, 20, 30, 'out_of_stock', null) is not null;
reset role;
reset session authorization;

-- The first snapshot holds the figure at the Done, rounded to cents; the repeat call did not overwrite it.
do $$
declare r public.done_estimate_snapshots; d public.issue_set_asides;
begin
  select * into d from public.issue_set_asides where client_key = 'fmic' and entity_key = 'S000000001';
  select * into r from public.done_estimate_snapshots where client_key = 'fmic' and entity_key = 'S000000001';
  if (select count(*) from public.done_estimate_snapshots where client_key = 'fmic' and entity_key = 'S000000001') <> 1 then
    raise exception 'repeat call added a second snapshot';
  end if;
  if r.set_aside_id <> d.id or r.done_at <> d.set_at then raise exception 'snapshot not keyed to the Done record'; end if;
  if r.monthly_low <> 1000.00 or r.monthly_mid <> 2500.50 or r.monthly_high <> 4000.00 then
    raise exception 'amounts wrong: % % %', r.monthly_low, r.monthly_mid, r.monthly_high;
  end if;
  if r.estimate_line <> 'buy_box' or r.reason_code is not null or r.benchmark_version <> 'bm-test'
     or r.trail ->> 'formula' <> 'x' or r.captured_by_user_id <> '00000000-0000-0000-0000-0000000000a2' then
    raise exception 'snapshot fields wrong: %', to_jsonb(r);
  end if;
  select * into r from public.done_estimate_snapshots where client_key = 'fmic' and entity_key = 'S000000002';
  if r.reason_code <> 'no_estimate' or r.monthly_mid is not null then raise exception 'no_estimate row wrong'; end if;
end $$;

-- Reopen, then Done again: a new snapshot is appended; the first stays.
select public.test_act_as('authenticated', '00000000-0000-0000-0000-0000000000a1');
select public.reopen_set_aside((select id from public.issue_set_asides where client_key = 'fmic' and entity_key = 'S000000001'), 'Al A') is not null;
-- Reopened: nothing to snapshot.
do $$ begin
  perform public.save_done_estimate_snapshot('fmic', 'amazon_specs', 'S000000001', 1, 2, 3, 'buy_box', null);
  raise exception 'saved a snapshot on a reopened item';
exception when sqlstate '22023' then null;
end $$;
select public.mark_issue_done('fmic', 'amazon_specs', 'S000000001', 'Al A') is not null;
select public.save_done_estimate_snapshot('fmic', 'amazon_specs', 'S000000001',
  50, 60, 70, 'buy_box', null) is not null;
reset role;
reset session authorization;

do $$
declare n int; newest public.done_estimate_snapshots; d public.issue_set_asides;
begin
  select count(*) into n from public.done_estimate_snapshots where client_key = 'fmic' and entity_key = 'S000000001';
  if n <> 2 then raise exception 'reopen and Done again should append (rows: %)', n; end if;
  select * into d from public.issue_set_asides where client_key = 'fmic' and entity_key = 'S000000001';
  select * into newest from public.done_estimate_snapshots
   where set_aside_id = d.id order by done_at desc, captured_at desc limit 1;
  if newest.done_at <> d.set_at or newest.monthly_mid <> 60 then raise exception 'newest snapshot is not the current Done'; end if;
  if not exists (select 1 from public.done_estimate_snapshots where set_aside_id = d.id and monthly_mid = 2500.50) then
    raise exception 'the first snapshot was overwritten';
  end if;
end $$;

-- Only at the Done: a Done older than 15 minutes is refused.
update public.issue_set_asides set set_at = now() - interval '1 hour'
 where client_key = 'fmic' and entity_key = 'S000000002';
delete from public.done_estimate_snapshots where client_key = 'fmic' and entity_key = 'S000000002';
select public.test_act_as('authenticated', '00000000-0000-0000-0000-0000000000a2');
do $$ begin
  perform public.save_done_estimate_snapshot('fmic', 'amazon_specs', 'S000000002', null, null, null, null, 'no_estimate');
  raise exception 'saved a snapshot an hour after the Done';
exception when sqlstate '22023' then null;
end $$;
reset role;
reset session authorization;

-- Reads: client A cannot read client B's snapshots, and the reverse; staff read both; anon and a
-- user with no org read nothing.
create function pg_temp.count_as(p_role text, p_user uuid, p_client text) returns bigint
language plpgsql as $$
declare v bigint;
begin
  perform public.test_act_as(p_role, p_user);
  begin
    execute format('select count(*) from public.done_estimate_snapshots where client_key = %L', p_client) into v;
  exception when insufficient_privilege then v := null;
  end;
  reset role;
  reset session authorization;
  return v;
end $$;

do $$
declare
  a_rows bigint := (select count(*) from public.done_estimate_snapshots where client_key = 'fmic');
  b_rows bigint := (select count(*) from public.done_estimate_snapshots where client_key = 'ledlenser');
begin
  if a_rows = 0 or b_rows = 0 then raise exception 'test needs rows for both clients'; end if;
  if pg_temp.count_as('authenticated', '00000000-0000-0000-0000-0000000000a2', 'fmic') <> a_rows
     or pg_temp.count_as('authenticated', '00000000-0000-0000-0000-0000000000a2', 'ledlenser') <> 0
     or pg_temp.count_as('authenticated', '00000000-0000-0000-0000-0000000000a1', 'ledlenser') <> 0 then
    raise exception 'Fender members: wrong snapshot rows';
  end if;
  if pg_temp.count_as('authenticated', '00000000-0000-0000-0000-0000000000b1', 'ledlenser') <> b_rows
     or pg_temp.count_as('authenticated', '00000000-0000-0000-0000-0000000000b1', 'fmic') <> 0 then
    raise exception 'Ledlenser Lead: wrong snapshot rows';
  end if;
  if pg_temp.count_as('authenticated', '00000000-0000-0000-0000-0000000000c1', 'fmic') <> a_rows
     or pg_temp.count_as('authenticated', '00000000-0000-0000-0000-0000000000c1', 'ledlenser') <> b_rows then
    raise exception 'staff should read both clients';
  end if;
  if pg_temp.count_as('authenticated', '00000000-0000-0000-0000-0000000000d1', 'fmic') <> 0
     or pg_temp.count_as('authenticated', '00000000-0000-0000-0000-0000000000a3', 'fmic') <> 0 then
    raise exception 'a user with no org or a removed member reads snapshots';
  end if;
  if pg_temp.count_as('anon', null, 'fmic') is not null then raise exception 'anon reads snapshots'; end if;
end $$;

-- The 1.6 catalog guards again, now that the table and function exist.
\ir catalog_guard.test.sql
