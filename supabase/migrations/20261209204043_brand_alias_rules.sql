-- APPLIED to production: see the line "Applied:" at the end of this header.
--
-- FDD A-12: brand aliases and typos merge automatically (Brian Magazu, 9 Dec 2026): "PRS" / "Paul Reed Smith",
-- "Music Man" / "Ernie Ball Music Man", "Martin" / "C.F. Martin", "Ibaneb" for Ibanez. The merges are found in
-- code from each client's brand counts (lib/ai-search/brand-aliases.ts), with no hand-typed list per client.
-- This migration gives that code its counts, and gives staff a small rule table to fix the rare miss and to
-- count a rival's sub-brand under the rival (ESP LTD and LTD under ESP, the way Squier counts for Fender).
--
-- ADDITIVE ONLY. One new table, four new functions, two seed rows in the new table. No existing table, view,
-- function, grant or row is changed, and no saved reading is rewritten (the dashboard merges when it counts;
-- the batch reader saves new readings under the merged name).
--
--   1. command.brand_alias_rules: staff rules. rule 'same' (alias is the same brand as brand), 'different'
--      (never merge these two automatically), 'family' (count alias under brand, a rival's sub-brand; the
--      saved reading keeps the name the answer used). client_key null applies to every client.
--      Seeded: ESP LTD and LTD in ESP's family, every client (Brian Magazu, 9 Dec 2026).
--   2. public.brand_alias_rules_list(client_key): the client's rules and every-client rules. Staff and the
--      client's own members (command.can_read_client_key).
--   3. public.brand_alias_rules_add(client_key, rule, brand, alias, every_client): IntoFocus staff only.
--      A 'same' or 'family' rule naming a brand in the client's own brand family is refused (that is the
--      brand family's job, on the same page), so a rule can never turn a win into a loss or back.
--   4. public.brand_alias_rules_remove(id): IntoFocus staff only.
--   5. public.ai_answer_brand_names(client_key): every brand spelling in the client's readings, how often,
--      and whether it is in the client's brand family (command.ai_answer_brand_spellings for one client).
--      Staff and the client's own members.
-- All functions SECURITY DEFINER with an empty search_path, executable by authenticated and service_role
-- (not anon). The table has RLS on and no grant but service_role's.
--
-- Check after applying:
--   select rule, brand, alias from command.brand_alias_rules;             -- the two ESP rows
--   select count(*) from public.ai_answer_brand_names('fender');          -- as service_role: about 720
--   set role anon; select * from public.brand_alias_rules_list('fender'); -- permission denied
--
-- Undo (nothing else in the database depends on these; the dashboard and batch reader fall back to no
-- aliases when the reads fail):
--   drop function if exists public.ai_answer_brand_names(text);
--   drop function if exists public.brand_alias_rules_remove(bigint);
--   drop function if exists public.brand_alias_rules_add(text, text, text, text, boolean);
--   drop function if exists public.brand_alias_rules_list(text);
--   drop table if exists command.brand_alias_rules;
--   notify pgrst, 'reload schema';
--
-- Applied: 9 Dec 2026 by Claude (agent for Brian Watson) with the Toolbelt apply_migration tool; recorded
-- version 20261209204043 (this file is named with it). Checked: the two ESP rows exist; anon cannot execute
-- the functions, authenticated can; authenticated has no direct grant on the table.

begin;

create table command.brand_alias_rules (
  id bigint generated always as identity primary key,
  client_key text references command.client_organizations (client_key),
  rule text not null check (rule in ('same', 'different', 'family')),
  brand text not null check (char_length(btrim(brand)) between 1 and 80),
  alias text not null check (char_length(btrim(alias)) between 1 and 80),
  brand_key text generated always as (btrim(regexp_replace(lower(brand), '[^a-z0-9]+', ' ', 'g'))) stored,
  alias_key text generated always as (btrim(regexp_replace(lower(alias), '[^a-z0-9]+', ' ', 'g'))) stored,
  added_by text,
  added_at timestamptz not null default now(),
  check (brand_key <> alias_key)
);
create unique index brand_alias_rules_pair on command.brand_alias_rules (coalesce(client_key, ''), alias_key, brand_key);
comment on table command.brand_alias_rules is
  'A-12: staff rules for brand merges (same / different / family), on top of the automatic alias and typo merges in lib/ai-search/brand-aliases.ts. client_key null = every client.';

alter table command.brand_alias_rules enable row level security;
create policy client_read on command.brand_alias_rules
  for select to authenticated using (client_key is null or command.can_read_client_key(client_key));
revoke all on command.brand_alias_rules from public, anon, authenticated;
grant all on command.brand_alias_rules to service_role;

