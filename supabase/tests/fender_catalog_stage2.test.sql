-- Fender catalog stage 2 (20261210220813 tables, 20261210222224 changes; both applied 10 Dec 2026).
-- Part 1: the seed matches the reviewed CSVs' counts; the labels are readable (through two functions) by the
-- client's own members and staff only; exclusions and removals are backend only; anon gets nothing.
-- Part 2: with made-up rows, the 23 Gretsch/Jackson listings are copied, excluded and deleted (other
-- listings stay); running it again changes nothing; the header's undo puts every row back exactly;
-- the view keeps the old matches and adds leading-zero and part-number matches.
-- Part 2 commits (it is run as a file), so this test removes every row it added at the end.
\set ON_ERROR_STOP 1

-- ===== Part 1: seed and access =====
do $$
declare n int; r int; k int; q int;
begin
  select count(*), count(*) filter (where confidence = 'review'), count(*) filter (where is_kit_or_pack)
    into n, r, k from command.listing_catalog_category where client_key = 'fender';
  if (n, r, k) <> (1223, 9, 303) then raise exception 'seed: % rows, % review, % kits (want 1223, 9, 303)', n, r, k; end if;
  select count(*) into n from command.listing_catalog_category where client_key = 'fender' and brand in ('Gretsch', 'Jackson');
  if n <> 23 then raise exception 'seed: % Gretsch/Jackson rows (want 23)', n; end if;
  -- PM corrections: Vintera II is Fender, Sonic Esquire an electric guitar, Bass VI a bass, a capo other.
  if (select brand from command.listing_catalog_category where asin = 'B0CJ3F51NB') <> 'Fender' then raise exception 'correction: Vintera'; end if;
  if (select product_type || '/' || product_subtype from command.listing_catalog_category where asin = 'B0DY2BCVF8') <> 'guitars/electric' then raise exception 'correction: Esquire'; end if;
  if (select product_type from command.listing_catalog_category where asin = 'B07N28P3W9') <> 'basses' then raise exception 'correction: Bass VI'; end if;
  if (select product_type from command.listing_catalog_category where asin = 'B003BG5OVK') <> 'other' then raise exception 'correction: capo'; end if;
  select count(*) into q from command.question_catalog_category_map where client_key = 'fender';
  if q <> 7 then raise exception 'question map: % rows (want 7)', q; end if;
  if not exists (select 1 from command.question_catalog_category_map where client_key = 'fender'
                 and question_category = 'hallucinations' and matches_nothing) then
    raise exception 'hallucinations should match nothing';
  end if;
  if not exists (select 1 from command.question_catalog_category_map where client_key = 'fender'
                 and question_category = 'squier' and catalog_brand = 'Squier' and catalog_type is null) then
    raise exception 'squier should be brand Squier, every type';
  end if;
  -- A row that names nothing and is not "matches nothing" is refused.
  begin
    insert into command.question_catalog_category_map (client_key, question_category, added_by) values ('fender', 'empty', 'test');
    raise exception 'an empty question map row was accepted';
  exception when check_violation then null;
  end;
  -- Unknown type refused.
  begin
    insert into command.listing_catalog_category (client_key, asin, brand, product_type, match_method, confidence, source, approved_by)
    values ('fender', 'B0TESTTYPE', 'Fender', 'drums', 'test', 'matched', 'test', 'test');
    raise exception 'an unknown product type was accepted';
  exception when check_violation then null;
  end;
end $$;

-- A Fender Lead reads Fender's labels and map through the functions; no table directly; no writes.
select public.test_act_as('authenticated', '00000000-0000-0000-0000-0000000000a1');
do $$ begin
  if (select count(*) from public.listing_catalog_categories('fender')) <> 1223 then raise exception 'fender lead: labels not readable'; end if;
  if (select count(*) from public.question_catalog_categories('fender')) <> 7 then raise exception 'fender lead: question map not readable'; end if;
  if exists (select 1 from public.listing_catalog_categories('ledlenser')) then raise exception 'fender lead read ledlenser labels'; end if;
  begin
    perform 1 from command.listing_catalog_category;
    raise exception 'fender lead read the labels table directly';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from command.catalog_listing_exclusions;
    raise exception 'fender lead read the exclusions';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from command.catalog_listing_removals;
    raise exception 'fender lead read the removals';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into command.listing_catalog_category (client_key, asin, brand, product_type, match_method, confidence, source, approved_by)
    values ('fender', 'B0TESTWRIT', 'Fender', 'guitars', 'test', 'matched', 'test', 'test');
    raise exception 'fender lead wrote a label';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
reset session authorization;

-- A Ledlenser Lead sees none of Fender's labels, and its own.
select public.test_act_as('authenticated', '00000000-0000-0000-0000-0000000000b1');
do $$ begin
  if exists (select 1 from public.listing_catalog_categories('fender')) then raise exception 'ledlenser lead read fender labels'; end if;
  if exists (select 1 from public.question_catalog_categories('fender')) then raise exception 'ledlenser lead read fender question map'; end if;
  if not exists (select 1 from public.listing_catalog_categories('ledlenser')) then raise exception 'ledlenser lead cannot read its own labels'; end if;
