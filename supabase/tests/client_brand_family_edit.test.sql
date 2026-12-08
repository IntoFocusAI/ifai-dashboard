-- X-40 (20261208153309): staff edit any client's brand family through three functions, a made-up
-- third client included, with no database script; members only read their own client's list;
-- nobody else writes; the last brand cannot be removed.
\set ON_ERROR_STOP 1

-- Everything here is rolled back at the end, so later test files see the fixture unchanged.
begin;

insert into command.organizations (id, name, slug, is_platform_org)
values ('00000000-0000-0000-0000-00000000c0e2', 'Test Fishing Rods', 'fishingrods-bf', false);
insert into command.client_organizations (client_key, organization_id, data_schema, set_aside_key)
values ('fishingrods', '00000000-0000-0000-0000-00000000c0e2', 'fishingrods', null);
insert into command.client_brand_family (client_key, brand, added_by)
values ('fender', 'Test Fender Brand', 'test') on conflict do nothing;

do $$ begin
  if has_function_privilege('anon', 'public.client_brand_family_list(text)', 'execute')
     or has_function_privilege('anon', 'public.client_brand_family_add(text,text)', 'execute')
     or has_function_privilege('anon', 'public.client_brand_family_remove(text,text)', 'execute') then
    raise exception 'anon can execute a brand family function';
  end if;
end $$;

-- A Fender Org Lead reads Fender's list, reads nothing of another client's, and cannot write.
select public.test_act_as('authenticated', '00000000-0000-0000-0000-0000000000a1');
do $$ begin
  if not exists (select 1 from public.client_brand_family_list('fender')) then
    raise exception 'a fender member cannot read fender''s brand family';
  end if;
  if exists (select 1 from public.client_brand_family_list('fishingrods')) then
    raise exception 'a fender member read another client''s brand family';
  end if;
  begin
    perform public.client_brand_family_add('fender', 'Jackson');
    raise exception 'an org lead added a brand';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.client_brand_family_remove('fender', 'Test Fender Brand');
    raise exception 'an org lead removed a brand';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
reset session authorization;

-- Staff add and remove for a new client through the same functions.
select public.test_act_as('authenticated', '00000000-0000-0000-0000-0000000000c1');
do $$
declare n int;
begin
  perform public.client_brand_family_add('fishingrods', '  Northline   Rods ');
  perform public.client_brand_family_add('fishingrods', 'North-Line Junior');
  select count(*) into n from public.client_brand_family_list('fishingrods');
  if n <> 2 then raise exception 'third client has % brands, expected 2', n; end if;
  if not exists (select 1 from public.client_brand_family_list('fishingrods') where brand = 'Northline Rods') then
    raise exception 'spaces were not tidied';
  end if;
  begin
    perform public.client_brand_family_add('fishingrods', 'northline rods');
    raise exception 'a duplicate spelling was added';
  exception when raise_exception then
    if sqlerrm not like '%already in the brand family%' then raise; end if;
  end;
  begin
    perform public.client_brand_family_add('no-such-client', 'X');
    raise exception 'a brand was added to an unknown client';
  exception when raise_exception then
    if sqlerrm not like 'Unknown client%' then raise; end if;
  end;
  perform public.client_brand_family_remove('fishingrods', 'north line junior');
  begin
    perform public.client_brand_family_remove('fishingrods', 'Northline Rods');
    raise exception 'the last brand was removed';
  exception when raise_exception then
    if sqlerrm not like '%at least one brand%' then raise; end if;
  end;
  select count(*) into n from public.client_brand_family_list('fishingrods');
  if n <> 1 then raise exception 'third client has % brands after remove, expected 1', n; end if;
end $$;
reset role;
reset session authorization;

rollback;
