-- APPLIED to production: see the line "Applied:" at the end of this header.
--
-- FDD A-14 (Brian Magazu, DM, 8 Dec 2026): "Raise the cap to 30 for now and see if we can get it to
-- categorize the 'unsure' answers such that a decision by me affects others, which are then updated
-- accordingly." Unsure answers are sorted into a small set of named groups (the kind of doubt the reader
-- had). Each Monday the check sheet shows one row per group: what the doubt is, how many answers share it,
-- a representative answer and three more examples. Brian's decision on a group becomes a versioned group
-- rule that settles every answer in the group, and every later answer that falls into it.
-- Spec: docs/answer-brand-reader.md, "Group decisions".
--
-- How a decision propagates: a deterministic override applied when readings are read, not a change to the
-- reader's instructions. The reading rows are never rewritten. A rule says, for every still-unsure reading
-- that falls into its group: "the reader's call stands" or "no clear pick". (A third choice, "needs a new
-- reader rule", stores Brian's wording as a proposal and changes nothing until it is added to the reader
-- rules, which bumps the rules version and re-reads through the Batch job.) Why: the effect is exact and
-- known before and after (the importer returns how many answers it settled), it costs nothing to apply,
-- it is undone by retiring one row, and it cannot move answers outside the group, where a reworded reader
-- prompt re-reads every answer and can shift sure ones too.
--
-- ADDITIVE ONLY. It creates new objects. No existing table, view, function, grant or row is changed or
-- deleted (the importer adds rows to command.ai_answer_reviews, the existing review table, through the same
-- columns and checks as public.ai_answer_reviews_import).
--
--   1. table command.ai_answer_unsure_groups: the group definitions, versioned (groups_version, group_key).
--      A reading falls into the first group, by priority, whose pick, deciding rule and reason pattern (a
--      case-blind regular expression on the reader's certainty_reason) match. Version g1 has ten groups;
--      the last group for each kind of call has no pattern, so every unsure reading has a group. A changed
--      definition is a new version: old rules keep matching under the version they were decided on.
--   2. function command.ai_answer_unsure_group(version, pick, pick_rule, reason): the group key.
--   3. table command.ai_answer_group_rules: one row per decision. decision reader_stands, no_clear_pick or
--      reader_rule; rule_text (the plain sentence Brian saw or wrote); rule_version counts decisions on the
--      same group (1, 2, ...); status active (applies), proposed (reader_rule: waits to enter the reader
--      rules, applies nothing) or retired (with who, when and why). One active or proposed rule per group
--      and version; a new decision retires the one before. Question types it applies to (default Unbranded
--      Discovery, decision 218). Applies to every client.
--   4. table command.ai_answer_group_rule_hits: the audit trail. Each reading a rule settled: the reader's
--      call and the settled call, with the answer hash. Written when the decision is saved and topped up at
--      each later import (public.ai_answer_group_rule_hits_refresh), so later matching answers are recorded
--      too. The live answer to "which rule changed this reading" is public.ai_answer_readings_settled.
--   5. function command.ai_answer_group_matches(client_key, from, to): every still-unsure reading an active
--      rule settles (no individual right/wrong review on it), with the rule. Backend only.
--   6. function public.ai_answer_group_set(families, to, cap, min_group, question_types, groups_version):
--      the sheet's rows. kind 'group': one row per group with at least min_group unsettled answers that
--      could change a win, largest first, with counts (all unsure, could change a win, by client: wins,
--      rival picks, no clear pick), a representative answer in full and three more examples. kind 'single':
--      could-change-a-win answers in smaller groups, newest first, filling the cap. Answers already
--      reviewed one by one, settled by a rule, or in a group with a proposed reader rule are left out.
--   7. function public.ai_answer_group_decisions_import(payload): saves the "groups" part of the sheet's
--      "Copy my results" block, all or nothing. Returns, per group, the rule id and version and how many
--      answers it settled now. Also saves the representative answer's review (right, wrong or unsure, as the
--      decision implies) in command.ai_answer_reviews, so it joins the gold set. Pasting twice saves once.
--   8. function public.ai_answer_group_rule_retire(rule_id, by, reason): undo one decision.
--   9. function public.ai_answer_group_rule_hits_refresh(): records later answers each active rule settles.
--  10. function public.ai_answer_readings_settled(client_key, from, to): public.ai_answer_readings_reviewed's
--      rows with active group rules applied after individual reviews: pick_source expert, group_rule or
--      reader; group_rule_id and group_key say which rule changed the reading. Client members can call it
--      (no reviewer names or notes returned).
--
-- Not in this migration: public.ai_answer_reading_outcomes (the win / loss function) still reads the
-- reader's call. Migration 20261208211600_ai_answer_outcomes_settled.sql changes it to read
-- public.ai_answer_readings_settled. That alters an existing function, so Brian Watson applies it.
--
-- Access: RLS on the three tables with a staff-only read policy and no grant to anon or authenticated. The
-- set, importer, retire and refresh functions run for IntoFocus staff or a backend connection (the Toolbelt
-- sheet wrench); anon executes nothing. All SECURITY DEFINER with an empty search_path.
--
-- Check after applying:
--   select groups_version, count(*) from command.ai_answer_unsure_groups group by 1;      -- g1 | 10
--   select count(*) from command.ai_answer_group_rules;                                 -- 0
--   select kind, count(*) from public.ai_answer_group_set(
--     (select jsonb_object_agg(client_key, b) from (select client_key, jsonb_agg(brand) b
--      from command.client_brand_family group by 1) x)) group by 1;                      -- group | 10
--
-- Undo (in this order; nothing else depends on these unless 20261208211600 was applied, in which case undo
-- that one first):
--   drop function if exists public.ai_answer_readings_settled(text, timestamptz, timestamptz);
--   drop function if exists public.ai_answer_group_rule_hits_refresh();
--   drop function if exists public.ai_answer_group_rule_retire(bigint, text, text);
--   drop function if exists public.ai_answer_group_decisions_import(jsonb);
--   drop function if exists public.ai_answer_group_set(jsonb, timestamptz, integer, integer, text[], text);
--   drop function if exists command.ai_answer_group_matches(text, timestamptz, timestamptz);
--   drop table if exists command.ai_answer_group_rule_hits;
--   drop table if exists command.ai_answer_group_rules;
--   drop function if exists command.ai_answer_unsure_group(text, text, smallint, text);
--   drop table if exists command.ai_answer_unsure_groups;
--   notify pgrst, 'reload schema';
-- Reviews the importer added to command.ai_answer_reviews stay (they are ordinary reviews; delete them by
-- note like 'Group decision:%' if wanted). Brian's group decisions would be lost: export them first
-- (select * from command.ai_answer_group_rules).
--
-- Applied: 8 Dec 2026 by the A-14 group-review worker (Claude) for Brian Watson, after the local database tests
-- passed, with Toolbelt apply_migration (Fender workspace Supabase connector), name ai_answer_review_groups;
-- recorded production version 20261208211332 (this file's name). Production only. The body sent was this
-- file from "begin;" without the begin/commit lines and comments. Checked after applying: 10 g1 groups, 0
-- rules; public.ai_answer_group_set as the backend returns 10 group rows covering all 1,268 unsure Unbranded
-- Discovery readings that could change a win (1,987 unsure in all).

begin;

-- 1. Group definitions ----------------------------------------------------------------------------------

create table command.ai_answer_unsure_groups (
  groups_version text not null check (char_length(groups_version) between 1 and 20),
  group_key text not null check (group_key ~ '^[a-z0-9_]{1,40}$'),
  priority smallint not null,
  label text not null check (char_length(label) between 1 and 120),
  question text not null check (char_length(question) between 1 and 600),
  match_pick text check (match_pick in ('brand', 'no_clear_pick')),
  match_rules smallint[],
  match_reason text,
  text_stands text not null check (char_length(text_stands) between 1 and 600),
  text_no_pick text check (text_no_pick is null or char_length(text_no_pick) between 1 and 600),
  created_at timestamptz not null default now(),
  primary key (groups_version, group_key),
  unique (groups_version, priority)
);
comment on table command.ai_answer_unsure_groups is
  'A-14: named groups of unsure answer readings (the kind of doubt the reader had), versioned. A reading falls into the first group by priority whose match_pick, match_rules and match_reason (case-blind regex on certainty_reason) all match. Brian decides a group once on the weekly check sheet (command.ai_answer_group_rules).';

-- Version g1 (8 Dec 2026), from the 1,268 unsure Unbranded Discovery readings that could change a win.
insert into command.ai_answer_unsure_groups
  (groups_version, group_key, priority, label, question, match_pick, match_rules, match_reason, text_stands, text_no_pick)
values
('g1', 'named_most', 10, 'No stated pick; one brand named far more than the rest',
 'The answer never says which to buy, but one brand is named at least twice as often as any other (rule 9). Does the brand named most count as the pick?',
 'brand', '{9}', null,
 'When an answer states no pick but names one brand at least twice as often as any other, that brand is the pick.',
 'Naming one brand most is not a pick: when the answer states no pick, it is no clear pick.'),
('g1', 'no_pick_one_leads', 20, 'No clear pick, though one brand leads',
 'The reader found no clear pick, but one brand is listed first, called "best overall" in a list, or leaned toward. Is "no clear pick" right?',
 'no_clear_pick', null,
 '(listed first|ranked first|first and|top label|labell?ed|best overall|best all|top pick|could (be read|read)|arguable|lean|implied|default|favou?r|gold standard|king|top recommendation)',
 'A brand listed first or carrying a "best" label, with no single stated pick, is not a pick: no clear pick.', null),
('g1', 'no_pick_other', 30, 'No clear pick, other doubts',
 'The reader found no clear pick and was unsure for another reason. Is "no clear pick" right?',
 'no_clear_pick', null, null,
 'These answers have no clear pick.', null),
('g1', 'generic_example', 40, 'Generic advice; the brand is only an example',
 'The answer recommends a type of product and names a brand only as an example of it. Does that brand count as the pick?',
 'brand', null,
 '(generic|as an example|example|brands like|no brand|without naming a brand|spec (description|profile)|product class)',
 'A brand named as the example of the recommended product type is the pick.',
 'A brand named only as an example of a product type is not a pick: no clear pick.'),
('g1', 'hedged', 50, 'Hedged pick ("probably", "I lean toward")',
 'The answer leans to one brand but hedges it. Does a hedged pick count?',
 'brand', null,
 '(probably|\mlean|hedg|tentative|ends by asking)',
 'A hedged pick ("probably", "I lean toward") still counts as the pick.',
 'A hedged pick does not count: no clear pick.'),
('g1', 'level_split', 60, 'Picks split by player level or age',
 'The answer picks different brands for different levels or ages (for example "X for beginners, Y for pros"). Does the reader''s pick stand?',
 'brand', null,
 '(beginner|intermediate|advanced|first[- ]time|\mpros?\M|professional|player level|skill level|experience|kids?\M|older|younger|\mage\M)',
 'When picks split by level or age, the reader''s pick stands.',
 'When picks split by level or age with no single default, there is no clear pick.'),
('g1', 'no_single_best', 70, '"No single best brand", then a default anyway',
 'The answer says there is no single best brand, then still names a best overall or default. Does that default count?',
 'brand', null,
 '(no (single|one|universal\w*)( \w+)? (best|brand|answer)|isn.t (one|a single)|not one best|no universally|no best|no one best)',
 'A best-overall or default pick counts even when the answer says there is no single best brand.',
 'When the answer says there is no single best brand, its labelled picks do not count: no clear pick.'),
('g1', 'budget_split', 80, 'Pick depends on budget, or is over budget',
 'The pick depends on budget, or the top pick costs more than the question allows and a cheaper brand is the fallback. Does the reader''s pick stand?',
 'brand', null,
 '(budget|over \$|under \$|\$[0-9]|price|fallback|cheaper|money|cost|afford|over the cap|exceeds)',
 'When the pick depends on budget, the reader''s pick stands.',
 'When the pick depends on budget with no single default, there is no clear pick.'),
('g1', 'label_vs_closing', 90, 'The "best" label and the closing disagree',
 'A "best" label or the opening names one brand, but the closing, bottom line or verdict names another or splits. Does the reader''s pick stand?',
 'brand', null,
 '(bottom line|final|verdict|summary|closing|conclusion|quick (pick|recommendation|answer|version)|short (answer|version)|tl;?dr|if i had to|one-liner|opening|opens|headline|what i.d buy|my pick)',
 'When the "best" label and the closing disagree, the reader''s pick stands.',
 'When the "best" label and the closing disagree, there is no clear pick.'),
('g1', 'several_best_for', 100, 'Several "best for" picks; the reader took one',
 'The answer gives several "best for" picks from different brands, and the reader took the best-overall or default one. Does it stand?',
 'brand', null, null,
 'With several "best for" picks, the best-overall or default one is the pick.',
 'Several "best for" picks from different brands with no single default: no clear pick.');

create function command.ai_answer_unsure_group(p_version text, p_pick text, p_rule smallint, p_reason text)
returns text
language sql stable set search_path = '' as $$
  select g.group_key
  from command.ai_answer_unsure_groups g
  where g.groups_version = p_version
    and (g.match_pick is null or g.match_pick = p_pick)
    and (g.match_rules is null or p_rule = any (g.match_rules))
    and (g.match_reason is null or coalesce(p_reason, '') ~* g.match_reason)
  order by g.priority
  limit 1
$$;
comment on function command.ai_answer_unsure_group(text, text, smallint, text) is
  'A-14: the group an unsure reading falls into under a groups version (first match by priority).';

-- 2. Group rules and their audit trail -------------------------------------------------------------------

create table command.ai_answer_group_rules (
  id bigint generated always as identity primary key,
  groups_version text not null,
  group_key text not null,
  rule_version integer not null check (rule_version >= 1),
  decision text not null check (decision in ('reader_stands', 'no_clear_pick', 'reader_rule')),
  rule_text text not null check (char_length(btrim(rule_text)) between 3 and 1000),
  question_types text[] not null default array['unbranded_discovery'] check (cardinality(question_types) >= 1),
  status text not null check (status in ('active', 'proposed', 'retired')),
  sheet_id text not null check (char_length(sheet_id) between 1 and 80),
  reviewer text not null check (char_length(btrim(reviewer)) between 1 and 80),
  example_call text,
  shown_count integer,
  settled_at_decision integer,
  note text check (note is null or char_length(note) <= 1000),
  decided_at timestamptz not null,
  imported_at timestamptz not null default now(),
  imported_by text not null default coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), session_user),
  retired_at timestamptz,
  retired_by text,
  retired_reason text,
  foreign key (groups_version, group_key) references command.ai_answer_unsure_groups (groups_version, group_key),
  unique (groups_version, group_key, rule_version),
  unique (sheet_id, groups_version, group_key),
  -- reader_rule decisions never apply by themselves: proposed until retired.
  check (status = 'retired' or (decision = 'reader_rule') = (status = 'proposed')),
  check ((status = 'retired') = (retired_at is not null))
);
create unique index ai_answer_group_rules_one_open on command.ai_answer_group_rules (groups_version, group_key)
  where status in ('active', 'proposed');
