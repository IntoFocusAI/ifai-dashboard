-- D-09: a stored reason for every still-unchecked Findability listing.
--
-- STATUS: NOT APPLIED. ADDITIVE. Needs Brian Magazu's approval before an agent applies it (AGENTS.md,
-- "Database changes"). The pull request records when and by whom it was applied.
--
-- Why: a listing with no Findability attempt has no stored reason. The collectors write nothing for a
-- listing they skip: fender_findability_recheck (Toolbelt wrench ac814a8b) writes nothing for the whole
-- batch when most of it is blocked or times out, and ledlenser_spec_readiness_audit (Toolbelt wrench
-- 74cb4763, Ledlenser workspace) stops starting listings at its time budget. The dashboard can say a
-- listing was never checked, but not why.
--
-- What it adds. Nothing existing is altered or deleted, and no data changes; the existing
-- canvas_spec_findability views are untouched.
--   1. command.fmic_spec_findability_skip and ledlenser.spec_findability_skip: one row each time a
--      collector skips a listing, with a reason code and free-text detail. Codes the dashboard words:
--        batch_aborted  most of the run was blocked or timed out, so nothing was saved
--        time_budget    the run hit its time limit before this listing
--        no_identifier  no brand SKU, barcode, or usable title to search with
--        out_of_scope   the check does not cover this kind of listing
--        site_blocked   the brand site showed a bot check
--      Other codes show with underscores turned into spaces.
--   2. New views public.canvas_findability_unchecked_context and
--      ledlenser.canvas_findability_unchecked_context, one row per listing in the same population as
--      canvas_spec_findability:
--        asin
--        catalog_added_at    the catalog row's created_at
--        latest_skip_reason  the newest skip code, only when newer than the listing's latest attempt
--        latest_skip_detail  that skip's detail
--        latest_skip_at      that skip's time
--      security_invoker = true, select to authenticated, like canvas_spec_findability.
--
-- Dashboard: lib/findability/queries.ts reads the new view when it exists and joins it by ASIN. Before
-- this is applied the read fails quietly and the Reason column still shows every derivable reason.
--
-- Collector changes (Brian Watson, Toolbelt; not done by this PR):
--   * fender_findability_recheck (ac814a8b): when the batch aborts, insert one skip row per listing with
--     reason batch_aborted and detail like '4 of 6 blocked or timed out'. Mirror the insert to sandbox,
--     mirror, and claude like its other writes (apply this migration on those copies too).
--   * ledlenser_spec_readiness_audit (74cb4763): when the time budget stops it, insert time_budget rows
--     for the listings in the batch it did not start.
--   * Either collector: a listing it will not search (no identifier, out of scope) gets a skip row
--     instead of being left out silently.
--
-- Check after applying:
--   select count(*) from command.fmic_spec_findability_skip;                       -- 0
--   select count(*) from ledlenser.spec_findability_skip;                          -- 0
--   select count(*) from public.canvas_findability_unchecked_context;              -- = canvas_spec_findability (1,098 on 30 Nov)
--   select count(*) from ledlenser.canvas_findability_unchecked_context;           -- = canvas_spec_findability (196 on 30 Nov)
--
-- Undo:
--   begin;
--   drop view public.canvas_findability_unchecked_context;
--   drop view ledlenser.canvas_findability_unchecked_context;
--   drop table command.fmic_spec_findability_skip;
--   drop table ledlenser.spec_findability_skip;
--   commit;

begin;
--   drop view public.canvas_spec_findability;
--   drop view ledlenser.canvas_spec_findability;
--   -- recreate both views from the definitions in this file minus the four appended columns and the
--   -- LEFT JOIN LATERAL, with security_invoker = true and GRANT SELECT ... TO authenticated;
--   drop table command.fmic_spec_findability_skip;
--   drop table ledlenser.spec_findability_skip;
--   commit;
--   (Dropping and recreating views is a change to existing objects: Brian Watson applies the undo.)

begin;

-- 1. Skip logs ---------------------------------------------------------------------------------------

create table command.fmic_spec_findability_skip (
  id bigint generated always as identity primary key,
  asin varchar not null,
  skipped_at timestamptz not null default now(),
  reason text not null check (reason ~ '^[a-z][a-z0-9_]*$'),
  detail text,
  collector_version text not null
);
create index fmic_spec_findability_skip_asin_at on command.fmic_spec_findability_skip (asin, skipped_at desc);
comment on table command.fmic_spec_findability_skip is
  'D-09: one row each time the Findability collector skips a listing without saving an attempt. reason is a code (batch_aborted, time_budget, no_identifier, out_of_scope, site_blocked).';
