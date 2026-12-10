-- APPLIED to production: see the line "Applied:" at the end of this header.
--
-- FDD A-12 / X-40 (Brian Magazu, 7 Dec 2026, decision 218 item 3): the brand family is applied when win
-- figures are computed, so a pick of a sister brand the client owns (Squier for Fender) counts as the
-- client's win. The reader (ai_answer_brand_reader) keeps every brand as written; this file does the merge
-- at read time, from a stored per-client list, with no client names in code.
--
-- ADDITIVE ONLY. New table, its seed rows and one new function. No existing object or row is changed.
--   1. table command.client_brand_family: the brand names that count as the client's own brand in win
--      figures (a staff-entered fact under X-40; an admin screen comes with X-40). brand_key is the name
--      lowercased with every run of other characters turned into one space, so "LED Lenser" and
--      "led-lenser" match. Seeded from brand_name_terms in data/clients/<client>.json (today's client
--      settings): fender = Fender, Squier; ledlenser = Ledlenser, LED Lenser. Wider portfolio brands
--      (portfolio_brands in fender.json: Jackson, EVH, Gretsch) are NOT seeded; whether they count as
--      Fender wins is a staff decision.
--   2. function public.ai_answer_reading_outcomes(client_key, from, to): one client's readings in a window
--      with the outcome each counts as: win (pick is in the client's brand family), loss (another brand),
--      no_clear_pick, not_an_answer (error_text or empty), or null (failed, or a brand pick for a client
--      with no brand family stored). Also counts_toward_wins (the question type is one of the three that
--      count: unbranded_discovery, branded_consideration, brand_associated_discovery). Win figures read
--      this, not the raw recommended_brand.
-- Access as the other A-12 reads: RLS with a membership read policy and no direct grant on the table;
-- the function is SECURITY DEFINER, checks command.can_read_client_key, executable by authenticated and
-- service_role only.
--
-- Check after applying:
--   select client_key, brand, brand_key from command.client_brand_family order by 1, 2;
--
-- Undo:
--   drop function if exists public.ai_answer_reading_outcomes(text, timestamptz, timestamptz);
--   drop table if exists command.client_brand_family;
--   notify pgrst, 'reload schema';
--
-- Applied: 7 Dec 2026 by Worker A-12 (Claude) for Brian Watson, via Toolbelt apply_migration; recorded version
-- 20261207213858 (this file is named with it). Checked: 4 seed rows (fender: Fender, Squier; ledlenser:
-- LED Lenser, Ledlenser), RLS on, anon cannot execute the function.

begin;

create table command.client_brand_family (
  client_key text not null references command.client_organizations (client_key),
  brand text not null check (char_length(btrim(brand)) between 1 and 80),
  brand_key text generated always as (btrim(regexp_replace(lower(brand), '[^a-z0-9]+', ' ', 'g'))) stored,
  added_by text,
  added_at timestamptz not null default now(),
  primary key (client_key, brand_key)
);
comment on table command.client_brand_family is
  'A-12 / X-40: brand names that count as the client''s own brand in win figures (sister brands included). Staff-entered fact. Applied at read time by public.ai_answer_reading_outcomes.';

alter table command.client_brand_family enable row level security;
create policy client_read on command.client_brand_family
  for select to authenticated using (command.can_read_client_key(client_key));
revoke all on command.client_brand_family from public, anon, authenticated;
grant all on command.client_brand_family to service_role;

insert into command.client_brand_family (client_key, brand, added_by)
select v.client_key, v.brand, 'seed: data/clients/' || v.client_key || '.json brand_name_terms'
from (values ('fender', 'Fender'), ('fender', 'Squier'), ('ledlenser', 'Ledlenser'), ('ledlenser', 'LED Lenser')) as v (client_key, brand)
join command.client_organizations o on o.client_key = v.client_key
on conflict do nothing;

create function public.ai_answer_reading_outcomes(p_client_key text, p_from timestamptz, p_to timestamptz)
returns table (call_source text, call_id text, prompt_key text, question_type text, counts_toward_wins boolean,
               engine text, called_at timestamptz, status text, pick text, recommended_brand text,
               pick_rule smallint, certainty text, outcome text)
language sql stable security definer set search_path = '' as $$
  with fam as (
    select f.brand_key from command.client_brand_family f where f.client_key = p_client_key
  )
  select r.call_source, r.call_id, r.prompt_key, q.question_type,
         coalesce(q.question_type in ('unbranded_discovery', 'branded_consideration', 'brand_associated_discovery'), false),
         r.engine, r.called_at, r.status, r.pick, r.recommended_brand, r.pick_rule, r.certainty,
         case
           when r.status in ('error_text', 'empty') then 'not_an_answer'
           when r.status <> 'read' then null
           when r.pick = 'no_clear_pick' then 'no_clear_pick'
           when not exists (select 1 from fam) then null
           when btrim(regexp_replace(lower(r.recommended_brand), '[^a-z0-9]+', ' ', 'g')) in (select brand_key from fam) then 'win'
           else 'loss'
         end
  from command.ai_answer_readings r
  left join command.client_questions q on q.client_key = r.client_key and q.prompt_key = r.prompt_key
  where r.client_key = p_client_key and command.can_read_client_key(p_client_key)
    and r.called_at >= p_from and r.called_at < p_to
  order by r.called_at, r.call_id
$$;
comment on function public.ai_answer_reading_outcomes(text, timestamptz, timestamptz) is
  'A-12: one client''s readings with the outcome each counts as (win / loss / no_clear_pick / not_an_answer), the brand family applied from command.client_brand_family. Staff and the client''s own members only.';
revoke all on function public.ai_answer_reading_outcomes(text, timestamptz, timestamptz) from public, anon;
grant execute on function public.ai_answer_reading_outcomes(text, timestamptz, timestamptz) to authenticated, service_role;

commit;

notify pgrst, 'reload schema';
