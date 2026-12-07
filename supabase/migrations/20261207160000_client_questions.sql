-- APPLIED to production: see the line "Applied:" at the end of this header.
--
-- FDD A-08 (decisions 206 and 209): one question store for every client.
--
-- Before this file, each client's AI Search questions sat in its own table with its own shape:
-- Fender in command.fmic_ai_prompts (types only on command.fmic_ai_prompt_revisions, and none for
-- questions added since 18 Nov), Ledlenser in ledlenser.ai_prompts (read-only, every change a
-- migration). The Prompts editor and Battery Builder could save Fender's questions only.
--
-- ADDITIVE ONLY. It creates new objects and copies rows into them. No existing table, view,
-- function, grant or row is changed or deleted.
--   1. table command.client_questions: one row per client and question, keyed by the dashboard
--      client_key (command.client_organizations). Holds the wording, category, question type,
--      whether it is asked, and the collector settings the batteries need (prompt_kind,
--      probe_mode, probe_slots). A new client is new rows, never a new table or code branch.
--   2. table command.client_question_versions: every add, edit, remove and restore, as a full
--      copy of the question after the change (append-only), with who made it and which fields
--      changed. Version 1 of every copied question is the "import" row written here.
--   3. view command.client_question_battery: what the AI battery collectors read, in the column
--      names they already use (analytical_intent and headline_denominator come from the type).
--      Backend only.
--   4. function command.client_question_set_hash(client_key): the same hash as
--      command.fmic_ai_prompt_set_hash() / ledlenser.ai_prompt_set_hash(), over this store.
--   5. functions public.client_questions_list(client_key) (staff and the client's own members),
--      public.client_question_versions_list(client_key, key) (staff only), and the staff-only
--      writes public.client_question_save(...) and public.client_question_set_active(...).
--      Each write checks command.is_intofocus_admin() first (the 23 Nov login roles).
--   6. the copy: every row of command.fmic_ai_prompts (client fender) and ledlenser.ai_prompts
--      (client ledlenser), with their keys, wording, category, active flag and collector
--      settings unchanged. Types: Ledlenser from ai_prompts.analytical_intent; Fender from its
--      latest prompt revision (p01 to p67 on 7 Dec, wording identical to the prompt table). A row
--      with no stored type gets product_fact when it is a fact check, else unbranded_discovery
--      (only p68 on 7 Dec, an inactive "best electric guitar under $1,000" question).
--      product_fact_probe (a fact check's stored role) is the type product_fact on a probe row.
--
-- Question types (Brian Magazu, 3 Dec, decision 209), stored with the battery's existing names:
--   unbranded_discovery        "Unbranded shopping"
--   branded_consideration      "Branded consideration"
--   brand_associated_discovery "Brand-associated"
--   shopping_guidance          "Shopping guidance"
--   product_fact               "Product fact"
--
-- No run lock. The batteries (A-08 edits in docs/toolbelt-wrenches/) keep the questions a run
-- asked in the run's metadata when it starts, so an edit never changes a run in progress; it is
-- asked from the next run. The old per-client tables stay as they are and are no longer written
-- by the dashboard once the app change in the same PR is live; the batteries read this store
-- once their A-08 edits are saved in Toolbelt.
--
-- Access: both tables have RLS with a membership read policy (command.can_read_client_key) and no
-- grant to anon or authenticated, so signed-in users read only through the functions. The view
-- runs as the caller and is granted to service_role only. Nothing here is executable by anon.
--
-- Check after applying:
--   select client_key, count(*), count(*) filter (where active) from command.client_questions group by 1;
--     -- fender 68 / 64, ledlenser 32 / 32 on 7 Dec 2026 (checked after applying)
--   select command.client_question_set_hash('fender') = command.fmic_ai_prompt_set_hash(),
--          command.client_question_set_hash('ledlenser') = ledlenser.ai_prompt_set_hash();  -- true, true
--
-- Undo (in this order; nothing else depends on these):
--   drop function if exists public.client_question_set_active(text, text, boolean);
--   drop function if exists public.client_question_save(text, text, text, text, text);
--   drop function if exists public.client_question_versions_list(text, text);
--   drop function if exists public.client_questions_list(text);
--   drop function if exists command.client_question_set_hash(text);
--   drop view if exists command.client_question_battery;
--   drop table if exists command.client_question_versions;
--   drop table if exists command.client_questions;
--   notify pgrst, 'reload schema';
--
-- Applied: 7 Dec 2026 by Worker A-08 (Claude) for Brian Watson, with Toolbelt apply_migration
-- (Fender workspace Supabase connector), name client_questions. Production only; not applied to
-- the SANDBOX, MIRROR or CLAUDE copies.

begin;

create table command.client_questions (
  client_key text not null references command.client_organizations (client_key),
  prompt_key text not null,
  prompt_text text not null,
  category text not null,
  question_type text not null check (question_type in (
    'unbranded_discovery', 'branded_consideration', 'brand_associated_discovery',
    'shopping_guidance', 'product_fact')),
  prompt_kind text not null default 'commercial' check (prompt_kind in ('commercial', 'probe')),
  probe_mode text not null default 'fixed' check (probe_mode in ('fixed', 'rotating')),
  probe_slots integer,
  active boolean not null default true,
  version_no integer not null default 1,
  wording_since timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  updated_by uuid,
  primary key (client_key, prompt_key)
);
create unique index client_questions_wording_uq on command.client_questions (client_key, lower(prompt_text));
comment on table command.client_questions is
  'A-08: every client''s AI Search questions, one row per client and question (current version). Written only by the staff functions public.client_question_save / client_question_set_active.';
comment on column command.client_questions.question_type is
  'Unbranded shopping (unbranded_discovery), branded consideration, brand-associated (brand_associated_discovery), shopping guidance or product fact. Set by staff.';
comment on column command.client_questions.wording_since is
  'When the current wording started. Answers before it asked different words.';

create table command.client_question_versions (
  client_key text not null,
  prompt_key text not null,
  version_no integer not null,
  action text not null check (action in ('import', 'add', 'edit', 'remove', 'restore')),
  changed text[] not null default '{}',
  prompt_text text not null,
  category text not null,
  question_type text not null,
  prompt_kind text not null,
  probe_mode text not null,
  probe_slots integer,
  active boolean not null,
  edited_at timestamptz not null default now(),
  edited_by uuid,
  source text not null,
  primary key (client_key, prompt_key, version_no),
  foreign key (client_key, prompt_key) references command.client_questions (client_key, prompt_key)
);
comment on table command.client_question_versions is
  'A-08: append-only history of command.client_questions. Each row is the whole question after one change; changed lists the fields that changed (wording, category, type, active).';

alter table command.client_questions enable row level security;
alter table command.client_question_versions enable row level security;
create policy client_questions_member_read on command.client_questions
  for select to authenticated using (command.can_read_client_key(client_key));
create policy client_question_versions_member_read on command.client_question_versions
  for select to authenticated using (command.can_read_client_key(client_key));
revoke all on command.client_questions, command.client_question_versions from public, anon, authenticated;
grant all on command.client_questions, command.client_question_versions to service_role;

-- What the AI battery collectors read, in their existing column names.
create view command.client_question_battery with (security_invoker = true) as
select q.client_key, q.prompt_key, q.prompt_text, q.category, q.prompt_kind, q.active,
       case when q.question_type = 'product_fact' and q.prompt_kind = 'probe' then 'product_fact_probe'
            else q.question_type end as analytical_intent,
       case when q.question_type in ('unbranded_discovery', 'brand_associated_discovery', 'branded_consideration')
            then q.question_type else 'excluded' end as headline_denominator,
       q.probe_mode, q.probe_slots, q.question_type, q.version_no
from command.client_questions q;
comment on view command.client_question_battery is
  'A-08: the question list the AI battery collectors read (where client_key = ...). Backend only.';
revoke all on command.client_question_battery from public, anon, authenticated;
grant select on command.client_question_battery to service_role;

create function command.client_question_set_hash(p_client_key text) returns text
language sql stable set search_path = '' as $$
  select md5(string_agg(prompt_key || ':' || prompt_text, E'\n' order by prompt_key))
  from command.client_questions where client_key = p_client_key and active
$$;
revoke all on function command.client_question_set_hash(text) from public, anon, authenticated;
grant execute on function command.client_question_set_hash(text) to service_role;

-- Reads ---------------------------------------------------------------------------------------

create function public.client_questions_list(p_client_key text)
returns table (prompt_key text, prompt_text text, category text, question_type text, prompt_kind text,
               probe_mode text, active boolean, version_no integer, wording_since timestamptz,
               created_at timestamptz, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select q.prompt_key, q.prompt_text, q.category, q.question_type, q.prompt_kind, q.probe_mode, q.active,
         q.version_no, q.wording_since, q.created_at, q.updated_at
  from command.client_questions q
  where q.client_key = p_client_key and command.can_read_client_key(p_client_key)
  order by q.prompt_key
$$;
comment on function public.client_questions_list(text) is
  'A-08: a client''s questions for IntoFocus staff and the client''s own members; nothing for anyone else.';

create function public.client_question_versions_list(p_client_key text, p_prompt_key text)
returns table (prompt_key text, version_no integer, action text, changed text[], prompt_text text,
               category text, question_type text, active boolean, edited_at timestamptz, edited_by_name text)
language sql stable security definer set search_path = '' as $$
  select v.prompt_key, v.version_no, v.action, v.changed, v.prompt_text, v.category, v.question_type, v.active,
         v.edited_at, u.display_name
  from command.client_question_versions v
  left join command.user_profiles u on u.id = v.edited_by
  where v.client_key = p_client_key and (p_prompt_key is null or v.prompt_key = p_prompt_key)
    and command.is_intofocus_admin()
  order by v.prompt_key, v.version_no desc
$$;
comment on function public.client_question_versions_list(text, text) is
  'A-08: change history of a client''s questions (one key, or all when null). IntoFocus staff only.';

-- Writes (IntoFocus staff only) ----------------------------------------------------------------

-- Add (p_prompt_key null) or edit wording, category and type. Returns the key.
create function public.client_question_save(p_client_key text, p_prompt_key text, p_prompt_text text,
                                            p_category text, p_question_type text)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  old_row command.client_questions%rowtype; txt text; cat text; typ text; ts timestamptz := now();
  new_key text; prefix text; n int; changed text[] := '{}';
begin
  if not command.is_intofocus_admin() then
    raise exception 'Only IntoFocus staff can edit questions. Sign in and try again.' using errcode = '42501';
  end if;
  if not exists (select 1 from command.client_organizations where client_key = p_client_key) then
    raise exception 'Unknown client %.', p_client_key;
  end if;
  txt := btrim(regexp_replace(coalesce(p_prompt_text, ''), '\s+', ' ', 'g'));
  cat := lower(btrim(coalesce(p_category, '')));
  typ := coalesce(p_question_type, '');
  if length(txt) < 10 or length(txt) > 500 then raise exception 'A question must be 10 to 500 characters.'; end if;
  if cat !~ '^[a-z0-9][a-z0-9 _-]{0,39}$' then
    raise exception 'Category must be 1 to 40 letters, numbers, spaces, dashes or underscores.';
  end if;
  if typ not in ('unbranded_discovery', 'branded_consideration', 'brand_associated_discovery', 'shopping_guidance', 'product_fact') then
    raise exception 'Pick a question type.';
  end if;
  perform pg_advisory_xact_lock(hashtext('client_questions:' || p_client_key));
  if exists (select 1 from command.client_questions
             where client_key = p_client_key and lower(prompt_text) = lower(txt)
               and prompt_key is distinct from p_prompt_key) then
    raise exception 'Another question already has this exact wording.';
  end if;

  if p_prompt_key is null then
    select count(*) into n from command.client_questions where client_key = p_client_key and active;
    if n >= 99 then raise exception 'At most 99 questions can be asked.'; end if;
    -- The client's own key letter (p for Fender, l for Ledlenser), q for a client with none yet.
    -- Keys are never reused: removed questions keep theirs.
    select coalesce((select substring(prompt_key from '^([a-z]+)\d+$') from command.client_questions
                     where client_key = p_client_key and prompt_key ~ '^[a-z]+\d+$'
                     group by 1 order by count(*) desc, 1 limit 1), 'q') into prefix;
    select prefix || lpad((coalesce(max(substring(prompt_key from '^[a-z]+(\d+)$')::int), 0) + 1)::text, 2, '0')
      into new_key
      from command.client_questions where client_key = p_client_key and prompt_key ~ ('^' || prefix || '\d+$');
    insert into command.client_questions (client_key, prompt_key, prompt_text, category, question_type,
                                          wording_since, created_at, updated_at, updated_by)
    values (p_client_key, new_key, txt, cat, typ, ts, ts, ts, auth.uid());
    insert into command.client_question_versions (client_key, prompt_key, version_no, action, changed, prompt_text,
      category, question_type, prompt_kind, probe_mode, probe_slots, active, edited_at, edited_by, source)
    values (p_client_key, new_key, 1, 'add', array['wording', 'category', 'type'], txt, cat, typ, 'commercial', 'fixed',
            null, true, ts, auth.uid(), 'dashboard');
    return new_key;
  end if;

  select * into old_row from command.client_questions
  where client_key = p_client_key and prompt_key = p_prompt_key for update;
  if not found then raise exception 'Question % not found.', p_prompt_key; end if;
  if old_row.prompt_text is distinct from txt then changed := array_append(changed, 'wording'); end if;
  if old_row.category is distinct from cat then changed := array_append(changed, 'category'); end if;
  if old_row.question_type is distinct from typ then changed := array_append(changed, 'type'); end if;
  if cardinality(changed) = 0 then return p_prompt_key; end if;
  if old_row.probe_mode = 'rotating' and 'wording' = any (changed) then
    raise exception 'A rotating fact check''s question is written from the catalog on every run; its wording cannot be edited.';
  end if;
  update command.client_questions
     set prompt_text = txt, category = cat, question_type = typ, version_no = old_row.version_no + 1,
         wording_since = case when 'wording' = any (changed) then ts else old_row.wording_since end,
         updated_at = ts, updated_by = auth.uid()
   where client_key = p_client_key and prompt_key = p_prompt_key;
  insert into command.client_question_versions (client_key, prompt_key, version_no, action, changed, prompt_text,
    category, question_type, prompt_kind, probe_mode, probe_slots, active, edited_at, edited_by, source)
  values (p_client_key, p_prompt_key, old_row.version_no + 1, 'edit', changed, txt, cat, typ, old_row.prompt_kind,
          old_row.probe_mode, old_row.probe_slots, old_row.active, ts, auth.uid(), 'dashboard');
  return p_prompt_key;
end $$;

-- Remove (false) stops asking a question; restore (true) asks it again. The key and history stay.
create function public.client_question_set_active(p_client_key text, p_prompt_key text, p_active boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare old_row command.client_questions%rowtype; ts timestamptz := now(); n int;
begin
  if not command.is_intofocus_admin() then
    raise exception 'Only IntoFocus staff can edit questions. Sign in and try again.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('client_questions:' || p_client_key));
  select * into old_row from command.client_questions
  where client_key = p_client_key and prompt_key = p_prompt_key for update;
  if not found then raise exception 'Question % not found.', p_prompt_key; end if;
  if old_row.active = p_active then return; end if;
  select count(*) into n from command.client_questions where client_key = p_client_key and active;
  if p_active and n >= 99 then raise exception 'At most 99 questions can be asked.'; end if;
  if not p_active and n <= 1 then raise exception 'At least one question must stay asked.'; end if;
  update command.client_questions
     set active = p_active, version_no = old_row.version_no + 1, updated_at = ts, updated_by = auth.uid()
   where client_key = p_client_key and prompt_key = p_prompt_key;
  insert into command.client_question_versions (client_key, prompt_key, version_no, action, changed, prompt_text,
    category, question_type, prompt_kind, probe_mode, probe_slots, active, edited_at, edited_by, source)
  values (p_client_key, p_prompt_key, old_row.version_no + 1, case when p_active then 'restore' else 'remove' end,
          array['active'], old_row.prompt_text, old_row.category, old_row.question_type, old_row.prompt_kind,
          old_row.probe_mode, old_row.probe_slots, p_active, ts, auth.uid(), 'dashboard');
end $$;

revoke all on function public.client_questions_list(text), public.client_question_versions_list(text, text),
  public.client_question_save(text, text, text, text, text), public.client_question_set_active(text, text, boolean)
  from public, anon;
grant execute on function public.client_questions_list(text), public.client_question_versions_list(text, text),
  public.client_question_save(text, text, text, text, text), public.client_question_set_active(text, text, boolean)
  to authenticated, service_role;

-- The copy -------------------------------------------------------------------------------------

insert into command.client_questions (client_key, prompt_key, prompt_text, category, question_type, prompt_kind,
                                      probe_mode, probe_slots, active, wording_since, created_at, updated_at)
select 'fender', p.prompt_key, p.prompt_text, p.category::text,
       coalesce(case r.analytical_intent when 'product_fact_probe' then 'product_fact' else r.analytical_intent end,
                case when p.prompt_kind = 'probe' then 'product_fact' else 'unbranded_discovery' end),
       p.prompt_kind, coalesce(p.probe_mode, 'fixed'), p.probe_slots, p.active,
       coalesce(p.updated_at, p.created_at), p.created_at, p.updated_at
from command.fmic_ai_prompts p
left join lateral (
  select rv.analytical_intent from command.fmic_ai_prompt_revisions rv
  join command.client_organizations c on c.client_key = 'fender' and c.organization_id = rv.organization_id
  where rv.prompt_key = p.prompt_key and rv.prompt_text = p.prompt_text
  order by rv.revision_no desc limit 1
) r on true
where exists (select 1 from command.client_organizations where client_key = 'fender');

insert into command.client_questions (client_key, prompt_key, prompt_text, category, question_type, prompt_kind,
                                      probe_mode, probe_slots, active, wording_since, created_at, updated_at)
select 'ledlenser', p.prompt_key, p.prompt_text, p.category::text,
       coalesce(case p.analytical_intent when 'product_fact_probe' then 'product_fact' else p.analytical_intent end,
                case when p.prompt_kind = 'probe' then 'product_fact' else 'unbranded_discovery' end),
       p.prompt_kind, coalesce(p.probe_mode, 'fixed'), p.probe_slots, p.active,
       coalesce(p.updated_at, p.created_at), p.created_at, p.updated_at
from ledlenser.ai_prompts p
where exists (select 1 from command.client_organizations where client_key = 'ledlenser');

insert into command.client_question_versions (client_key, prompt_key, version_no, action, changed, prompt_text,
  category, question_type, prompt_kind, probe_mode, probe_slots, active, edited_at, source)
select q.client_key, q.prompt_key, 1, 'import', '{}', q.prompt_text, q.category, q.question_type, q.prompt_kind,
       q.probe_mode, q.probe_slots, q.active, now(), 'migration 20261207160000 from ' ||
       case q.client_key when 'fender' then 'command.fmic_ai_prompts' else 'ledlenser.ai_prompts' end
from command.client_questions q;

commit;

notify pgrst, 'reload schema';
