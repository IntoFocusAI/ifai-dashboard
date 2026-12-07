-- APPLIED to production: see the line "Applied:" at the end of this header.
--
-- FDD A-12 follow-up (Brian Magazu and Brian Watson, #operations, 7 Dec 2026): the weekly expert check of
-- the answer brand reader. Brian does not review every unsure answer. Each Monday he gets one check sheet
-- with (a) a random sample of about 20 answers the reader read that week, and (b) every answer still unsure
-- after the escalation model (Sonnet) whose reading could change a client's win, capped at 20 with the
-- overflow stated. His results are pasted back and stored here. His call replaces the reader's for that
-- answer, and becomes a gold entry for the reader's regression set. Reader rules change only after he
-- approves. Spec: docs/answer-brand-reader.md, "Expert check".
--
-- ADDITIVE ONLY. It creates new objects. No existing table, view, function, grant or row is changed or
-- deleted. The existing read function public.ai_answer_readings_list stays as it is (the reader's own
-- readings); the new public.ai_answer_readings_reviewed returns the same rows with the expert's call in place
-- of the reader's where one exists, and is the function the dashboard reads when A-12 figures switch.
--
--   1. table command.ai_answer_reviews: one row per reviewed answer per sheet. reviewer, verdict (right,
--      wrong, unsure), the reader's call as the sheet showed it (reader_pick, reader_brand, rules_version,
--      answer_hash), the expected call (right = the reader's call; wrong = the expert's correction: a brand,
--      or no clear pick; unsure = none), a note, reviewed_at. Unique per sheet and answer, so pasting the
--      same results twice saves them once.
--   2. function public.ai_answer_review_set(families, to, days, sample, flip_cap, seed, question_types): the
--      Monday set for every client. Only answers to the question types given, by default Unbranded Discovery
--      only (Brian Magazu, decision 218, 7 Dec 2026: "best X under $Y" questions; no fact, shopping-guidance,
--      branded-consideration or brand-associated questions), for both lists. families is each client's brand
--      family as {"<client_key>": ["Brand", ...]}; the sheet wrench passes command.client_brand_family
--      (migration 20261207213858, applied by the A-12 reader worker just before this one). Matching here is
--      case-blind on the name as written.
--        flip  readings with certainty 'unsure' (under reader v3 only the escalation model's reading can
--              stay unsure) where the client's win could change: the recommended brand, a brand the answer
--              names (or one of its words) or the first model's brand is in the client's brand family.
--              Not yet reviewed, read before `to`, any week (a backlog carries over). Newest answers first,
--              at most flip_cap; flip_total says how many there are, so the overflow is flip_total - shown.
--        sample  a random sample of readings (status read) read in the `days` before `to`, not reviewed and
--              not in the flip list, every client. Random but repeatable: ordered by md5(seed + call), seed
--              defaulting to the ISO week of `to`.
--      Reused readings (reused_from set) are left out of both: reviewing the original covers them.
--      Each row carries the question and the full answer text (from the backend view
--      command.ai_answer_reader_calls), the reader's call, its rule and deciding quote.
--   3. function public.ai_answer_reviews_import(payload): validates the JSON block the check sheet's
--      "Copy my results" produces and saves it, all or nothing. Refuses an unknown answer, an answer whose
--      text changed since the sheet was made, a "wrong" with no correction or a correction equal to the
--      reader's call, a correction on "right" or "unsure", duplicates, and more than 200 results.
--   4. function public.ai_answer_readings_reviewed(client_key, from, to): ai_answer_readings_list's rows
--      with the latest right/wrong review applied (to the reviewed answer and to readings reused from it,
--      while the answer text is unchanged): pick and recommended_brand are the expert's, pick_source says
--      'expert' or 'reader', and reader_pick / reader_brand keep the reader's. Reviewer names and notes are
--      not returned (client members can call it).
--
-- Access: RLS on the table with a staff-only read policy and no grant to anon or authenticated (backend
-- table, like command.ai_answer_readings). The selector and the importer are staff only: they run for
-- IntoFocus staff (command.is_intofocus_admin()) or a backend connection (private.is_backend_caller():
-- service role, or a direct database session, which is how the Toolbelt sheet wrench calls them); any other
-- signed-in user is refused and anon cannot execute them. ai_answer_readings_reviewed checks
-- command.can_read_client_key like ai_answer_readings_list. All SECURITY DEFINER with an empty search_path.
--
-- Check after applying:
--   select count(*) from command.ai_answer_reviews;                                              -- 0
--   select kind, count(*), max(flip_total) from public.ai_answer_review_set('{"fender":["Fender","Squier"]}') group by 1;
--     (0 rows until the reader writes readings)
--
-- Undo (in this order; nothing else depends on these):
--   drop function if exists public.ai_answer_readings_reviewed(text, timestamptz, timestamptz);
--   drop function if exists public.ai_answer_reviews_import(jsonb);
--   drop function if exists public.ai_answer_review_set(jsonb, timestamptz, integer, integer, integer, text, text[]);
--   drop table if exists command.ai_answer_reviews;
--   notify pgrst, 'reload schema';
-- The dashboard does not read these yet, so nothing on screen changes on undo. Brian's saved reviews would
-- be lost: export them first (select * from command.ai_answer_reviews).
--
-- Applied: 7 Dec 2026 by the A-12 expert-check worker (Claude) for Brian Watson, after the local database tests
-- passed, with Toolbelt apply_migration (Fender workspace Supabase connector), name ai_answer_reviews; recorded
-- production version 20261207214400 (this file's name). Production only. Checked after applying (in a block
-- that rolled back, so nothing was kept): 0 reviews; the row checks refuse a "wrong" equal to the reader's
-- call, an "unsure" with a correction, a "right" with a different call and a brand pick with no brand; the
-- set runs as the backend with the families from command.client_brand_family (0 rows: no readings yet); anon
-- cannot execute the set or the importer.

