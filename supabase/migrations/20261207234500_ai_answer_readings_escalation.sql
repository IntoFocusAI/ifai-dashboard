-- APPLIED to production: see the line "Applied:" at the end of this header.
--
-- FDD A-12 follow-up (Marc Savy's cost call, #operations, 7 Dec 2026): reader v3 reads with Haiku first and
-- sends unsure readings to Sonnet, reads only the question types that count toward wins, stamps a rules
-- version on every reading, and reuses a reading when the same input was already read under the same rules.
-- Spec: docs/answer-brand-reader.md.
--
-- ADDITIVE ONLY. Adds five nullable or defaulted columns and two indexes to command.ai_answer_readings
-- (20261207220000), and one new function. No existing column, constraint, function, grant or row is changed.
--   rules_version  'rules-' + the first 12 hex characters of SHA-256 over the reader's rules text and its
--                  code rule (rule 9). Set on every row a model read (or reused). A rules change gives a new
--                  value, so `where rules_version <> '<new>'` selects the rows the change affects.
--   input_hash     SHA-256 of what the model reads: question type, question and answer. Two calls with the
--                  same input_hash and rules_version get the same reading, so the second reuses the first.
--   escalated      true when the first model (Haiku) was unsure, said "not an answer", or failed its checks
--                  twice, and the escalation model (Sonnet) gave the stored reading. `model` is always the
--                  model whose reading is stored.
--   first_reading  The first model's own reading when it escalated: model, status, pick, brand, rule,
--                  certainty and reason, quote, failure detail, credits. Null when not escalated.
--   reused_from    'client_key/call_source/call_id' of the reading this row copies; null when a model read
--                  this call. A reused row has credits 0.
--
-- New function public.ai_answer_reading_coverage_counted(client_key, from, to): the coverage gate for the
-- types that count toward wins. Reader v3 never reads shopping guidance or product fact answers and writes no
-- row for them, so the existing public.ai_answer_reading_coverage (which counts every non-probe answered
-- call) would never reach "covered = total" once those exist in a window. The dashboard's switch uses the new
-- function; the old one is left unchanged and is no longer the gate.
--   answered_counted  answered calls of the counted types (unbranded_discovery, branded_consideration,
--                     brand_associated_discovery), probes excluded
--   covered           of those, calls with a finished reading (read, error_text or empty)
--   excluded          answered calls of other types or no type (never read; reported for transparency)
-- Same access as the existing function: SECURITY DEFINER, checks command.can_read_client_key, executable by
-- authenticated and service_role only.
--
-- Check after applying:
--   select column_name from information_schema.columns where table_schema = 'command'
--     and table_name = 'ai_answer_readings' and column_name in
--     ('rules_version', 'input_hash', 'escalated', 'first_reading', 'reused_from');
--   select * from public.ai_answer_reading_coverage_counted('fender', now() - interval '30 days', now());
--     (as postgres the membership check is false, so this returns 0 / 0 / 0; staff see real counts)
--
-- Undo:
--   drop function if exists public.ai_answer_reading_coverage_counted(text, timestamptz, timestamptz);
--   drop index if exists command.ai_answer_readings_input_idx;
--   drop index if exists command.ai_answer_readings_rules_idx;
--   alter table command.ai_answer_readings drop column if exists reused_from, drop column if exists first_reading,
--     drop column if exists escalated, drop column if exists input_hash, drop column if exists rules_version;
--   notify pgrst, 'reload schema';
--
-- Applied: 7 Dec 2026 by Worker A-12 (Claude) for Brian Watson, after the local database tests passed, with
-- Toolbelt apply_migration (Fender workspace Supabase connector), name ai_answer_readings_escalation.
-- Production only. Checked after applying: the five columns and two indexes exist, 0 rows in the table,
-- anon cannot execute the new function.

begin;

alter table command.ai_answer_readings
  add column rules_version text,
  add column input_hash text,
  add column escalated boolean not null default false,
  add column first_reading jsonb check (first_reading is null or jsonb_typeof(first_reading) = 'object'),
  add column reused_from text check (reused_from is null or char_length(reused_from) <= 200);

create index ai_answer_readings_input_idx on command.ai_answer_readings (input_hash, rules_version) where status = 'read';
create index ai_answer_readings_rules_idx on command.ai_answer_readings (client_key, rules_version);

comment on column command.ai_answer_readings.rules_version is
  'A-12 v3: rules-<12 hex of SHA-256 over the reader rules text and the rule-9 code rule>. A rules change selects the rows it affects.';
comment on column command.ai_answer_readings.input_hash is
  'A-12 v3: SHA-256 of question type | question | answer, the exact input the model reads. Same input and rules_version = reading reused.';
comment on column command.ai_answer_readings.escalated is
  'A-12 v3: true when the first model (Haiku) was unsure, said not an answer, or failed twice, and the escalation model (Sonnet) gave the stored reading.';
comment on column command.ai_answer_readings.first_reading is
  'A-12 v3: the first model''s own reading when the row escalated (model, status, pick, brand, rule, certainty, reason, quote, detail, credits).';
comment on column command.ai_answer_readings.reused_from is
  'A-12 v3: client_key/call_source/call_id of the reading this row copies (same input, same rules); null when a model read this call.';

create function public.ai_answer_reading_coverage_counted(p_client_key text, p_from timestamptz, p_to timestamptz)
returns table (answered_counted bigint, covered bigint, excluded bigint)
language sql stable security definer set search_path = '' as $$
  select count(*) filter (where c.question_type in ('unbranded_discovery', 'branded_consideration', 'brand_associated_discovery')) as answered_counted,
         count(r.call_id) filter (where c.question_type in ('unbranded_discovery', 'branded_consideration', 'brand_associated_discovery')
                                    and r.status in ('read', 'error_text', 'empty')) as covered,
         count(*) filter (where c.question_type is null
                             or c.question_type not in ('unbranded_discovery', 'branded_consideration', 'brand_associated_discovery')) as excluded
  from command.ai_answer_reader_calls c
  left join command.ai_answer_readings r
    on r.client_key = c.client_key and r.call_source = c.call_source and r.call_id = c.call_id
  where c.client_key = p_client_key and command.can_read_client_key(p_client_key)
    and c.call_status = 'answered' and c.prompt_kind is distinct from 'probe'
    and c.called_at >= p_from and c.called_at < p_to
$$;
comment on function public.ai_answer_reading_coverage_counted(text, timestamptz, timestamptz) is
  'A-12 coverage gate (reader v3): answered calls of the types that count toward wins, how many have a finished reading, and how many other answered calls were left unread. Figures switch for a window only when answered_counted = covered.';
revoke all on function public.ai_answer_reading_coverage_counted(text, timestamptz, timestamptz) from public, anon;
grant execute on function public.ai_answer_reading_coverage_counted(text, timestamptz, timestamptz) to authenticated, service_role;

commit;

notify pgrst, 'reload schema';
