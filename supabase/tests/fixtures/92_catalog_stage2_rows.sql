-- Rows for the Fender catalog stage 2 tables (20261210235901), so client_isolation.test.sql has data
-- for both clients: a Ledlenser label, question map row and exclusion, and one removal copy each.
insert into command.listing_catalog_category (client_key, asin, brand, product_type, match_method, confidence, source, approved_by)
values ('ledlenser', 'B0LEDTEST1', 'Ledlenser', 'other', 'fixture', 'matched', 'fixture', 'fixture');
insert into command.question_catalog_category_map (client_key, question_category, catalog_type, added_by)
values ('ledlenser', 'headlamps', 'other', 'fixture');
insert into command.catalog_listing_exclusions (client_key, asin, reason, excluded_by)
values ('ledlenser', 'B0LEDTEST1', 'fixture', 'fixture');
insert into command.catalog_listing_removals (client_key, asin, source_table, row_data, reason, removed_by)
values ('fender', 'B0FIXTURE1', 'command.fmic_electric_catalog', '{"asin": "B0FIXTURE1"}', 'fixture', 'fixture'),
       ('ledlenser', 'B0LEDTEST1', 'command.fmic_electric_catalog', '{"asin": "B0LEDTEST1"}', 'fixture', 'fixture');