begin;

create table command.ai_answer_reviews (
  id bigint generated always as identity primary key,
  client_key text not null references command.client_organizations (client_key),
  call_source text not null check (call_source in ('api_run', 'history_run')),
  call_id text not null,
  sheet_id text not null check (char_length(sheet_id) between 1 and 80),
  reviewer text not null check (char_length(btrim(reviewer)) between 1 and 80),
  verdict text not null check (verdict in ('right', 'wrong', 'unsure')),
  reader_pick text not null check (reader_pick in ('brand', 'no_clear_pick')),
  reader_brand text,
  rules_version text,
  answer_hash text not null,
  expected_pick text check (expected_pick in ('brand', 'no_clear_pick')),
  expected_brand text check (expected_brand is null or char_length(expected_brand) between 1 and 80),
  note text check (note is null or char_length(note) <= 1000),
  reviewed_at timestamptz not null,
  imported_at timestamptz not null default now(),
  imported_by text not null default coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), session_user),
  unique (sheet_id, client_key, call_source, call_id),
  check ((verdict = 'unsure') = (expected_pick is null)),
  check ((expected_pick = 'brand') is not distinct from (expected_brand is not null) or expected_pick is null),
  check (expected_pick is not null or expected_brand is null),
  check ((reader_pick = 'brand') = (reader_brand is not null)),
  -- right = the reader's call; wrong = a different call.
  check (verdict <> 'right' or (expected_pick = reader_pick and lower(coalesce(expected_brand, '')) = lower(coalesce(reader_brand, '')))),
  check (verdict <> 'wrong' or not (expected_pick = reader_pick and lower(coalesce(expected_brand, '')) = lower(coalesce(reader_brand, ''))))
);
create index ai_answer_reviews_call_idx on command.ai_answer_reviews (client_key, call_source, call_id);
comment on table command.ai_answer_reviews is
  'A-12 expert check: an expert''s verdict on one answer reading from the weekly check sheet. right/wrong reviews override the reading (public.ai_answer_readings_reviewed) and are gold entries for the reader''s regression set. Written only by public.ai_answer_reviews_import.';
comment on column command.ai_answer_reviews.expected_pick is
  'The correct call: the reader''s call when verdict is right, the expert''s correction when wrong, null when unsure.';
comment on column command.ai_answer_reviews.answer_hash is
  'The reading''s answer_hash when the sheet was made. A review applies only while the answer text is unchanged.';