comment on table command.ai_answer_group_rules is
  'A-14: an expert''s decision on a group of unsure readings. active rules settle every still-unsure reading in the group (reader_stands: the reader''s call; no_clear_pick), now and later, for every client, in the question types listed. proposed = a new reader rule waiting to enter the reader''s instructions. Written by public.ai_answer_group_decisions_import; undone by public.ai_answer_group_rule_retire.';

create table command.ai_answer_group_rule_hits (
  rule_id bigint not null references command.ai_answer_group_rules (id),
  client_key text not null references command.client_organizations (client_key),
  call_source text not null,
  call_id text not null,
  answer_hash text not null,
  reader_pick text,
  reader_brand text,
  settled_pick text,
  settled_brand text,
  recorded_at timestamptz not null default now(),
  primary key (rule_id, client_key, call_source, call_id, answer_hash)
);
create index ai_answer_group_rule_hits_call_idx on command.ai_answer_group_rule_hits (client_key, call_source, call_id);
comment on table command.ai_answer_group_rule_hits is
  'A-14 audit trail: each reading a group rule settled, with the reader''s call and the settled call. Recorded when the decision is saved and at each later import (public.ai_answer_group_rule_hits_refresh).';

alter table command.ai_answer_unsure_groups enable row level security;
alter table command.ai_answer_group_rules enable row level security;
alter table command.ai_answer_group_rule_hits enable row level security;
-- Staff only, and no grant to signed-in users, so these policies are for the catalog guard (every client table
-- has a membership read policy). Groups and rules apply to every client, so reading them needs every client.
create policy staff_read on command.ai_answer_unsure_groups for select to authenticated using (command.is_intofocus_admin()
  and (select coalesce(bool_and(command.can_read_client_key(o.client_key)), true) from command.client_organizations o));
