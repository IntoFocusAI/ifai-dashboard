-- Site type classifier: remember sites that never load (decision 21a follow-up).
--
-- What it changes
--   Adds one table, public.site_type_fetch_attempts. Nothing existing is altered or deleted.
--
--   One row per cited domain whose page the classifier wrench (site_type_classifier_21a, v6+)
--   could not load. Columns: domain, attempt_count (failed loads so far), first_failed_at,
--   last_attempted_at, last_outcome, last_error, last_url, skip_until.
--   Rule (set in the wrench, not here): when a site will not load, the wrench classifies it from
--   the titles of its cited pages (confidence capped at 0.5, so staff review it) and records
--   'classified_from_titles'. With fewer than 2 titles, or if the classifier fails, it records the
--   failure; at 3 failures skip_until = now() + 30 days. The wrench leaves out domains whose
--   skip_until is in the future, so its daily pick (the 100 most cited unlabelled domains) moves
--   on to sites it can label.
--
--   Security: RLS on with no policies, so the publishable key cannot read or write it. Only the
--   wrench writes it, with the service role. No grants, no view.
--
-- How to undo
--   First put the wrench back on v4 code (it does not read this table): wrench_update with the v4
--   script as a new active version. With v6 or v7 active and the table gone, the wrench errors at
--   its first query. Then:
--   DROP TABLE public.site_type_fetch_attempts;
--
-- Status: applied to production 7 Dec 2026 16:16 UTC by Claude for Brian Watson (additive;
-- recorded as supabase_migrations version 20261207161609, name site_type_fetch_failures).

create table if not exists public.site_type_fetch_attempts (
  domain text primary key check (domain = lower(domain) and domain ~ '^[a-z0-9.-]+\.[a-z]{2,}$' and domain !~ '^www\.'),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  first_failed_at timestamptz,
  last_attempted_at timestamptz not null default now(),
  last_outcome text not null check (last_outcome in
    ('fetch_failed', 'classifier_failed', 'classified', 'classified_from_titles')),
  last_error text check (last_error is null or char_length(last_error) <= 500),
  last_url text,
  skip_until timestamptz
);

create index if not exists site_type_fetch_attempts_skip_idx
  on public.site_type_fetch_attempts (skip_until) where skip_until is not null;

alter table public.site_type_fetch_attempts enable row level security;

comment on table public.site_type_fetch_attempts is
  'Site type classifier wrench: failed page loads per cited domain and the skip-until date. Written only by wrench site_type_classifier_21a (service role). Migration 20261207170000.';