alter table command.ai_answer_reviews enable row level security;
-- Staff only. The membership check is there for the catalog guard (every client table has one); for staff it
-- is always true.
create policy staff_read on command.ai_answer_reviews
  for select to authenticated using (command.is_intofocus_admin() and command.can_read_client_key(client_key));
revoke all on command.ai_answer_reviews from public, anon, authenticated;
grant all on command.ai_answer_reviews to service_role;


-- The Monday set -------------------------------------------------------------------------------------------

create function public.ai_answer_review_set(p_families jsonb, p_to timestamptz default now(), p_days integer default 7,
                                            p_sample integer default 20, p_flip_cap integer default 20, p_seed text default null,
                                            p_question_types text[] default array['unbranded_discovery'])
returns table (kind text, client_key text, call_source text, call_id text, engine text, called_at timestamptz,
               read_at timestamptz, question_type text, question text, answer_text text, pick text,
               recommended_brand text, pick_rule smallint, pick_quote text, certainty text, certainty_reason text,
               escalated boolean, first_reading jsonb, model text, rules_version text, answer_hash text,
               family_named text[], flip_total bigint, sample_pool bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_seed text := coalesce(nullif(p_seed, ''), to_char(p_to, 'IYYY-"W"IW'));
begin
  if not (command.is_intofocus_admin() or private.is_backend_caller()) then
    raise exception 'Only IntoFocus staff can build the expert check sheet.' using errcode = '42501';
  end if;
  if p_families is null or jsonb_typeof(p_families) <> 'object' then
    raise exception 'families must be an object: {"<client_key>": ["Brand", ...]}';
  end if;
  return query
  with fam as (
    select e.key as client_key, array_agg(lower(btrim(v))) as names
    from jsonb_each(p_families) e
    cross join lateral jsonb_array_elements_text(case when jsonb_typeof(e.value) = 'array' then e.value else '[]'::jsonb end) v
    where btrim(v) <> ''
    group by e.key
  ),
  base as (
    select r.*
    from command.ai_answer_readings r
    join command.client_questions q on q.client_key = r.client_key and q.prompt_key = r.prompt_key
    where r.status = 'read' and r.reused_from is null and r.read_at < p_to
      and q.question_type = any (p_question_types)
      and not exists (select 1 from command.ai_answer_reviews v
                      where v.client_key = r.client_key and v.call_source = r.call_source and v.call_id = r.call_id
                        and v.answer_hash = r.answer_hash)
  ),
  named as (
    select b.client_key, b.call_source, b.call_id,
           array(select distinct x.brand
                 from jsonb_array_elements(b.brands_named) e
                 cross join lateral (select e->>'brand' as brand) x
                 where lower(btrim(x.brand)) = any (f.names)
                    or exists (select 1 from jsonb_array_elements_text(coalesce(e->'words', '[]'::jsonb)) w
                               where lower(btrim(w)) = any (f.names))
                 order by 1) as family_named,
           (lower(btrim(coalesce(b.recommended_brand, ''))) = any (f.names)
            or lower(btrim(coalesce(b.first_reading->>'recommended_brand', ''))) = any (f.names)) as family_pick
    from base b join fam f on f.client_key = b.client_key
  ),
  flips as (
    select b.*, n.family_named,
           row_number() over (order by b.called_at desc nulls last, b.client_key, b.call_source, b.call_id) as rn,
           count(*) over () as total
    from base b join named n using (client_key, call_source, call_id)
    where b.certainty = 'unsure' and (n.family_pick or cardinality(n.family_named) > 0)
  ),
  flip_set as (select * from flips where rn <= greatest(p_flip_cap, 0)),
  pool as (
    select b.*, n.family_named,
           row_number() over (order by md5(v_seed || '/' || b.client_key || '/' || b.call_source || '/' || b.call_id)) as rn,
           count(*) over () as total
    from base b left join named n using (client_key, call_source, call_id)
    where b.read_at >= p_to - make_interval(days => greatest(p_days, 1))
      and not exists (select 1 from flip_set s where s.client_key = b.client_key and s.call_source = b.call_source and s.call_id = b.call_id)
  ),
  picked as (
    select 'flip'::text as kind, s.client_key, s.call_source, s.call_id, s.family_named, s.rn from flip_set s
    union all
    select 'sample', p.client_key, p.call_source, p.call_id, p.family_named, p.rn from pool p where p.rn <= greatest(p_sample, 0)
  )
  select k.kind, r.client_key, r.call_source, r.call_id, r.engine, r.called_at, r.read_at, c.question_type,
         c.prompt_text, c.answer_text, r.pick, r.recommended_brand, r.pick_rule, r.pick_quote, r.certainty,
         r.certainty_reason, r.escalated, r.first_reading, r.model, r.rules_version, r.answer_hash,
         coalesce(k.family_named, '{}'::text[]),
         (select count(*) from flips), (select count(*) from pool)
  from picked k
  join command.ai_answer_readings r on r.client_key = k.client_key and r.call_source = k.call_source and r.call_id = k.call_id
  left join command.ai_answer_reader_calls c on c.client_key = r.client_key and c.call_source = r.call_source and c.call_id = r.call_id
  order by k.kind, k.rn;
end
$$;
comment on function public.ai_answer_review_set(jsonb, timestamptz, integer, integer, integer, text, text[]) is
  'A-12 expert check: the Monday set. flip = unsure readings that could change a client''s win (capped, flip_total for the overflow); sample = a repeatable random sample of the week''s readings. families = {"client_key": [brand family]}. IntoFocus staff or backend only.';

-- The importer ---------------------------------------------------------------------------------------------
-- Payload (the check sheet's "Copy my results"):
--   {"sheet": "a12-answer-review", "sheet_id": "2026-W50-...", "reviewer": "...", "reviewed_at": "<iso>",
--    "results": [{"call": "<client_key>/<call_source>/<call_id>", "verdict": "right|wrong|unsure",
--                 "correct": "<brand>" | "no clear pick" (wrong only), "note": "...",
--                 "shown": {"pick": "brand|no_clear_pick", "brand": "..." | null, "rv": "<rules_version>", "h": "<answer_hash>"}}, ...]}
-- Other keys (question type, engine) are ignored here and used by the gold-set script.

create function public.ai_answer_reviews_import(p_payload jsonb)
returns table (call text, verdict text, outcome text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  errs text[] := '{}';
  item jsonb; i int := 0; parts text[]; v text; corr text; note text; shown jsonb; cur record;
  v_sheet text; v_reviewer text; v_at timestamptz; seen text[] := '{}';
  e_pick text; e_brand text; s_pick text; s_brand text;
begin
  if not (command.is_intofocus_admin() or private.is_backend_caller()) then
    raise exception 'Only IntoFocus staff can save expert reviews.' using errcode = '42501';
  end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' or p_payload->>'sheet' is distinct from 'a12-answer-review' then
    raise exception 'This is not an A-12 check sheet result (expected "sheet": "a12-answer-review").';
  end if;
  v_sheet := btrim(coalesce(p_payload->>'sheet_id', ''));
  v_reviewer := btrim(coalesce(p_payload->>'reviewer', ''));
  if v_sheet = '' or char_length(v_sheet) > 80 then errs := errs || 'sheet_id is missing or longer than 80 characters'; end if;
  if v_reviewer = '' or char_length(v_reviewer) > 80 then errs := errs || 'reviewer is missing or longer than 80 characters'; end if;
  begin
    v_at := coalesce((p_payload->>'reviewed_at')::timestamptz, now());
  exception when others then errs := errs || 'reviewed_at is not a date and time'; end;
  if v_at > now() + interval '1 day' then errs := errs || 'reviewed_at is in the future'; end if;
  if jsonb_typeof(p_payload->'results') is distinct from 'array' or jsonb_array_length(p_payload->'results') = 0 then
    raise exception 'results is missing or empty.';
  end if;
  if jsonb_array_length(p_payload->'results') > 200 then
    raise exception 'results has % entries; at most 200 per import.', jsonb_array_length(p_payload->'results');
  end if;

  create temporary table if not exists pg_temp.a12_review_rows (
    client_key text, call_source text, call_id text, verdict text, reader_pick text, reader_brand text,
    rules_version text, answer_hash text, expected_pick text, expected_brand text, note text) on commit drop;
  truncate pg_temp.a12_review_rows;

  for item in select value from jsonb_array_elements(p_payload->'results') loop
    i := i + 1;
    parts := string_to_array(coalesce(item->>'call', ''), '/');
    v := lower(btrim(coalesce(item->>'verdict', '')));
    corr := nullif(btrim(coalesce(item->>'correct', '')), '');
    note := nullif(btrim(coalesce(item->>'note', '')), '');
    shown := item->'shown';
    if array_length(parts, 1) is distinct from 3 or parts[1] = '' or parts[3] = '' then
      errs := errs || format('result %s: call must be client_key/call_source/call_id', i); continue;
    end if;
    if item->>'call' = any (seen) then errs := errs || format('result %s: %s appears twice', i, item->>'call'); continue; end if;
    seen := seen || (item->>'call');
    if v not in ('right', 'wrong', 'unsure') then
      errs := errs || format('result %s (%s): verdict must be right, wrong or unsure', i, item->>'call'); continue;
    end if;
    if note is not null and char_length(note) > 1000 then errs := errs || format('result %s: note is longer than 1,000 characters', i); end if;
    select r.status, r.answer_hash, r.pick, r.recommended_brand into cur
    from command.ai_answer_readings r where r.client_key = parts[1] and r.call_source = parts[2] and r.call_id = parts[3];
    if not found then errs := errs || format('result %s: no reading for %s', i, item->>'call'); continue; end if;
    if cur.status <> 'read' then errs := errs || format('result %s (%s): the reading is %s, not read', i, item->>'call', cur.status); continue; end if;
    if jsonb_typeof(shown) is distinct from 'object' or coalesce(shown->>'h', '') = '' then
      errs := errs || format('result %s (%s): the sheet''s copy of the reading is missing', i, item->>'call'); continue;
    end if;
    if shown->>'h' <> cur.answer_hash then
      errs := errs || format('result %s (%s): the answer text changed since the sheet was made; leave it for next week''s sheet', i, item->>'call'); continue;
    end if;
    s_pick := shown->>'pick';
    s_brand := nullif(btrim(coalesce(shown->>'brand', '')), '');
    if s_pick not in ('brand', 'no_clear_pick') or ((s_pick = 'brand') <> (s_brand is not null)) then
      errs := errs || format('result %s (%s): the sheet''s copy of the reading is not valid', i, item->>'call'); continue;
    end if;
    if v = 'right' then
      if corr is not null then errs := errs || format('result %s (%s): "right" takes no correction', i, item->>'call'); continue; end if;
      e_pick := s_pick; e_brand := s_brand;
    elsif v = 'unsure' then
      if corr is not null then errs := errs || format('result %s (%s): "unsure" takes no correction', i, item->>'call'); continue; end if;
      e_pick := null; e_brand := null;
    else
      if corr is null then errs := errs || format('result %s (%s): "wrong" needs the correct brand or "no clear pick"', i, item->>'call'); continue; end if;
      if lower(regexp_replace(corr, '[\s_]+', ' ', 'g')) = 'no clear pick' then e_pick := 'no_clear_pick'; e_brand := null;
      else e_pick := 'brand'; e_brand := corr; end if;
      if e_brand is not null and char_length(e_brand) > 80 then errs := errs || format('result %s: the correct brand is longer than 80 characters', i); continue; end if;
      if e_pick = s_pick and lower(coalesce(e_brand, '')) = lower(coalesce(s_brand, '')) then
        errs := errs || format('result %s (%s): "wrong" but the correction is the reader''s own call', i, item->>'call'); continue;
      end if;
    end if;
    insert into pg_temp.a12_review_rows values (parts[1], parts[2], parts[3], v, s_pick, s_brand, nullif(shown->>'rv', ''),
                                                shown->>'h', e_pick, e_brand, note);
  end loop;

  if cardinality(errs) > 0 then
    raise exception 'Nothing saved. Fix these and paste again: %', array_to_string(errs[1:20], '; ')
      || case when cardinality(errs) > 20 then format(' (and %s more)', cardinality(errs) - 20) else '' end;
  end if;

  return query
  with ins as (
    insert into command.ai_answer_reviews (client_key, call_source, call_id, sheet_id, reviewer, verdict, reader_pick,
      reader_brand, rules_version, answer_hash, expected_pick, expected_brand, note, reviewed_at)
    select t.client_key, t.call_source, t.call_id, v_sheet, v_reviewer, t.verdict, t.reader_pick, t.reader_brand,
           t.rules_version, t.answer_hash, t.expected_pick, t.expected_brand, t.note, v_at
    from pg_temp.a12_review_rows t
    on conflict (sheet_id, client_key, call_source, call_id) do nothing
    returning ai_answer_reviews.client_key, ai_answer_reviews.call_source, ai_answer_reviews.call_id
  )
  select t.client_key || '/' || t.call_source || '/' || t.call_id, t.verdict,
         case when exists (select 1 from ins where ins.client_key = t.client_key and ins.call_source = t.call_source and ins.call_id = t.call_id)
              then 'saved' else 'already saved' end
  from pg_temp.a12_review_rows t
  order by 1;
end
$$;
comment on function public.ai_answer_reviews_import(jsonb) is
  'A-12 expert check: validate and save the check sheet''s results (all or nothing; the same sheet pasted twice saves once). IntoFocus staff or backend only.';

-- Readings with the expert's call applied ------------------------------------------------------------------

create function public.ai_answer_readings_reviewed(p_client_key text, p_from timestamptz, p_to timestamptz)
returns table (call_source text, call_id text, audit_run_id uuid, prompt_key text, question_type text,
               engine text, called_at timestamptz, status text, pick text, recommended_brand text,
               pick_rule smallint, pick_quote text, brands_named jsonb, model text, reader_version text,
               read_at timestamptz, certainty text, pick_source text, reader_pick text, reader_brand text,
               expert_verdict text, reviewed_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.call_source, r.call_id, r.audit_run_id, r.prompt_key, q.question_type, r.engine, r.called_at, r.status,
         coalesce(v.expected_pick, r.pick),
         case when v.id is not null then v.expected_brand else r.recommended_brand end,
         r.pick_rule, r.pick_quote, r.brands_named, r.model, r.reader_version, r.read_at, r.certainty,
         case when v.id is not null then 'expert' else 'reader' end,
         r.pick, r.recommended_brand, v.verdict, v.reviewed_at
  from command.ai_answer_readings r
  left join command.client_questions q on q.client_key = r.client_key and q.prompt_key = r.prompt_key
  left join lateral (
    select x.id, x.verdict, x.expected_pick, x.expected_brand, x.reviewed_at
    from command.ai_answer_reviews x
    where x.client_key = r.client_key and x.verdict in ('right', 'wrong') and x.answer_hash = r.answer_hash
      and ((x.call_source = r.call_source and x.call_id = r.call_id)
           or r.reused_from = x.client_key || '/' || x.call_source || '/' || x.call_id)
    order by x.reviewed_at desc, x.id desc
    limit 1
  ) v on r.status = 'read'
  where r.client_key = p_client_key and command.can_read_client_key(p_client_key)
    and r.called_at >= p_from and r.called_at < p_to
  order by r.called_at, r.call_id
$$;
comment on function public.ai_answer_readings_reviewed(text, timestamptz, timestamptz) is
  'A-12: one client''s answer readings with the latest expert right/wrong review applied (pick_source expert or reader; reader_pick and reader_brand keep the reader''s call). What the dashboard reads when A-12 figures switch. IntoFocus staff and the client''s own members only.';

revoke all on function public.ai_answer_review_set(jsonb, timestamptz, integer, integer, integer, text, text[]) from public, anon;
revoke all on function public.ai_answer_reviews_import(jsonb) from public, anon;
revoke all on function public.ai_answer_readings_reviewed(text, timestamptz, timestamptz) from public, anon;
grant execute on function public.ai_answer_review_set(jsonb, timestamptz, integer, integer, integer, text, text[]) to authenticated, service_role;
grant execute on function public.ai_answer_reviews_import(jsonb) to authenticated, service_role;
grant execute on function public.ai_answer_readings_reviewed(text, timestamptz, timestamptz) to authenticated, service_role;

commit;

notify pgrst, 'reload schema';