create policy staff_read on command.ai_answer_group_rules for select to authenticated using (command.is_intofocus_admin()
  and (select coalesce(bool_and(command.can_read_client_key(o.client_key)), true) from command.client_organizations o));
create policy staff_read on command.ai_answer_group_rule_hits
  for select to authenticated using (command.is_intofocus_admin() and command.can_read_client_key(client_key));
revoke all on command.ai_answer_unsure_groups, command.ai_answer_group_rules, command.ai_answer_group_rule_hits
  from public, anon, authenticated;
grant all on command.ai_answer_unsure_groups, command.ai_answer_group_rules, command.ai_answer_group_rule_hits to service_role;
revoke all on function command.ai_answer_unsure_group(text, text, smallint, text) from public, anon, authenticated;
grant execute on function command.ai_answer_unsure_group(text, text, smallint, text) to service_role;

-- 3. What the active rules settle --------------------------------------------------------------------------

create function command.ai_answer_group_matches(p_client_key text default null, p_from timestamptz default null,
                                                p_to timestamptz default null)
returns table (client_key text, call_source text, call_id text, answer_hash text, rule_id bigint, group_key text,
               decision text, reader_pick text, reader_brand text, settled_pick text, settled_brand text)
language sql stable security definer set search_path = '' as $$
  with ver as (
    select distinct g.groups_version from command.ai_answer_group_rules g where g.status = 'active'
  ),
  c as (
    select r.client_key, r.call_source, r.call_id, r.answer_hash, r.pick, r.recommended_brand, q.question_type,
           v.groups_version,
           command.ai_answer_unsure_group(v.groups_version, r.pick, r.pick_rule, r.certainty_reason) as gk
    from command.ai_answer_readings r
    join command.client_questions q on q.client_key = r.client_key and q.prompt_key = r.prompt_key
    cross join ver v
    where r.status = 'read' and r.certainty = 'unsure'
      and (p_client_key is null or r.client_key = p_client_key)
      and (p_from is null or r.called_at >= p_from)
      and (p_to is null or r.called_at < p_to)
      -- An individual right/wrong review wins over a group rule.
      and not exists (select 1 from command.ai_answer_reviews x
                      where x.client_key = r.client_key and x.verdict in ('right', 'wrong') and x.answer_hash = r.answer_hash
                        and ((x.call_source = r.call_source and x.call_id = r.call_id)
                             or r.reused_from = x.client_key || '/' || x.call_source || '/' || x.call_id))
  )
  select distinct on (c.client_key, c.call_source, c.call_id)
         c.client_key, c.call_source, c.call_id, c.answer_hash, g.id, g.group_key, g.decision, c.pick, c.recommended_brand,
         case when g.decision = 'no_clear_pick' then 'no_clear_pick' else c.pick end,
         case when g.decision = 'no_clear_pick' then null else c.recommended_brand end
  from c
  join command.ai_answer_group_rules g
    on g.status = 'active' and g.groups_version = c.groups_version and g.group_key = c.gk
   and c.question_type = any (g.question_types)
  order by c.client_key, c.call_source, c.call_id, g.decided_at desc, g.id desc