end $$;
reset role;
reset session authorization;

-- Staff read every client's labels.
select public.test_act_as('authenticated', '00000000-0000-0000-0000-0000000000c1');
do $$ begin
  if (select count(*) from public.listing_catalog_categories('fender')) <> 1223 then raise exception 'staff: fender labels not readable'; end if;
  if not exists (select 1 from public.listing_catalog_categories('ledlenser')) then raise exception 'staff: ledlenser labels not readable'; end if;
end $$;
reset role;
reset session authorization;

-- anon: nothing.
select public.test_act_as('anon');
do $$ begin
  begin
    perform 1 from public.listing_catalog_categories('fender');
    raise exception 'anon read the labels';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.question_catalog_categories('fender');
    raise exception 'anon read the question map';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
reset session authorization;

-- ===== Part 2: the delete, a second run, the undo, the view =====
create table pg_temp.drop23 (asin text primary key);
insert into pg_temp.drop23 values
  ('B000T4HHCG'), ('B001OICCH6'), ('B0CXYV6HZM'), ('B0CXZFGKNJ'), ('B0CYCQT9F7'),
  ('B0CZ4BVLWT'), ('B0CZ631MMK'), ('B0D92YXYQG'), ('B0D9ZR39RL'), ('B0D9ZZ9N8N'),
  ('B0DB2NCK5K'), ('B0DB2SY422'), ('B0DBSM8F3V'), ('B0DBSQM3F7'), ('B0DJQJRN42'),
  ('B0CVS9VNP9'), ('B0CVWC65C7'), ('B0D92SLDZL'), ('B0D92X1Z11'), ('B0DB2PD2V8'),
  ('B0DB6LZGB1'), ('B0DBT1DJ6M'), ('B0DBSSHFLY');
-- Test listings: 1 exact model, 2 leading zeros, 3 part number, 4 model inside part number, 5 UPC, 6 no match.
create table pg_temp.keep (asin text primary key, model text, upc text, part text, want_ref text, want_how text);
insert into pg_temp.keep values
  ('B0TST00001', '0114922357', null, null, '0114922357', 'model number'),
  ('B0TST00002', '378002505', null, null, '0378002505', 'model number without leading zeros'),
  ('B0TST00003', 'PLAIISTRW3TS', null, '0140510500', '0140510500', 'part number'),
  ('B0TST00004', 'XYZ-NOPE', null, 'AUS-0374006501-COMBO-DLX', '0374006501', 'model number inside part number'),
  ('B0TST00005', null, '000885978840885', null, '0110340854', 'UPC'),
  ('B0TST00006', 'NOMATCH', '999', 'NOPE', null, null);

insert into command.fmic_dealer_catalog (report_date, model_number, upc, brand, product_type, product_subtype, model_name, source_file, loaded_at)
values
  ('2026-12-01', '0114922357', null, 'Fender', 'Guitars', 'Electric Guitars', 'Test exact', 'test', now()),
  ('2026-12-01', '0378002505', null, 'Fender', 'Guitars', 'Bass Guitars', 'Test zeros', 'test', now()),
  ('2026-12-01', '0140510500', null, 'Fender', 'Guitars', 'Electric Guitars', 'Test part', 'test', now()),
  ('2026-12-01', '0374006501', null, 'Fender', 'Guitars', 'Acoustic Guitars', 'Test token', 'test', now()),
  ('2026-12-01', '0110340854', '885978840885', 'Fender', 'Guitars', 'Electric Guitars', 'Test upc', 'test', now());

insert into command.fmic_electric_catalog (asin, model_number, upc, title, brand, category, current_price, created_at, updated_at, extracted_at)
select asin, model, upc, 'Test ' || asin, 'Fender', 'Solid Body', 100, now(), now(), now() from pg_temp.keep
union all
select asin, null, null, 'Gretsch or Jackson ' || asin, 'Fender', 'Solid Body', 500, now(), now(), now() from pg_temp.drop23;

insert into command.fmic_listing_content (asin, checked_at, source, collector_version, aplus_state, video_state, rating_state, updated_at, part_number)
select asin, now(), 'test', 'test', 'unknown', 'unknown', 'unknown', now(), part from pg_temp.keep where part is not null;

insert into command.fmic_retail_buybox_map (asin, model_name, offer_price, reviews_count, buybox_status, created_at, updated_at, map_price, mf_price)
select asin, 'Test ' || asin, 500, 3, '3P Confirmed', now(), now(), 450, 470 from pg_temp.drop23
union all
select asin, 'Test ' || asin, 100, 0, 'Amazon 1P', now(), now(), null, null from pg_temp.keep;

create table pg_temp.before_map as select m.asin, to_jsonb(m) j from command.fmic_retail_buybox_map m join pg_temp.drop23 using (asin);
create table pg_temp.before_cat as select c.asin, to_jsonb(c) j from command.fmic_electric_catalog c join pg_temp.drop23 using (asin);

\ir ../migrations/20261210222224_fender_catalog_stage2_changes.sql

