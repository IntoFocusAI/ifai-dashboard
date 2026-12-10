-- APPLIED to production: see the line "Applied:" at the end of this header.
--
-- FDD X-40 (go-live inputs, docs/go-live-inputs.md item 6): IntoFocus staff edit a client's brand family
-- (command.client_brand_family, migration 20261207213858) on the staff page /dashboard/brand-family, so a
-- sister brand (Squier for Fender) can be added for any client without a database script.
--
-- ADDITIVE ONLY. Three new functions. No existing table, view, function, grant or row is changed.
--   1. public.client_brand_family_list(client_key): the client's brand family, for IntoFocus staff and
--      the client's own members (command.can_read_client_key), nothing for anyone else.
--   2. public.client_brand_family_add(client_key, brand): IntoFocus staff only. Adds one brand name
--      (1 to 80 characters). A spelling that matches an existing row once lowercased and punctuation
--      folded ("LED-Lenser" and "LED Lenser") is refused as already in the list. added_by records the
--      staff member's display name (or user id when none).
--   3. public.client_brand_family_remove(client_key, brand): IntoFocus staff only. Removes one row,
--      matched the same folded way. The last row cannot be removed: with no brand family every win
--      figure for the client would read as unknown (public.ai_answer_reading_outcomes).
-- All three are SECURITY DEFINER with an empty search_path, executable by authenticated and
-- service_role only (not anon).
--
-- Check after applying:
--   select proname from pg_proc where proname like 'client_brand_family_%' order by 1;  -- add, list, remove
--   set role anon; select public.client_brand_family_list('fender');  -- permission denied
--
-- Undo (nothing else depends on these):
--   drop function if exists public.client_brand_family_remove(text, text);
--   drop function if exists public.client_brand_family_add(text, text);
--   drop function if exists public.client_brand_family_list(text);
--   notify pgrst, 'reload schema';
--
-- Applied: 8 Dec 2026 by the X-40 worker (Claude) for Brian Watson, via Toolbelt apply_migration; recorded
-- version 20261208153309 (this file is named with it). Checked: all three functions exist; anon cannot
-- execute them, authenticated can.

begin;

create function public.client_brand_family_list(p_client_key text)
returns table (brand text, brand_key text, added_by text, added_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select f.brand, f.brand_key, f.added_by, f.added_at
  from command.client_brand_family f
  where f.client_key = p_client_key and command.can_read_client_key(p_client_key)
  order by f.added_at, f.brand
$$;
comment on function public.client_brand_family_list(text) is
  'X-40: brand names that count as the client''s own brand in win figures. Staff and the client''s own members.';

create function public.client_brand_family_add(p_client_key text, p_brand text)
returns void
language plpgsql security definer set search_path = '' as $$
declare b text; k text; who text;
begin
  if not command.is_intofocus_admin() then
    raise exception 'Only IntoFocus staff can edit the brand family. Sign in and try again.' using errcode = '42501';
  end if;
  if not exists (select 1 from command.client_organizations where client_key = p_client_key) then
    raise exception 'Unknown client %.', p_client_key;
  end if;
  b := btrim(regexp_replace(coalesce(p_brand, ''), '\s+', ' ', 'g'));
  k := btrim(regexp_replace(lower(b), '[^a-z0-9]+', ' ', 'g'));
  if char_length(b) < 1 or char_length(b) > 80 or k = '' then
    raise exception 'A brand name must be 1 to 80 characters and include a letter or digit.';
  end if;
  if exists (select 1 from command.client_brand_family where client_key = p_client_key and brand_key = k) then
    raise exception '% is already in the brand family.', b;
  end if;
  select coalesce(nullif(btrim(u.display_name), ''), auth.uid()::text) into who
  from (select 1) one left join command.user_profiles u on u.id = auth.uid();
  insert into command.client_brand_family (client_key, brand, added_by) values (p_client_key, b, who);
end $$;
comment on function public.client_brand_family_add(text, text) is
  'X-40: add one brand to a client''s brand family. IntoFocus staff only.';

create function public.client_brand_family_remove(p_client_key text, p_brand text)
returns void
language plpgsql security definer set search_path = '' as $$
declare k text; n int;
begin
  if not command.is_intofocus_admin() then
    raise exception 'Only IntoFocus staff can edit the brand family. Sign in and try again.' using errcode = '42501';
  end if;
  k := btrim(regexp_replace(lower(coalesce(p_brand, '')), '[^a-z0-9]+', ' ', 'g'));
  perform pg_advisory_xact_lock(hashtext('client_brand_family:' || p_client_key));
  select count(*) into n from command.client_brand_family where client_key = p_client_key;
  if not exists (select 1 from command.client_brand_family where client_key = p_client_key and brand_key = k) then
    raise exception '% is not in the brand family.', p_brand;
  end if;
  if n <= 1 then
    raise exception 'The brand family needs at least one brand; add the right name before removing this one.';
  end if;
  delete from command.client_brand_family where client_key = p_client_key and brand_key = k;
end $$;
comment on function public.client_brand_family_remove(text, text) is
  'X-40: remove one brand from a client''s brand family (never the last). IntoFocus staff only.';

revoke all on function public.client_brand_family_list(text), public.client_brand_family_add(text, text),
  public.client_brand_family_remove(text, text) from public, anon;
grant execute on function public.client_brand_family_list(text), public.client_brand_family_add(text, text),
  public.client_brand_family_remove(text, text) to authenticated, service_role;

commit;

notify pgrst, 'reload schema';