alter table command.fmic_spec_findability_skip enable row level security;
create policy client_read on command.fmic_spec_findability_skip
  for select to authenticated using ((select command.can_read_client_key('fender'::text)));
create policy fmic_spec_findability_skip_service_all on command.fmic_spec_findability_skip
  for all to service_role using (true) with check (true);
grant select on command.fmic_spec_findability_skip to authenticated;
grant all on command.fmic_spec_findability_skip to service_role;

create table ledlenser.spec_findability_skip (
  id bigint generated always as identity primary key,
  asin varchar not null,
  skipped_at timestamptz not null default now(),
  reason text not null check (reason ~ '^[a-z][a-z0-9_]*$'),
  detail text,
  collector_version text not null
);
create index spec_findability_skip_asin_at on ledlenser.spec_findability_skip (asin, skipped_at desc);
comment on table ledlenser.spec_findability_skip is
  'D-09: one row each time the Findability collector skips a listing without saving an attempt. reason is a code (batch_aborted, time_budget, no_identifier, out_of_scope, site_blocked).';
alter table ledlenser.spec_findability_skip enable row level security;
create policy client_read on ledlenser.spec_findability_skip
  for select to authenticated using ((select command.can_read_client_key('ledlenser'::text)));
create policy spec_findability_skip_service_all on ledlenser.spec_findability_skip
  for all to service_role using (true) with check (true);
grant select on ledlenser.spec_findability_skip to authenticated;
grant all on ledlenser.spec_findability_skip to service_role;

-- 2. Context views (new; canvas_spec_findability is not changed) ------------------------------------

create view public.canvas_findability_unchecked_context with (security_invoker = true) as
 SELECT cat.asin,
    cat.created_at AS catalog_added_at,
    s.reason AS latest_skip_reason,
    s.detail AS latest_skip_detail,
    s.skipped_at AS latest_skip_at
   FROM command.fmic_electric_catalog cat
     LEFT JOIN command.fmic_spec_findability_current f ON (f.asin)::text = (cat.asin)::text
     LEFT JOIN LATERAL (
       SELECT k.reason, k.detail, k.skipped_at
         FROM command.fmic_spec_findability_skip k
        WHERE (k.asin)::text = (cat.asin)::text
          AND k.skipped_at > COALESCE(f.attempt_at, '-infinity'::timestamptz)
        ORDER BY k.skipped_at DESC
        LIMIT 1) s ON true
  WHERE cat.buybox_seller IS NOT NULL;
comment on view public.canvas_findability_unchecked_context is
  'D-09: catalog date and newest collector skip per Findability listing (same population as canvas_spec_findability).';
grant select on public.canvas_findability_unchecked_context to authenticated;
grant all on public.canvas_findability_unchecked_context to service_role;

create view ledlenser.canvas_findability_unchecked_context with (security_invoker = true) as
 SELECT cat.asin,
    cat.created_at AS catalog_added_at,
    s.reason AS latest_skip_reason,
    s.detail AS latest_skip_detail,
    s.skipped_at AS latest_skip_at
   FROM ledlenser.catalog cat
     LEFT JOIN ledlenser.spec_findability_current f ON (f.asin)::text = (cat.asin)::text
     LEFT JOIN LATERAL (
       SELECT k.reason, k.detail, k.skipped_at
         FROM ledlenser.spec_findability_skip k
        WHERE (k.asin)::text = (cat.asin)::text
          AND k.skipped_at > COALESCE(f.attempt_at, '-infinity'::timestamptz)
        ORDER BY k.skipped_at DESC
        LIMIT 1) s ON true
  WHERE cat.buybox_seller IS NOT NULL
    AND (cat.brand_sku IS NOT NULL OR cat.title ~~* '%led%lenser%'::text);
comment on view ledlenser.canvas_findability_unchecked_context is
  'D-09: catalog date and newest collector skip per Findability listing (same population as canvas_spec_findability).';
grant select on ledlenser.canvas_findability_unchecked_context to authenticated;
grant all on ledlenser.canvas_findability_unchecked_context to service_role;

commit;