do $$ begin
  if exists (select 1 from command.fmic_retail_buybox_map join pg_temp.drop23 using (asin)) then raise exception 'map rows not deleted'; end if;
  if exists (select 1 from command.fmic_electric_catalog join pg_temp.drop23 using (asin)) then raise exception 'catalog rows not deleted'; end if;
  if (select count(*) from command.fmic_retail_buybox_map join pg_temp.keep using (asin)) <> 6 then raise exception 'other map rows were deleted'; end if;
  if (select count(*) from command.fmic_electric_catalog join pg_temp.keep using (asin)) <> 6 then raise exception 'other catalog rows were deleted'; end if;
  if (select count(*) from command.catalog_listing_removals where reason = 'stage2: Gretsch/Jackson') <> 46 then raise exception 'removal copies: want 46'; end if;
  if (select count(*) from command.catalog_listing_exclusions where client_key = 'fender' and reason = 'stage2: Gretsch/Jackson') <> 23 then raise exception 'exclusions: want 23'; end if;
end $$;

-- The view: old matches kept, new ones added, match_method says which.
do $$
declare bad text;
begin
  select string_agg(format('%s got %s/%s want %s/%s', k.asin, v.catalog_ref, v.match_method, k.want_ref, k.want_how), '; ') into bad
  from pg_temp.keep k left join public.canvas_listing_catalog_category v on v.asin = k.asin
  where v.catalog_ref is distinct from k.want_ref or v.match_method is distinct from k.want_how;
  if bad is not null then raise exception 'view matches: %', bad; end if;
  if (select catalog_category from public.canvas_listing_catalog_category where asin = 'B0TST00002') <> 'Bass Guitars' then
    raise exception 'view category for a leading-zero match';
  end if;
  if not (select coalesce(reloptions && array['security_invoker=true'], false) from pg_class where oid = 'public.canvas_listing_catalog_category'::regclass) then
    raise exception 'view lost security_invoker';
  end if;
  if has_table_privilege('anon', 'public.canvas_listing_catalog_category', 'select') then raise exception 'anon can read the view'; end if;
end $$;

-- A second run changes nothing.
\ir ../migrations/20261210222224_fender_catalog_stage2_changes.sql
do $$ begin
  if (select count(*) from command.catalog_listing_removals where reason = 'stage2: Gretsch/Jackson') <> 46 then raise exception 'second run added removal copies'; end if;
  if (select count(*) from command.fmic_retail_buybox_map join pg_temp.keep using (asin)) <> 6 then raise exception 'second run deleted rows'; end if;
end $$;

-- The undo in the migration header (rows part) puts every row back exactly.
begin;
do $undo$
declare t text; cols text;
begin
  foreach t in array array['fmic_electric_catalog', 'fmic_retail_buybox_map'] loop
    -- every stored column (the map's leakage_amount is generated and is recomputed)
    select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into cols
    from information_schema.columns
    where table_schema = 'command' and table_name = t and is_generated = 'NEVER';
    execute format(
      'insert into command.%1$I (%2$s) select %2$s from (select (jsonb_populate_record(null::command.%1$I, r.row_data)).*'
      ' from command.catalog_listing_removals r where r.source_table = %3$L and r.reason = %4$L) p'
      ' on conflict (asin) do nothing',
      t, cols, 'command.' || t, 'stage2: Gretsch/Jackson');
  end loop;
end $undo$;
delete from command.catalog_listing_exclusions where client_key = 'fender' and reason = 'stage2: Gretsch/Jackson';
commit;

do $$
declare bad text;
begin
  select string_agg(b.asin, ', ') into bad from pg_temp.before_map b
  left join command.fmic_retail_buybox_map m on m.asin = b.asin where to_jsonb(m) is distinct from b.j;
  if bad is not null then raise exception 'undo: map rows differ: %', bad; end if;
  select string_agg(b.asin, ', ') into bad from pg_temp.before_cat b
  left join command.fmic_electric_catalog c on c.asin = b.asin where to_jsonb(c) is distinct from b.j;
  if bad is not null then raise exception 'undo: catalog rows differ: %', bad; end if;
  if exists (select 1 from command.catalog_listing_exclusions where reason = 'stage2: Gretsch/Jackson') then raise exception 'undo: exclusions left'; end if;
end $$;

-- Clean up: this test committed, so it removes everything it added.
delete from command.fmic_retail_buybox_map where asin in (select asin from pg_temp.drop23 union all select asin from pg_temp.keep);
delete from command.fmic_electric_catalog where asin in (select asin from pg_temp.drop23 union all select asin from pg_temp.keep);
delete from command.fmic_listing_content where asin in (select asin from pg_temp.keep);
delete from command.fmic_dealer_catalog where source_file = 'test' and model_name like 'Test %';
delete from command.catalog_listing_removals where reason = 'stage2: Gretsch/Jackson';
delete from command.fmic_retail_buybox_map_history where entity_key in (select asin from pg_temp.drop23 union all select asin from pg_temp.keep);
delete from command.fmic_electric_catalog_history where entity_key in (select asin from pg_temp.drop23 union all select asin from pg_temp.keep);
delete from command.fmic_listing_content_history where entity_key in (select asin from pg_temp.keep);