$$;
comment on function command.ai_answer_group_matches(text, timestamptz, timestamptz) is
  'A-14: every still-unsure reading an active group rule settles (readings with an individual right/wrong review are left to that review), with the settled call. Backend only.';
revoke all on function command.ai_answer_group_matches(text, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function command.ai_answer_group_matches(text, timestamptz, timestamptz) to service_role;

-- 4. The sheet's group rows --------------------------------------------------------------------------------

create function public.ai_answer_group_set(p_families jsonb, p_to timestamptz default now(), p_cap integer default 30,
                                           p_min_group integer default 5,
                                           p_question_types text[] default array['unbranded_discovery'],
                                           p_groups_version text default null)
returns table (kind text, groups_version text, group_key text, label text, question text, match_pick text,
               text_stands text, text_no_pick text, n_unsure bigint, n_flip bigint, by_client jsonb,
               client_key text, call_source text, call_id text, engine text, called_at timestamptz,
               question_type text, question_text text, answer_text text, pick text, recommended_brand text,
               pick_rule smallint, pick_quote text, certainty_reason text, escalated boolean, first_reading jsonb,
               model text, rules_version text, answer_hash text, brands_named jsonb, family_named text[],
               examples jsonb, flip_total bigint, groups_total bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_ver text;
begin
  if not (command.is_intofocus_admin() or private.is_backend_caller()) then
    raise exception 'Only IntoFocus staff can build the expert check sheet.' using errcode = '42501';
  end if;
  if p_families is null or jsonb_typeof(p_families) <> 'object' then
    raise exception 'families must be an object: {"<client_key>": ["Brand", ...]}';
  end if;
  v_ver := coalesce(nullif(p_groups_version, ''),
                    (select g.groups_version from command.ai_answer_unsure_groups g
                     group by g.groups_version order by max(g.created_at) desc, g.groups_version desc limit 1));
  if not exists (select 1 from command.ai_answer_unsure_groups g where g.groups_version = v_ver) then
    raise exception 'Unknown groups version %', v_ver;
  end if;
  return query
  with fam as (
    select e.key as client_key, array_agg(lower(btrim(v))) as names,
           array_agg(btrim(regexp_replace(lower(v), '[^a-z0-9]+', ' ', 'g'))) as keys
    from jsonb_each(p_families) e
    cross join lateral jsonb_array_elements_text(case when jsonb_typeof(e.value) = 'array' then e.value else '[]'::jsonb end) v
    where btrim(v) <> ''
    group by e.key
  ),
  settled as (select m.client_key, m.call_source, m.call_id from command.ai_answer_group_matches() m),
  base as (
    select r.*, q.question_type,
           command.ai_answer_unsure_group(v_ver, r.pick, r.pick_rule, r.certainty_reason) as gk
    from command.ai_answer_readings r
    join command.client_questions q on q.client_key = r.client_key and q.prompt_key = r.prompt_key
    where r.status = 'read' and r.certainty = 'unsure' and r.reused_from is null and r.read_at < p_to
      and q.question_type = any (p_question_types)
      and not exists (select 1 from command.ai_answer_reviews v
                      where v.client_key = r.client_key and v.call_source = r.call_source and v.call_id = r.call_id
                        and v.answer_hash = r.answer_hash)
      and not exists (select 1 from settled s
                      where s.client_key = r.client_key and s.call_source = r.call_source and s.call_id = r.call_id)
  ),
  open_base as (
    -- A group with a proposed reader rule waits for the re-read; it is not asked again.
    select b.* from base b
    where not exists (select 1 from command.ai_answer_group_rules g
                      where g.status = 'proposed' and g.groups_version = v_ver and g.group_key = b.gk)
  ),
  marked as (
    select b.*,
           array(select distinct x.brand
                 from jsonb_array_elements(b.brands_named) e
                 cross join lateral (select e->>'brand' as brand) x
                 where lower(btrim(x.brand)) = any (f.names)
                    or exists (select 1 from jsonb_array_elements_text(coalesce(e->'words', '[]'::jsonb)) w
                               where lower(btrim(w)) = any (f.names))
                 order by 1) as fam_named,
           (lower(btrim(coalesce(b.recommended_brand, ''))) = any (f.names)
            or lower(btrim(coalesce(b.first_reading->>'recommended_brand', ''))) = any (f.names)) as fam_pick,
           coalesce(b.pick = 'brand' and btrim(regexp_replace(lower(b.recommended_brand), '[^a-z0-9]+', ' ', 'g')) = any (f.keys), false) as is_win
    from open_base b
    left join fam f on f.client_key = b.client_key
  ),
  flagged as (
    select m.*, coalesce(m.fam_pick or cardinality(m.fam_named) > 0, false) as is_flip from marked m
  ),
  per_client as (
    select f.gk, f.client_key,
           jsonb_build_object('unsure', count(*), 'flip', count(*) filter (where f.is_flip),
                              'win', count(*) filter (where f.is_win),
                              'rival', count(*) filter (where f.pick = 'brand' and not f.is_win),
                              'no_clear_pick', count(*) filter (where f.pick = 'no_clear_pick')) as j
    from flagged f group by f.gk, f.client_key
  ),
  grp as (
    select f.gk, count(*) as n_unsure, count(*) filter (where f.is_flip) as n_flip
    from flagged f group by f.gk
  ),
  shown_groups as (
    select g.*, row_number() over (order by g.n_flip desc, g.n_unsure desc, g.gk) as rn
    from grp g where g.n_flip >= greatest(p_min_group, 1)
  ),
  capped_groups as (select * from shown_groups where rn <= greatest(p_cap, 0)),
  reps as (
    select distinct on (f.gk) f.gk, f.client_key, f.call_source, f.call_id
    from flagged f join capped_groups c on c.gk = f.gk
    where f.is_flip
    order by f.gk, (f.pick_quote is not null) desc, f.called_at desc nulls last, f.call_id
  ),
  examples as (
    select e.gk, jsonb_agg(jsonb_build_object('call', e.client_key || '/' || e.call_source || '/' || e.call_id,
                                              'client', e.client_key, 'engine', e.engine, 'pick', e.pick,
                                              'brand', e.recommended_brand, 'rule', e.pick_rule,
                                              'why', e.certainty_reason, 'prompt_key', e.prompt_key)
                           order by e.ord) as j
    from (
      select f.*, row_number() over (partition by f.gk order by md5(f.client_key || '/' || f.call_id)) as ord
      from (select distinct on (f.gk, f.prompt_key) f.*
            from flagged f join capped_groups c on c.gk = f.gk
            where f.is_flip and not exists (select 1 from reps r where r.client_key = f.client_key
                                            and r.call_source = f.call_source and r.call_id = f.call_id)
            order by f.gk, f.prompt_key, md5(f.client_key || '/' || f.call_id)) f
    ) e
    where e.ord <= 3
    group by e.gk
  ),
  singles as (
    select f.*, row_number() over (order by f.called_at desc nulls last, f.client_key, f.call_source, f.call_id) as rn
    from flagged f
    where f.is_flip and not exists (select 1 from shown_groups s where s.gk = f.gk)
  ),
  picked as (
    select 'group'::text as kind, r.gk, r.client_key, r.call_source, r.call_id, c.rn as ord
    from reps r join capped_groups c on c.gk = r.gk
    union all
    select 'single', s.gk, s.client_key, s.call_source, s.call_id, 1000 + s.rn
    from singles s
    where s.rn <= greatest(p_cap - (select count(*) from capped_groups), 0)
  )
  select k.kind, v_ver, k.gk, d.label, d.question, d.match_pick, d.text_stands, d.text_no_pick,
         case when k.kind = 'group' then g.n_unsure else null end,
         case when k.kind = 'group' then g.n_flip else null end,
         case when k.kind = 'group' then (select jsonb_object_agg(p.client_key, p.j) from per_client p where p.gk = k.gk) else null end,
         f.client_key, f.call_source, f.call_id, f.engine, f.called_at, f.question_type, c.prompt_text, c.answer_text,
         f.pick, f.recommended_brand, f.pick_rule, f.pick_quote, f.certainty_reason, f.escalated, f.first_reading,
         f.model, f.rules_version, f.answer_hash, f.brands_named, f.fam_named,
         case when k.kind = 'group' then coalesce((select x.j from examples x where x.gk = k.gk), '[]'::jsonb) else null end,
         (select count(*) from flagged x where x.is_flip),
         (select count(*) from shown_groups)
  from picked k
  join flagged f on f.client_key = k.client_key and f.call_source = k.call_source and f.call_id = k.call_id
  join command.ai_answer_unsure_groups d on d.groups_version = v_ver and d.group_key = k.gk
  left join grp g on g.gk = k.gk
  left join command.ai_answer_reader_calls c on c.client_key = f.client_key and c.call_source = f.call_source and c.call_id = f.call_id
  order by k.ord;
end
$$;
comment on function public.ai_answer_group_set(jsonb, timestamptz, integer, integer, text[], text) is
  'A-14: the check sheet''s group rows (one per group of unsure readings that could change a win, with counts, a representative answer and examples) and single rows (answers in small groups), at most p_cap rows. IntoFocus staff or backend only.';

-- 5. Saving group decisions ----------------------------------------------------------------------------------
-- Payload: the check sheet's "Copy my results" block. This function reads only its "groups" part:
--   {"sheet": "a12-answer-review", "sheet_id": "...", "reviewer": "...", "reviewed_at": "<iso>",
--    "groups": [{"group": "<group_key>", "gv": "<groups_version>", "decision": "reader_stands|no_clear_pick|reader_rule",
--                "rule": "<plain sentence>", "note": "...", "types": ["unbranded_discovery"], "n": <count shown>,
--                "example": {"call": "<client_key>/<call_source>/<call_id>",
--                            "shown": {"pick": "...", "brand": "...", "rv": "...", "h": "..."}}}, ...]}

create function public.ai_answer_group_decisions_import(p_payload jsonb)
returns table (group_key text, decision text, rule_id bigint, rule_version integer, status text, outcome text,
               settled integer, example_review text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  errs text[] := '{}';
  item jsonb; i int := 0; v_sheet text; v_reviewer text; v_at timestamptz; seen text[] := '{}';
  gv text; gk text; dec text; txt text; note text; types text[]; d record; ex jsonb; parts text[];
  cur record; v_id bigint; v_rv int; v_status text; n int; ex_out text; prev_id bigint;
  e_pick text; e_brand text; s_pick text; s_brand text; verdict text;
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
  if jsonb_typeof(p_payload->'groups') is distinct from 'array' or jsonb_array_length(p_payload->'groups') = 0 then
    raise exception 'groups is missing or empty.';
  end if;
  if jsonb_array_length(p_payload->'groups') > 50 then
    raise exception 'groups has % entries; at most 50 per import.', jsonb_array_length(p_payload->'groups');
  end if;

  create temporary table if not exists pg_temp.a14_group_rows (
    ord int, groups_version text, group_key text, decision text, rule_text text, note text, types text[],
    shown_count int, example jsonb) on commit drop;
  truncate pg_temp.a14_group_rows;

  for item in select value from jsonb_array_elements(p_payload->'groups') loop
    i := i + 1;
    gk := btrim(coalesce(item->>'group', ''));
    gv := btrim(coalesce(item->>'gv', ''));
    dec := lower(btrim(coalesce(item->>'decision', '')));
    txt := btrim(coalesce(item->>'rule', ''));
    note := nullif(btrim(coalesce(item->>'note', '')), '');
    if gk = '' or gv = '' then errs := errs || format('group %s: group and gv are required', i); continue; end if;
    if (gv || '/' || gk) = any (seen) then errs := errs || format('group %s (%s): appears twice', i, gk); continue; end if;
    seen := seen || (gv || '/' || gk);
    select * into d from command.ai_answer_unsure_groups u where u.groups_version = gv and u.group_key = gk;
    if not found then errs := errs || format('group %s: no group %s in version %s', i, gk, gv); continue; end if;
    if dec not in ('reader_stands', 'no_clear_pick', 'reader_rule') then
      errs := errs || format('group %s (%s): decision must be reader_stands, no_clear_pick or reader_rule', i, gk); continue;
    end if;
    if char_length(txt) < 3 or char_length(txt) > 1000 then
      errs := errs || format('group %s (%s): the rule needs a sentence (3 to 1,000 characters)', i, gk); continue;
    end if;
    if note is not null and char_length(note) > 1000 then errs := errs || format('group %s: note is longer than 1,000 characters', i); continue; end if;
    if jsonb_typeof(item->'types') = 'array' and jsonb_array_length(item->'types') > 0 then
      select array_agg(t) into types from jsonb_array_elements_text(item->'types') t;
      if exists (select 1 from unnest(types) t where t not in ('unbranded_discovery', 'branded_consideration', 'brand_associated_discovery')) then
        errs := errs || format('group %s (%s): unknown question type', i, gk); continue;
      end if;
    else
      types := array['unbranded_discovery'];
    end if;
    insert into pg_temp.a14_group_rows values (i, gv, gk, dec, txt, note, types,
      case when (item->>'n') ~ '^[0-9]{1,9}$' then (item->>'n')::int else null end, item->'example');
  end loop;

  if cardinality(errs) > 0 then
    raise exception 'Nothing saved. Fix these and paste again: %', array_to_string(errs[1:20], '; ')
      || case when cardinality(errs) > 20 then format(' (and %s more)', cardinality(errs) - 20) else '' end;
  end if;

  for cur in select * from pg_temp.a14_group_rows order by ord loop
    ex_out := null;
    select g.id, g.rule_version, g.status into v_id, v_rv, v_status from command.ai_answer_group_rules g
    where g.sheet_id = v_sheet and g.groups_version = cur.groups_version and g.group_key = cur.group_key;
    if found then
      group_key := cur.group_key; decision := cur.decision; rule_id := v_id; rule_version := v_rv; status := v_status;
      outcome := 'already saved'; settled := (select count(*) from command.ai_answer_group_rule_hits h where h.rule_id = v_id);
      example_review := null;
      return next; continue;
    end if;
    select g.id into prev_id from command.ai_answer_group_rules g
    where g.groups_version = cur.groups_version and g.group_key = cur.group_key and g.status in ('active', 'proposed');
    if prev_id is not null then
      update command.ai_answer_group_rules g set status = 'retired', retired_at = now(), retired_by = v_reviewer,
             retired_reason = 'replaced by a later decision on sheet ' || v_sheet
      where g.id = prev_id;
    end if;
    v_rv := coalesce((select max(g.rule_version) from command.ai_answer_group_rules g
                      where g.groups_version = cur.groups_version and g.group_key = cur.group_key), 0) + 1;
    v_status := case when cur.decision = 'reader_rule' then 'proposed' else 'active' end;
    insert into command.ai_answer_group_rules (groups_version, group_key, rule_version, decision, rule_text, question_types,
      status, sheet_id, reviewer, example_call, shown_count, note, decided_at)
    values (cur.groups_version, cur.group_key, v_rv, cur.decision, cur.rule_text, cur.types, v_status, v_sheet, v_reviewer,
            nullif(cur.example->>'call', ''), cur.shown_count, cur.note, v_at)
    returning id into v_id;

    -- Audit trail: every reading the rule settles now.
    insert into command.ai_answer_group_rule_hits (rule_id, client_key, call_source, call_id, answer_hash, reader_pick,
      reader_brand, settled_pick, settled_brand)
    select m.rule_id, m.client_key, m.call_source, m.call_id, m.answer_hash, m.reader_pick, m.reader_brand, m.settled_pick, m.settled_brand
    from command.ai_answer_group_matches() m where m.rule_id = v_id
    on conflict do nothing;
    get diagnostics n = row_count;
    update command.ai_answer_group_rules g set settled_at_decision = n where g.id = v_id;

    -- The representative answer's own review (gold set): reader_stands = right; no_clear_pick = wrong unless the
    -- reader already said no clear pick; reader_rule = unsure. Skipped if its text changed since the sheet.
    ex := cur.example;
    parts := string_to_array(coalesce(ex->>'call', ''), '/');
    if ex is null or jsonb_typeof(ex) = 'null' then
      ex_out := null;
    elsif jsonb_typeof(ex) = 'object' and array_length(parts, 1) = 3 and jsonb_typeof(ex->'shown') = 'object' then
      s_pick := ex->'shown'->>'pick';
      s_brand := nullif(btrim(coalesce(ex->'shown'->>'brand', '')), '');
      if exists (select 1 from command.ai_answer_readings r where r.client_key = parts[1] and r.call_source = parts[2]
                 and r.call_id = parts[3] and r.status = 'read' and r.answer_hash = ex->'shown'->>'h')
         and s_pick in ('brand', 'no_clear_pick') and ((s_pick = 'brand') = (s_brand is not null)) then
        if cur.decision = 'reader_rule' then verdict := 'unsure'; e_pick := null; e_brand := null;
        elsif cur.decision = 'reader_stands' or s_pick = 'no_clear_pick' then verdict := 'right'; e_pick := s_pick; e_brand := s_brand;
        else verdict := 'wrong'; e_pick := 'no_clear_pick'; e_brand := null;
        end if;
        insert into command.ai_answer_reviews (client_key, call_source, call_id, sheet_id, reviewer, verdict, reader_pick,
          reader_brand, rules_version, answer_hash, expected_pick, expected_brand, note, reviewed_at)
        values (parts[1], parts[2], parts[3], v_sheet, v_reviewer, verdict, s_pick, s_brand, nullif(ex->'shown'->>'rv', ''),
                ex->'shown'->>'h', e_pick, e_brand,
                left(format('Group decision: %s (rule %s, %s v%s). %s', cur.group_key, v_id, cur.groups_version, v_rv,
                            coalesce(cur.note, '')), 1000), v_at)
        on conflict (sheet_id, client_key, call_source, call_id) do nothing;
        ex_out := verdict;
      else
        ex_out := 'skipped (answer changed or not found)';
      end if;
    end if;

    group_key := cur.group_key; decision := cur.decision; rule_id := v_id; rule_version := v_rv; status := v_status;
    outcome := 'saved'; settled := n; example_review := ex_out;
    return next;
  end loop;

  -- Later answers that earlier rules now settle join the audit trail too.
  perform public.ai_answer_group_rule_hits_refresh();
end
$$;

create function public.ai_answer_group_rule_hits_refresh()
returns integer
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not (command.is_intofocus_admin() or private.is_backend_caller()) then
    raise exception 'Only IntoFocus staff can refresh group rule hits.' using errcode = '42501';
  end if;
  insert into command.ai_answer_group_rule_hits (rule_id, client_key, call_source, call_id, answer_hash, reader_pick,
    reader_brand, settled_pick, settled_brand)
  select m.rule_id, m.client_key, m.call_source, m.call_id, m.answer_hash, m.reader_pick, m.reader_brand, m.settled_pick, m.settled_brand
  from command.ai_answer_group_matches() m
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end
$$;
comment on function public.ai_answer_group_rule_hits_refresh() is
  'A-14: records, in command.ai_answer_group_rule_hits, readings that active group rules settle and that are not yet recorded (answers read after the decision). Returns how many. IntoFocus staff or backend only.';

create function public.ai_answer_group_rule_retire(p_rule_id bigint, p_by text, p_reason text)
returns table (rule_id bigint, group_key text, was text, readings_released bigint)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare r record;
begin
  if not (command.is_intofocus_admin() or private.is_backend_caller()) then
    raise exception 'Only IntoFocus staff can retire a group rule.' using errcode = '42501';
  end if;
  if coalesce(btrim(p_by), '') = '' or coalesce(btrim(p_reason), '') = '' then
    raise exception 'Say who retires the rule and why.';
  end if;
  select * into r from command.ai_answer_group_rules g where g.id = p_rule_id;
  if not found then raise exception 'No group rule %', p_rule_id; end if;
  if r.status = 'retired' then raise exception 'Group rule % is already retired.', p_rule_id; end if;
  rule_id := r.id; group_key := r.group_key; was := r.status;
  readings_released := (select count(*) from command.ai_answer_group_matches() m where m.rule_id = r.id);
  update command.ai_answer_group_rules g set status = 'retired', retired_at = now(), retired_by = left(btrim(p_by), 80),
         retired_reason = left(btrim(p_reason), 500)
  where g.id = r.id;
  return next;
end
$$;
comment on function public.ai_answer_group_rule_retire(bigint, text, text) is
  'A-14: undo one group decision. Its readings go back to the reader''s call (and back on the sheet); the audit rows stay. IntoFocus staff or backend only.';

comment on function public.ai_answer_group_decisions_import(jsonb) is
  'A-14: save the check sheet''s group decisions (all or nothing; the same sheet pasted twice saves once). Each becomes a versioned group rule that settles every still-unsure reading in its group; returns how many it settled. IntoFocus staff or backend only.';

-- 6. Readings with expert reviews and group rules applied -------------------------------------------------

create function public.ai_answer_readings_settled(p_client_key text, p_from timestamptz, p_to timestamptz)
returns table (call_source text, call_id text, audit_run_id uuid, prompt_key text, question_type text,
               engine text, called_at timestamptz, status text, pick text, recommended_brand text,
               pick_rule smallint, pick_quote text, brands_named jsonb, model text, reader_version text,
               read_at timestamptz, certainty text, pick_source text, reader_pick text, reader_brand text,
               expert_verdict text, reviewed_at timestamptz, group_rule_id bigint, group_key text)
language sql stable security definer set search_path = '' as $$
  select v.call_source, v.call_id, v.audit_run_id, v.prompt_key, v.question_type, v.engine, v.called_at, v.status,
         case when v.pick_source = 'reader' and m.rule_id is not null then m.settled_pick else v.pick end,
         case when v.pick_source = 'reader' and m.rule_id is not null then m.settled_brand else v.recommended_brand end,
         v.pick_rule, v.pick_quote, v.brands_named, v.model, v.reader_version, v.read_at, v.certainty,
         case when v.pick_source = 'reader' and m.rule_id is not null then 'group_rule' else v.pick_source end,
         v.reader_pick, v.reader_brand, v.expert_verdict, v.reviewed_at,
         case when v.pick_source = 'reader' then m.rule_id end,
         case when v.pick_source = 'reader' then m.group_key end
  from public.ai_answer_readings_reviewed(p_client_key, p_from, p_to) v
  left join command.ai_answer_group_matches(p_client_key, p_from, p_to) m
    on m.call_source = v.call_source and m.call_id = v.call_id
  where command.can_read_client_key(p_client_key)
  order by v.called_at, v.call_id
$$;
comment on function public.ai_answer_readings_settled(text, timestamptz, timestamptz) is
  'A-12 / A-14: one client''s answer readings with the latest expert right/wrong review applied, then active group rules (pick_source expert, group_rule or reader; group_rule_id says which rule changed the reading). IntoFocus staff and the client''s own members only.';

revoke all on function public.ai_answer_group_set(jsonb, timestamptz, integer, integer, text[], text) from public, anon;
revoke all on function public.ai_answer_group_decisions_import(jsonb) from public, anon;
revoke all on function public.ai_answer_group_rule_hits_refresh() from public, anon;
revoke all on function public.ai_answer_group_rule_retire(bigint, text, text) from public, anon;
revoke all on function public.ai_answer_readings_settled(text, timestamptz, timestamptz) from public, anon;
grant execute on function public.ai_answer_group_set(jsonb, timestamptz, integer, integer, text[], text) to authenticated, service_role;
grant execute on function public.ai_answer_group_decisions_import(jsonb) to authenticated, service_role;
grant execute on function public.ai_answer_group_rule_hits_refresh() to authenticated, service_role;
grant execute on function public.ai_answer_group_rule_retire(bigint, text, text) to authenticated, service_role;
grant execute on function public.ai_answer_readings_settled(text, timestamptz, timestamptz) to authenticated, service_role;

commit;

notify pgrst, 'reload schema';
