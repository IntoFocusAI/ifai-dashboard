-- APPLIED to production: see the line "Applied:" at the end of this header.
--
-- FDD A-12: one brand, one spelling. The answer brand reader saves a brand as the answer spelled it, so
-- "Boss" and "BOSS" (or "Mesa/Boogie" and "Mesa Boogie") were saved as different brands. Before it saves,
-- the batch reader (scripts/a12-batch-reader.ts) now writes each recommended brand, and each brand named,
-- in the spelling the client's readings use most for that brand (lib/ai-search/brand-fold.ts). This
-- function gives it those counts. Brian Magazu asked for this on 8 Dec 2026.
--
-- ADDITIVE ONLY. One new function. No existing table, view, function, grant or row is changed, and no
-- existing reading is rewritten (the dashboard folds spellings when it counts).
--
-- command.ai_answer_brand_spellings(p_client_keys): per client, every spelling saved in
--   command.ai_answer_readings (recommended_brand and each brands_named[].brand), how many times, and
--   whether its brand_key is in the client's brand family (command.client_brand_family). The reader never
--   moves a spelling into or out of the brand family, so a fold cannot turn a win into a loss.
--   p_client_keys null means every client. SECURITY DEFINER with an empty search path; executable by
--   service_role only.
--
-- Undo:
--   drop function if exists command.ai_answer_brand_spellings(text[]);
--
-- Applied: 8 Dec 2026 by Claude (agent for Brian Watson) with the Toolbelt apply_migration tool.

begin;

create or replace function command.ai_answer_brand_spellings(p_client_keys text[] default null)
returns table (client_key text, spelling text, n bigint, in_family boolean)
language sql stable security definer set search_path = '' as $$
  with s as (
    select r.client_key, btrim(r.recommended_brand) as spelling
    from command.ai_answer_readings r
    where r.recommended_brand is not null and btrim(r.recommended_brand) <> ''
      and (p_client_keys is null or r.client_key = any (p_client_keys))
    union all
    select r.client_key, btrim(e ->> 'brand')
    from command.ai_answer_readings r
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(r.brands_named) = 'array' then r.brands_named else '[]'::jsonb end) e
    where coalesce(btrim(e ->> 'brand'), '') <> ''
      and (p_client_keys is null or r.client_key = any (p_client_keys))
  )
  select s.client_key, s.spelling, count(*) as n,
         exists (select 1 from command.client_brand_family f
                 where f.client_key = s.client_key
                   and f.brand_key = btrim(regexp_replace(lower(s.spelling), '[^a-z0-9]+', ' ', 'g'))) as in_family
  from s
  group by s.client_key, s.spelling
$$;

revoke all on function command.ai_answer_brand_spellings(text[]) from public, anon, authenticated;
grant execute on function command.ai_answer_brand_spellings(text[]) to service_role;

commit;

notify pgrst, 'reload schema';