insert into command.brand_alias_rules (client_key, rule, brand, alias, added_by)
values (null, 'family', 'ESP', 'ESP LTD', 'Brian Magazu, 9 Dec 2026'),
       (null, 'family', 'ESP', 'LTD', 'Brian Magazu, 9 Dec 2026');

create function public.brand_alias_rules_list(p_client_key text)
returns table (id bigint, client_key text, rule text, brand text, alias text, added_by text, added_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, r.client_key, r.rule, r.brand, r.alias, r.added_by, r.added_at
  from command.brand_alias_rules r
  where (r.client_key is null or r.client_key = p_client_key) and command.can_read_client_key(p_client_key)
  order by r.rule, r.brand, r.alias
$$;
comment on function public.brand_alias_rules_list(text) is
  'A-12: the brand merge rules that apply to a client (its own and every client''s). Staff and the client''s own members.';

create function public.brand_alias_rules_add(p_client_key text, p_rule text, p_brand text, p_alias text,
                                             p_every_client boolean default false)
returns void
language plpgsql security definer set search_path = '' as $$
declare b text; a text; bk text; ak text; who text;
begin
  if not command.is_intofocus_admin() then
    raise exception 'Only IntoFocus staff can edit brand merges. Sign in and try again.' using errcode = '42501';
  end if;
  if not exists (select 1 from command.client_organizations where client_key = p_client_key) then
    raise exception 'Unknown client %.', p_client_key;
  end if;
  if p_rule not in ('same', 'different', 'family') then
    raise exception 'A rule is same, different or family.';
  end if;
  b := btrim(regexp_replace(coalesce(p_brand, ''), '\s+', ' ', 'g'));
  a := btrim(regexp_replace(coalesce(p_alias, ''), '\s+', ' ', 'g'));
  bk := btrim(regexp_replace(lower(b), '[^a-z0-9]+', ' ', 'g'));
  ak := btrim(regexp_replace(lower(a), '[^a-z0-9]+', ' ', 'g'));
  if char_length(b) not between 1 and 80 or char_length(a) not between 1 and 80 or bk = '' or ak = '' then
    raise exception 'A brand name must be 1 to 80 characters and include a letter or digit.';
  end if;
  if bk = ak then
    raise exception 'The two names are already the same brand.';
  end if;
  if p_rule <> 'different' and exists (
    select 1 from command.client_brand_family f where f.client_key = p_client_key and f.brand_key in (bk, ak)) then
    raise exception 'One of these names is in the brand family. Edit the brand family instead.';
  end if;
  if exists (select 1 from command.brand_alias_rules r
             where coalesce(r.client_key, '') = case when p_every_client then '' else p_client_key end
               and ((r.brand_key = bk and r.alias_key = ak) or (r.brand_key = ak and r.alias_key = bk))) then
    raise exception 'There is already a rule for % and %.', b, a;
  end if;
  select coalesce(nullif(btrim(u.display_name), ''), auth.uid()::text) into who
  from (select 1) one left join command.user_profiles u on u.id = auth.uid();
  insert into command.brand_alias_rules (client_key, rule, brand, alias, added_by)
  values (case when p_every_client then null else p_client_key end, p_rule, b, a, who);
end $$;
comment on function public.brand_alias_rules_add(text, text, text, text, boolean) is
  'A-12: add one brand merge rule (same / different / family) for a client or every client. IntoFocus staff only.';

create function public.brand_alias_rules_remove(p_id bigint)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not command.is_intofocus_admin() then
    raise exception 'Only IntoFocus staff can edit brand merges. Sign in and try again.' using errcode = '42501';
  end if;
  delete from command.brand_alias_rules where id = p_id;
  if not found then
    raise exception 'That rule is no longer there.';
  end if;
end $$;
comment on function public.brand_alias_rules_remove(bigint) is
  'A-12: remove one brand merge rule. IntoFocus staff only.';

create function public.ai_answer_brand_names(p_client_key text)
returns table (spelling text, n bigint, in_family boolean)
language sql stable security definer set search_path = '' as $$
  select s.spelling, s.n, s.in_family
  from command.ai_answer_brand_spellings(array[p_client_key]) s
  where command.can_read_client_key(p_client_key)
$$;
comment on function public.ai_answer_brand_names(text) is
  'A-12: every brand spelling in the client''s readings, how often, and whether it is in the client''s brand family; input to the automatic alias merges. Staff and the client''s own members.';

revoke all on function public.brand_alias_rules_list(text), public.brand_alias_rules_add(text, text, text, text, boolean),
  public.brand_alias_rules_remove(bigint), public.ai_answer_brand_names(text) from public, anon;
grant execute on function public.brand_alias_rules_list(text), public.brand_alias_rules_add(text, text, text, text, boolean),
  public.brand_alias_rules_remove(bigint), public.ai_answer_brand_names(text) to authenticated, service_role;

commit;

notify pgrst, 'reload schema';
