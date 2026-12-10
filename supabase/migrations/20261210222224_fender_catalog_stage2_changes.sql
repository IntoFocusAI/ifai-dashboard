-- APPLIED to production 10 Dec 2026 22:22 UTC by an agent for Brian Watson, who approved it (Toolbelt migration tool, version 20261210222224; md5 b866f3a66d98164e21b2ad0ef531e839 before this header line changed).
-- Approved by Brian Watson 10 Dec 2026 (deletes rows and alters a view; AGENTS.md).
--
-- Fender catalog stage 2, part 2 of 2: changes to existing things. Apply after part 1
-- (20261210220813_fender_catalog_stage2_tables.sql) AND after the catalog harvester v21 and the
-- omnichannel sync v19 are live; with older wrench versions the 23 listings come back within hours.
--
-- ALTERING. Two changes:
--
--   A. Drop the 23 Gretsch and Jackson listings from Fender's monitored catalog (Keepa files them under
--      brand Fender): the 15 the stage 1 CSV labelled Gretsch or Jackson, plus 8 more found by Brian
--      Magazu's PM review on 10 Dec 2026 (7 Gretsch, 1 Jackson; docs/catalog/fender-category-corrections-2026-12.csv).
--      Charvel B0B1PHLB8C is NOT in the list (pending Brian Magazu). For each ASIN:
--        1. copy its command.fmic_retail_buybox_map row and its command.fmic_electric_catalog row, whole,
--           into command.catalog_listing_removals (part 1);
--        2. add it to command.catalog_listing_exclusions (part 1), so the harvester and the sync skip it;
--        3. delete it from command.fmic_retail_buybox_map and command.fmic_electric_catalog.
--      Their listing content, Keepa stats and history rows are left as they are (keyed by ASIN, no
--      longer refreshed). core.listing keeps its 23 rows (core is insert-only); core_read will show them
--      until core learns exclusions (see the PR). The database copies (sandbox, mirror, claude) are not
--      touched by this file.
--      Before (10 Dec 2026): map 1,223, catalog 3,871. After: map 1,200, catalog 3,848. 10 of the 23 had a
--      current price (Active Offer SKUs 955 -> 945).
--
--   B. public.canvas_listing_catalog_category (20261130120000) matches more listings to the dealer
--      catalog. Same columns in the same order, plus match_method at the end (the app selects its
--      columns by name). Order of matches, first hit wins:
--        1. model number, exactly (as before)
--        2. UPC, leading zeros ignored (as before)
--        3. model number with leading zeros ignored on both sides (Keepa 114922357 = dealer 0114922357)
--        4. Keepa part number = dealer model number, leading zeros ignored
--        5. a 9-10 digit dealer model number inside the Keepa part number (AUS-0374006501-COMBO-DLX)
--      Checked on production 10 Dec 2026 (read only): the 689 listings matched today keep the same
--      catalog row; 328 more match (172 + 24 + 132), 213 of them on the Buy Box map. Total 1,017 before the
--      delete, 1,003 after it (14 of the 23 dropped listings match); 820 of the 1,200 map listings.
--
-- Check after applying:
--   select count(*) from command.fmic_retail_buybox_map;                                    -- 1200
--   select count(*) from command.fmic_electric_catalog;                                     -- 3848
--   select source_table, count(*) from command.catalog_listing_removals group by 1;        -- 23 and 23
--   select count(*) from command.catalog_listing_exclusions where client_key = 'fender';   -- 23
--   select match_method, count(*) from public.canvas_listing_catalog_category group by 1;  -- 1,003 rows in all
--
-- Undo (exact; run as one transaction). The same text is run by supabase/tests/fender_catalog_stage2.test.sql.
--   begin;
--   do $undo$
--   declare t text; cols text;
--   begin
--     foreach t in array array['fmic_electric_catalog', 'fmic_retail_buybox_map'] loop
--       -- every stored column (the map's leakage_amount is generated and is recomputed)
--       select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into cols
--       from information_schema.columns
--       where table_schema = 'command' and table_name = t and is_generated = 'NEVER';
--       execute format(
--         'insert into command.%1$I (%2$s) select %2$s from (select (jsonb_populate_record(null::command.%1$I, r.row_data)).*'
--         ' from command.catalog_listing_removals r where r.source_table = %3$L and r.reason = %4$L) p'
--         ' on conflict (asin) do nothing',
--         t, cols, 'command.' || t, 'stage2: Gretsch/Jackson');
--     end loop;
--   end $undo$;
--   delete from command.catalog_listing_exclusions where client_key = 'fender' and reason = 'stage2: Gretsch/Jackson';
--   -- The view: CREATE OR REPLACE cannot drop the new match_method column, so drop it and re-run the
--   -- public.canvas_listing_catalog_category part of 20261130120000_listing_catalog_category_view.sql
--   -- (view, comment, revoke, grants). Nothing depends on the view (checked 10 Dec 2026).
--   drop view public.canvas_listing_catalog_category;
--   -- ... 20261130120000's CREATE VIEW, COMMENT, REVOKE and GRANT lines for the public view ...
--   commit;
--   notify pgrst, 'reload schema';
--   The removal copies stay in command.catalog_listing_removals as a record (drop them with part 1's undo).

begin;

-- A. The 23 Gretsch and Jackson listings.
create temporary table stage2_drop (asin text primary key) on commit drop;
insert into stage2_drop (asin) values
  ('B000T4HHCG'), ('B001OICCH6'), ('B0CXYV6HZM'), ('B0CXZFGKNJ'), ('B0CYCQT9F7'),
  ('B0CZ4BVLWT'), ('B0CZ631MMK'), ('B0D92YXYQG'), ('B0D9ZR39RL'), ('B0D9ZZ9N8N'),
  ('B0DB2NCK5K'), ('B0DB2SY422'), ('B0DBSM8F3V'), ('B0DBSQM3F7'), ('B0DJQJRN42'),
  -- PM review 10 Dec 2026: 7 Gretsch, 1 Jackson
  ('B0CVS9VNP9'), ('B0CVWC65C7'), ('B0D92SLDZL'), ('B0D92X1Z11'), ('B0DB2PD2V8'),
  ('B0DB6LZGB1'), ('B0DBT1DJ6M'), ('B0DBSSHFLY');

insert into command.catalog_listing_removals (client_key, asin, source_table, row_data, reason, removed_by)
select 'fender', m.asin, 'command.fmic_retail_buybox_map', to_jsonb(m), 'stage2: Gretsch/Jackson', 'Brian Watson (approved)'
from command.fmic_retail_buybox_map m join stage2_drop s on s.asin = m.asin;

insert into command.catalog_listing_removals (client_key, asin, source_table, row_data, reason, removed_by)
select 'fender', c.asin, 'command.fmic_electric_catalog', to_jsonb(c), 'stage2: Gretsch/Jackson', 'Brian Watson (approved)'
from command.fmic_electric_catalog c join stage2_drop s on s.asin = c.asin;

insert into command.catalog_listing_exclusions (client_key, asin, reason, excluded_by)
select 'fender', s.asin, 'stage2: Gretsch/Jackson', 'Brian Magazu (scope), Brian Watson (approved)'
from stage2_drop s
on conflict (client_key, asin) do nothing;

delete from command.fmic_retail_buybox_map m using stage2_drop s where m.asin = s.asin;
delete from command.fmic_electric_catalog c using stage2_drop s where c.asin = s.asin;

-- B. Better dealer-catalog matching.
CREATE OR REPLACE VIEW public.canvas_listing_catalog_category
WITH (security_invoker = true) AS
WITH dealer AS (
  SELECT DISTINCT ON (d.model_number)
    d.model_number,
    NULLIF(ltrim(btrim(d.upc), '0'), '') AS upc_key,
    NULLIF(ltrim(btrim(d.model_number), '0'), '') AS model_key,
    NULLIF(btrim(d.product_subtype), '') AS product_subtype,
    NULLIF(btrim(d.product_type), '') AS product_type,
    NULLIF(btrim(d.model_name), '') AS model_name
  FROM command.fmic_dealer_catalog d
  ORDER BY d.model_number, d.report_date DESC
),
by_upc AS (
  SELECT DISTINCT ON (upc_key) upc_key, model_number FROM dealer WHERE upc_key IS NOT NULL ORDER BY upc_key, model_number
),
by_key AS (
  SELECT DISTINCT ON (model_key) model_key, model_number FROM dealer WHERE model_key IS NOT NULL ORDER BY model_key, model_number
),
listing AS (
  SELECT c.asin::text AS asin, c.model_number::text AS model_number,
    NULLIF(ltrim(btrim(c.upc), '0'), '') AS upc_key,
    NULLIF(ltrim(btrim(c.model_number), '0'), '') AS model_key,
    NULLIF(ltrim(btrim(lc.part_number), '0'), '') AS part_key,
    NULLIF(ltrim(substring(lc.part_number FROM '(?:^|[^0-9])([0-9]{9,10})(?:[^0-9]|$)'), '0'), '') AS part_token
  FROM command.fmic_electric_catalog c
  LEFT JOIN command.fmic_listing_content lc ON lc.asin = c.asin
),
hits AS (
  SELECT l.asin, 1 AS rank, 'model number' AS how, d.model_number FROM listing l JOIN dealer d ON d.model_number = l.model_number
  UNION ALL
  SELECT l.asin, 2, 'UPC', u.model_number FROM listing l JOIN by_upc u ON u.upc_key = l.upc_key
  UNION ALL
  SELECT l.asin, 3, 'model number without leading zeros', k.model_number FROM listing l JOIN by_key k ON k.model_key = l.model_key
  UNION ALL
  SELECT l.asin, 4, 'part number', k.model_number FROM listing l JOIN by_key k ON k.model_key = l.part_key
  UNION ALL
  SELECT l.asin, 5, 'model number inside part number', k.model_number FROM listing l JOIN by_key k ON k.model_key = l.part_token
),
best AS (
  SELECT DISTINCT ON (asin) asin, how, model_number FROM hits ORDER BY asin, rank
)
SELECT b.asin,
  d.product_subtype AS catalog_category,
  d.product_type AS catalog_group,
  d.model_number::text AS catalog_ref,
  d.model_name AS catalog_name,
  b.how AS match_method
FROM best b
JOIN dealer d ON d.model_number = b.model_number
;

COMMENT ON VIEW public.canvas_listing_catalog_category IS
  'Fender listings: the dealer catalog category per ASIN (model number, UPC, model number without leading zeros, part number, model number inside part number; first hit wins; match_method says which). Amazon Specs category mismatch (D-12).';

REVOKE ALL ON TABLE public.canvas_listing_catalog_category FROM anon, PUBLIC;
GRANT SELECT ON TABLE public.canvas_listing_catalog_category TO authenticated;
GRANT ALL ON TABLE public.canvas_listing_catalog_category TO service_role;

commit;

notify pgrst, 'reload schema';
