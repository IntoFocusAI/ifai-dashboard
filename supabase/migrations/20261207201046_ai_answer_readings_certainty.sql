-- APPLIED to production: see the line "Applied:" at the end of this header.
--
-- FDD A-12 follow-up (Brian Magazu, 7 Dec 2026): store how sure the answer brand reader is, so
-- unsure readings can go to an expert (A-14, the review list, is built later).
--
-- ADDITIVE ONLY. Adds two nullable columns to command.ai_answer_readings (created today by
-- 20261207193439). No existing column, constraint, function, grant or row is changed.
--   certainty         'sure' or 'unsure'. Set by the reader (wrench ai_answer_brand_reader v2) on
--                     every row with status 'read'; null on error_text, empty and failed rows, and
--                     on rows written by reader v1.
--                     unsure = the reading could reasonably go another way: the answer sits between
--                     two rules, hedges its pick, the recommended product's brand is unclear, or
--                     code overrode the model's "no clear pick" by counting (rule 9). Full
--                     definition: docs/answer-brand-reader.md, "Certainty".
--   certainty_reason  A short reason for an unsure reading (at most 300 characters).
-- pick_rule (1 to 9) already exists; reader v2 always sets it on a 'read' row. That is enforced by
-- the reader, not by a new table constraint, so this file stays additive.
-- The read function public.ai_answer_readings_list is not changed; A-14's review list adds a
-- read for certainty.
--
-- Check after applying:
--   select column_name, data_type from information_schema.columns
--   where table_schema = 'command' and table_name = 'ai_answer_readings' and column_name like 'certainty%';
--
-- Undo:
--   alter table command.ai_answer_readings drop column if exists certainty_reason, drop column if exists certainty;
--   notify pgrst, 'reload schema';
--
-- Applied: 7 Dec 2026 by Worker A-12 (Claude) for Brian Watson, after the local database tests
-- passed, with Toolbelt apply_migration (Fender workspace Supabase connector), name
-- ai_answer_readings_certainty. Production only. Checked after applying: both columns present,
-- 0 rows in the table, a certainty other than sure/unsure is refused.

alter table command.ai_answer_readings
  add column certainty text check (certainty in ('sure', 'unsure')),
  add column certainty_reason text check (certainty_reason is null or char_length(certainty_reason) <= 300);

comment on column command.ai_answer_readings.certainty is
  'A-12: sure or unsure, set by the reader on read rows. unsure: between two rules, a hedged pick, an unclear brand, or a rule-9 (counting) pick. Unsure readings go to expert review (A-14).';
comment on column command.ai_answer_readings.certainty_reason is
  'A-12: why the reading is unsure, in a few words.';

notify pgrst, 'reload schema';
