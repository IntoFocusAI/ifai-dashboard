-- Core data fixes (20261209155021): retailer lists, item condition and R-15 price matches in core.
-- core.retailer holds each tenant's own list (Fender's Guitar Center is not Ledlenser's) and record_retailers adds,
-- refreshes and deactivates without duplicates; record_retail_checks stores condition and keeps two store offers
-- that share listing, channel and time; record_price_matches copies a run's searches and kept matches once (the
-- store price sent through record_retail_checks when core lacks it); the core_read price-match views show them
-- with check_id = the legacy search id; no core_read view in this group reads a legacy schema; only service_role
-- may call the writers. Rolled back at the end.
\set ON_ERROR_STOP 1
begin;

-- Retailer lists.
do $$
declare r record;
begin
  if not exists (select 1 from core_read.canvas_retailers where client_key = 'fender' and slug = 'guitar-center'
                 and domains = array['guitarcenter.com'] and not map_channel and not active) then
    raise exception 'core.retailer: Fender Guitar Center missing';
  end if;
  if not exists (select 1 from core_read.canvas_retailers where client_key = 'ledlenser' and slug = 'walmart' and map_channel) then
    raise exception 'core.retailer: Ledlenser Walmart missing';
  end if;
  if exists (select 1 from core_read.canvas_retailers where client_key = 'ledlenser' and slug = 'guitar-center') then
    raise exception 'core.retailer: Ledlenser inherits a Fender retailer';
  end if;
  select * into r from core.record_retailers('fender');
  if (r.added, r.refreshed, r.deactivated) <> (0, 0, 0) then raise exception 'retailers retry: %', r; end if;
  -- A legacy edit (by migration) is picked up by the next call.
  update command.retailers set display_name = 'Guitar Center Inc' where slug = 'guitar-center';
  insert into command.retailers (slug, display_name, domains, map_channel, active, sort_order)
  values ('test-store', 'Test Store', array['teststore.com'], false, true, 99);
  select * into r from core.record_retailers('fender');
  if (r.added, r.refreshed) <> (1, 1) then raise exception 'retailers edit: %', r; end if;
  delete from command.retailers where slug = 'test-store';
  select * into r from core.record_retailers('fender');
  if r.deactivated <> 1 or (select active from core.retailer where slug = 'test-store') then
    raise exception 'retailers removal: %', r;
  end if;
end $$;

-- Condition, and two offers at one store at the same time.
insert into core.listing (tenant_id, retailer, external_id, title)
select id, 'amazon', 'BPMTEST001', 'Test Strat' from core.tenant where client_key = 'fender';
do $$
declare r record;
  rows1 jsonb := '[{"asin":"BPMTEST001","retailer":null,"domain":"guitarcenter.com","observed_at":"2027-04-02T10:00:00Z","status":"priced","item_cents":71499,"url":"https://www.guitarcenter.com/a","title":"Strat A","seller":"Guitar Center","condition":"new","collector":"r15_price_search_v2","source":"price_search"},
                   {"asin":"BPMTEST001","retailer":null,"domain":"guitarcenter.com","observed_at":"2027-04-02T10:00:00Z","status":"priced","item_cents":71499,"url":"https://www.guitarcenter.com/b","title":"Strat B","seller":"Guitar Center","condition":"Brand New","collector":"r15_price_search_v2","source":"price_search"}]';
begin
  select * into r from core.record_retail_checks('fender', 'test-r15-cond', rows1);
  if (r.received, r.written) <> (2, 2) then raise exception 'two offers at one store: %', r; end if;
  select * into r from core.record_retail_checks('fender', 'test-r15-cond', rows1);
  if (r.written, r.already) <> (0, 2) then raise exception 'retry: %', r; end if;
  if (select string_agg(p.condition || '/' || p.channel, ',' order by p.url) from core.price_observation p
      join core.listing l on l.id = p.listing_id where l.external_id = 'BPMTEST001') <> 'new/guitarcenter,Brand New/guitarcenter' then
    raise exception 'condition or channel wrong';
  end if;
  if (select string_agg(condition, ',' order by url) from core_read._retail_check where asin = 'BPMTEST001')
     <> 'new,Brand New' then raise exception '_retail_check condition wrong'; end if;
end $$;

