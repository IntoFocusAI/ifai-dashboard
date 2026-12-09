-- DRAFT — NOT APPLIED; alters an existing function, so Brian Watson applies it.
--
-- FDD A-12 / A-14: the win / loss function public.ai_answer_reading_outcomes (migration 20261207213858)
-- reads the reader's own call from command.ai_answer_readings, so neither an expert's call on one answer
-- (command.ai_answer_reviews, 20261207214400) nor a group decision (command.ai_answer_group_rules,
-- 20261208211332) changes a win figure yet. This migration makes it read
-- public.ai_answer_readings_settled instead: the expert's right/wrong review first, then an active group
-- rule, then the reader's call. Same arguments, same columns, same order, same access check; only pick,
-- recommended_brand and the outcome can change, and only for reviewed answers or answers a group rule
-- settled.
--
-- CHANGES AN EXISTING FUNCTION (create or replace). Needs 20261208211332 first.
--
-- Check after applying (counts move only by the answers reviews and group rules settled):
--   select outcome, count(*) from public.ai_answer_reading_outcomes('fender', now() - interval '30 days', now()) group by 1;
--   select count(*) from public.ai_answer_readings_settled('fender', now() - interval '30 days', now())
--   where pick_source <> 'reader';   -- answers whose call is not the reader's
--
-- Undo: re-create the previous definition (from 20261207213858):
--   create or replace function public.ai_answer_reading_outcomes(p_client_key text, p_from timestamptz, p_to timestamptz)
--   returns table (call_source text, call_id text, prompt_key text, question_type text, counts_toward_wins boolean,
--                  engine text, called_at timestamptz, status text, pick text, recommended_brand text,
--                  pick_rule smallint, certainty text, outcome text)
--   language sql stable security definer set search_path = '' as $$
--     with fam as (
--       select f.brand_key from command.client_brand_family f where f.client_key = p_client_key
--     )
--     select r.call_source, r.call_id, r.prompt_key, q.question_type,
--            coalesce(q.question_type in ('unbranded_discovery', 'branded_consideration', 'brand_associated_discovery'), false),
--            r.engine, r.called_at, r.status, r.pick, r.recommended_brand, r.pick_rule, r.certainty,
--            case
--              when r.status in ('error_text', 'empty') then 'not_an_answer'
--              when r.status <> 'read' then null
--              when r.pick = 'no_clear_pick' then 'no_clear_pick'
--              when not exists (select 1 from fam) then null
--              when btrim(regexp_replace(lower(r.recommended_brand), '[^a-z0-9]+', ' ', 'g')) in (select brand_key from fam) then 'win'
--              else 'loss'
--            end
--     from command.ai_answer_readings r
--     left join command.client_questions q on q.client_key = r.client_key and q.prompt_key = r.prompt_key
--     where r.client_key = p_client_key and command.can_read_client_key(p_client_key)
--       and r.called_at >= p_from and r.called_at < p_to
--     order by r.called_at, r.call_id
--   $$;
--   notify pgrst, 'reload schema';
--
-- Applied: not yet. DRAFT — NOT APPLIED; waits for Brian Watson.

begin;

create or replace function public.ai_answer_reading_outcomes(p_client_key text, p_from timestamptz, p_to timestamptz)
returns table (call_source text, call_id text, prompt_key text, question_type text, counts_toward_wins boolean,
               engine text, called_at timestamptz, status text, pick text, recommended_brand text,
               pick_rule smallint, certainty text, outcome text)
language sql stable security definer set search_path = '' as $$
  with fam as (
    select f.brand_key from command.client_brand_family f where f.client_key = p_client_key
  )
  select s.call_source, s.call_id, s.prompt_key, s.question_type,
         coalesce(s.question_type in ('unbranded_discovery', 'branded_consideration', 'brand_associated_discovery'), false),
         s.engine, s.called_at, s.status, s.pick, s.recommended_brand, s.pick_rule, s.certainty,
         case
           when s.status in ('error_text', 'empty') then 'not_an_answer'
           when s.status <> 'read' then null
           when s.pick = 'no_clear_pick' then 'no_clear_pick'
           when not exists (select 1 from fam) then null
           when btrim(regexp_replace(lower(s.recommended_brand), '[^a-z0-9]+', ' ', 'g')) in (select brand_key from fam) then 'win'
           else 'loss'
         end
  from public.ai_answer_readings_settled(p_client_key, p_from, p_to) s
  where command.can_read_client_key(p_client_key)
  order by s.called_at, s.call_id
$$;

commit;

notify pgrst, 'reload schema';
