-- R-10 step 4b: drop the old retailer columns (wmt_* / mf_*) from the MAP tables, the views that
-- still read them, and the empty listing_channel_price tables. Plan: docs/r10-retailer-rows-plan.md,
-- "Cutover", step 4 ("The base-table columns can stay a while longer as a safety copy, then be
-- dropped in a later migration"), approved as written by Brian Magazu on 23 Nov 2026.
--
-- NOT APPLIED; non-additive (ALTERING, DELETES DATA); Brian Watson applies.
-- Dropping a column deletes its data. The values stay readable in the change-history tables
-- (command.fmic_retail_buybox_map_history, ledlenser.retail_buybox_map_history, as jsonb), which
-- the R-09 duration views (20261130180000) read, and in the R-10 observation rows.
--
-- Apply only when all of these are true:
--   1. 20261130130000 (step 4a) has been live for at least two weeks with no rollback.
--   2. Nothing else reads the columns. Known readers on 30 Nov 2026, to change first (Toolbelt,
--      Brian Watson):
--        * fender_dashboard_metrics_sync (v6) counts wmt_* / mf_* from command.fmic_retail_buybox_map.
--        * fender_daily_cost_report (v5) counts Walmart rows from the same table.
--        * The Walmart audits and the Musician's Friend checker (already stopped writing in 4a).
--        * sandbox.reload_readings(), run daily by cron job sandbox_reload_readings, reads
--          command.listing_channel_price and wmt_* / mf_* from the MAP table. It fails after this
--          file unless it is changed first to read command.retail_price_observations. (Its
--          sandbox copy, sandbox.listing_channel_price, is not touched here.)
--        * The sandbox, mirror and claude copies those wrenches also write. They are outside this
--          file; drop their columns the same way, or leave them.
--      Re-check with: select pid, query from pg_stat_activity where query ~ '(wmt|mf)_';
--      and a search of docs/toolbelt-wrenches for wmt_ / mf_.
--   3. listing_channel_price is still empty: select count(*) from command.listing_channel_price;
--      select count(*) from ledlenser.listing_channel_price; (both 0 on 30 Nov 2026).
--
-- What changes
--   Views re-created without the retailer columns (drop, then create from the live definition
--   with those lines removed; the old definition is printed as a NOTICE, which is the undo source):
--     public.canvas_metrics      drops wmt_checked, wmt_priced, wmt_leaks, mf_checked, mf_priced,
--                                mf_leaks, offamz_avg_leak, map_violation_skus.
--                                Per-retailer counts are in canvas_retailer_metrics (step 1).
--     ledlenser.canvas_metrics   drops wmt_checked, wmt_priced, wmt_leaks, offamz_avg_leak,
--                                map_violation_skus.
--     command.v_fmic_listing_monitor  drops mf_price, mf_leakage, wmt_price.
--   Columns dropped:
--     command.fmic_retail_buybox_map: wmt_price, wmt_title, wmt_url, wmt_seller, wmt_leakage,
--       wmt_match_conf, wmt_checked_at, wmt_last_matched_at, wmt_miss_streak, mf_price, mf_msrp,
--       mf_title, mf_leakage, mf_checked_at, mf_url, mf_last_matched_at, mf_miss_streak
--     ledlenser.retail_buybox_map: every wmt_* column (the same 9 names)
--   Tables dropped (empty; replaced by the R-10 rows):
--     public.canvas_listing_channel_price, ledlenser.canvas_listing_channel_price (views)
--     command.listing_channel_price, ledlenser.listing_channel_price
--     sandbox.listing_channel_price is left alone (sandbox.v_listing_current reads it).
--   The cursor_map_writer grant on the MAP price columns is untouched (map_price is kept).
--
-- Checks after applying
--   1. select table_schema, table_name, column_name from information_schema.columns
--      where table_schema in ('command', 'ledlenser', 'public')
--        and (column_name like 'wmt\_%' or column_name like 'mf\_%');      -- 0 rows
--   2. select * from public.canvas_metrics; select * from ledlenser.canvas_metrics;  -- 1 row each
--   3. The dashboard loads for both clients (Home, Catalog Health, MAP, Explore, Suppressed).
--
-- Undo
--   * Views: re-create each from the NOTICE lines this file prints (old definition, options and
--     grants), after re-adding the columns.
--   * Columns: re-add them with their types (below). Their values can be restored per listing from
--     the latest change-history row (row_data->>'wmt_price', ...), as of the moment of the drop.
--       alter table command.fmic_retail_buybox_map
--         add column wmt_price numeric, add column wmt_title text, add column wmt_url text,
--         add column wmt_seller text, add column wmt_leakage numeric, add column wmt_match_conf numeric,
--         add column wmt_checked_at timestamptz, add column wmt_last_matched_at timestamptz,
--         add column wmt_miss_streak integer not null default 0,
--         add column mf_price numeric, add column mf_msrp numeric, add column mf_title text,
--         add column mf_leakage numeric, add column mf_checked_at timestamptz, add column mf_url text,
--         add column mf_last_matched_at timestamptz, add column mf_miss_streak integer not null default 0;
--     Confirm the exact types first; this file prints them as NOTICEs before dropping.
--   * listing_channel_price: empty when dropped; re-create from its original migration.

begin;

-- 0. Print what is about to go, as the undo source.
do $$
declare
  r record;
begin
  for r in
    select n.nspname, c.relname, c.reloptions, c.relacl, pg_get_viewdef(c.oid) as def
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where (n.nspname, c.relname) in (('public', 'canvas_metrics'), ('ledlenser', 'canvas_metrics'),
                                     ('command', 'v_fmic_listing_monitor'))
  loop
    raise notice 'UNDO view %.% options % acl %: %', r.nspname, r.relname, r.reloptions, r.relacl, r.def;
  end loop;
  for r in
    select table_schema, table_name, column_name, data_type, column_default, is_nullable
    from information_schema.columns
    where (table_schema, table_name) in (('command', 'fmic_retail_buybox_map'), ('ledlenser', 'retail_buybox_map'))
      and (column_name like 'wmt\_%' or column_name like 'mf\_%')
  loop
    raise notice 'UNDO column %.%.% % default % nullable %', r.table_schema, r.table_name,
      r.column_name, r.data_type, r.column_default, r.is_nullable;
  end loop;
end $$;

-- 1. Re-create the three views without the retailer lines. Each removed line is one output column
--    (in a CTE and in the final select); the check stops the migration if anything is left over.
do $$
declare
  v record;
  old_def text;
  new_def text;
begin
  for v in
    select * from (values
      ('public.canvas_metrics',
       '^[^\n]*(AS (wmt|mf)_[a-z_]+|AS offamz_avg_leak|AS map_violation_skus|bb\.(wmt|mf)_[a-z_]+|bb\.offamz_avg_leak|bb\.map_violation_skus),\n',
       16),
      ('ledlenser.canvas_metrics',
       '^[^\n]*(AS (wmt|mf)_[a-z_]+|AS offamz_avg_leak|AS map_violation_skus|bb\.(wmt|mf)_[a-z_]+|bb\.offamz_avg_leak|bb\.map_violation_skus),\n',
       10),
      ('command.v_fmic_listing_monitor', '^\s*b\.(wmt|mf)_[a-z_]+,\n', 3)
    ) as t(view_name, pattern, expected_lines)
  loop
    old_def := pg_get_viewdef(v.view_name::regclass);
    new_def := regexp_replace(old_def, v.pattern, '', 'gn');
    if (length(old_def) - length(replace(old_def, E'\n', '')))
       - (length(new_def) - length(replace(new_def, E'\n', ''))) <> v.expected_lines then
      raise exception '% changed since 30 Nov 2026: expected to remove % lines', v.view_name, v.expected_lines;
    end if;
    if new_def ~ '(wmt_|\mmf_|offamz_avg_leak|map_violation_skus)' then
      raise exception '% still names a retailer column after the edit', v.view_name;
    end if;
    execute format('drop view %s', v.view_name);
    execute format('create view %s with (security_invoker = true) as %s', v.view_name, new_def);
    execute format('revoke all on table %s from public, anon, authenticated, service_role', v.view_name);
    execute format('grant all on table %s to service_role', v.view_name);
    execute format('grant select on table %s to authenticated', v.view_name);
  end loop;
end $$;

-- Grants that differ per view (as on 30 Nov 2026).
grant select on table public.canvas_metrics to cursor_schema_reader;
grant select on table command.v_fmic_listing_monitor to cursor_schema_reader;

-- 2. Drop the columns. No view reads them after step 4a and section 1.
alter table command.fmic_retail_buybox_map
  drop column wmt_price, drop column wmt_title, drop column wmt_url, drop column wmt_seller,
  drop column wmt_leakage, drop column wmt_match_conf, drop column wmt_checked_at,
  drop column wmt_last_matched_at, drop column wmt_miss_streak,
  drop column mf_price, drop column mf_msrp, drop column mf_title, drop column mf_leakage,
  drop column mf_checked_at, drop column mf_url, drop column mf_last_matched_at,
  drop column mf_miss_streak;

alter table ledlenser.retail_buybox_map
  drop column wmt_price, drop column wmt_title, drop column wmt_url, drop column wmt_seller,
  drop column wmt_leakage, drop column wmt_match_conf, drop column wmt_checked_at,
  drop column wmt_last_matched_at, drop column wmt_miss_streak;

-- 3. Retire the empty listing_channel_price tables and their read views.
do $$
begin
  if (select count(*) from command.listing_channel_price) > 0
     or (select count(*) from ledlenser.listing_channel_price) > 0 then
    raise exception 'listing_channel_price is no longer empty; stop and review';
  end if;
end $$;

drop view public.canvas_listing_channel_price;
drop view ledlenser.canvas_listing_channel_price;
drop table command.listing_channel_price;
drop table ledlenser.listing_channel_price;

commit;