-- An R-15 run in the legacy tables: one search with one kept match, one failed search.
insert into core.listing (tenant_id, retailer, external_id, title)
select id, 'amazon', 'BPMTEST002', 'Test Tele' from core.tenant where client_key = 'fender';
do $$
declare c1 bigint; o1 bigint; x1 bigint; r record; v record;
begin
  insert into command.price_match_checks (asin, searched_at, run_id, collector, benchmark_cents, provider, query_type, status, result_count, exact_count, kept_count, different_count)
    values ('BPMTEST002', '2027-04-03 10:00+00', 'r15-test-run', 'r15_price_search_v2', 59999, 'bing_shopping', 'title', 'searched', 12, 1, 1, 0) returning id into c1;
  insert into command.price_match_checks (asin, searched_at, run_id, collector, benchmark_cents, provider, query_type, status, error)
    values ('BPMTEST002', '2027-04-03 11:00+00', 'r15-test-run2', 'r15_price_search_v2', 59999, 'bing_shopping', 'title', 'failed', 'blocked');
  insert into command.retail_price_observations (asin, retailer, domain, observed_at, run_id, collector, status, item_cents, shipping_cents, url, title, seller, condition, source)
    values ('BPMTEST002', 'musicians-friend', 'musiciansfriend.com', '2027-04-03 10:00:05+00', 'r15-test-run', 'r15_price_search_v2', 'priced', 59999, 0, 'https://www.musiciansfriend.com/t', 'Tele', 'Musician''s Friend', 'new', 'price_search') returning id into o1;
  insert into command.price_match_results (check_id, observation_id, match_kind, verdict, verdict_reason, verdict_by, confidence)
    values (c1, o1, 'landed', 'same', 'Model agrees.', 'rules', 0.9) returning id into x1;

  select * into r from core.record_price_matches('fender', 'r15-test-run');
  if (r.checks_read, r.checks_written, r.results_read, r.results_written, r.observations_written, r.unlisted, r.unmatched)
     <> (1, 1, 1, 1, 1, 0, 0) then raise exception 'run copy: %', r; end if;
  select * into r from core.record_price_matches('fender', 'r15-test-run');
  if (r.checks_written, r.results_written, r.observations_written) <> (0, 0, 0) then raise exception 'retry: %', r; end if;
  select * into r from core.record_price_matches('fender', 'r15-test-run2');
  if (r.checks_written, r.results_read) <> (1, 0) then raise exception 'failed search copy: %', r; end if;
  if (select legacy_run_key from core.reading_run rr join core.price_match_check c on c.reading_run_id = rr.id
      where c.legacy_id = c1) <> 'command.price_match_checks:r15-test-run' then
    raise exception 'search reading_run key wrong';
  end if;

  select * into v from core_read.canvas_price_match_checks where asin = 'BPMTEST002';
  if (v.client_key, v.check_id, v.last_attempt_status, v.search_benchmark_cents, v.kept_count)
     is distinct from ('fender', c1, 'failed', 59999, 1) then raise exception 'checks view: %', v; end if;
  select * into v from core_read.canvas_price_matches where asin = 'BPMTEST002';
  if (v.check_id, v.retailer, v.retailer_name, v.domain, v.seller, v.item_cents, v.landed_cents, v.verdict, v.confidence)
     is distinct from (c1, 'musicians-friend', 'Musician''s Friend', 'musiciansfriend.com', 'Musician''s Friend', 59999, 59999, 'same', 0.9::numeric)
    then raise exception 'matches view: %', v; end if;
end $$;

-- No view in this group reads a legacy schema.
do $$
declare bad text;
begin
  select string_agg(distinct v.relname || '->' || n.nspname || '.' || c.relname, ', ') into bad
  from pg_class v join pg_namespace vn on vn.oid = v.relnamespace and vn.nspname = 'core_read'
  join pg_rewrite rw on rw.ev_class = v.oid
  join pg_depend d on d.objid = rw.oid and d.classid = 'pg_rewrite'::regclass and d.refclassid = 'pg_class'::regclass
  join pg_class c on c.oid = d.refobjid join pg_namespace n on n.oid = c.relnamespace
  where v.relname in ('canvas_retailers', '_retail_check', 'canvas_retail_prices', 'canvas_retail_price_history',
                      'canvas_price_match_checks', 'canvas_price_matches')
    and n.nspname in ('command', 'public', 'ledlenser', 'ledlenser_private', 'canvas_private', 'sandbox');
  if bad is not null then raise exception 'core_read views read legacy: %', bad; end if;
end $$;

set local role authenticated;
do $$
begin
  perform core.record_price_matches('fender', 'x');
  raise exception 'authenticated could call record_price_matches';
exception when insufficient_privilege then null;
end $$;
do $$
begin
  perform core.record_retailers('fender');
  raise exception 'authenticated could call record_retailers';
exception when insufficient_privilege then null;
end $$;
reset role;

rollback;
