-- Change alerts part 1 (20261210190000, NOT APPLIED; Worker 38.31): grants and row rules; the daily save
-- replaces a day and a rebuilt save never overwrites a real one; the hourly Buy Box check opens one
-- confirming alert for a $10K-a-month flip (and not twice), confirms it once a reading 24 hours later still
-- shows it, logs its notes (not sent: no Vault here), and opens nothing while the collector is quiet;
-- a Fender member sees no shadow or confirming alert, staff see it, a Ledlenser member sees no Fender
-- figure; anon nothing. Accounts from fixtures/90_test_accounts.sql. Rolled back at the end.
\set ON_ERROR_STOP 1
begin;

-- Grants: read only through the row rules; writes only through the functions; no function for signed-in users.
do $$
declare t text; f text;
begin
  foreach t in array array['canvas_daily_figures', 'canvas_daily_listing_lines', 'canvas_change_alerts', 'canvas_change_alert_posts'] loop
    if has_table_privilege('anon', 'public.' || t, 'select') then raise exception 'anon can read %', t; end if;
    if has_table_privilege('authenticated', 'public.' || t, 'insert') or has_table_privilege('authenticated', 'public.' || t, 'update')
       or has_table_privilege('authenticated', 'public.' || t, 'delete') then raise exception 'authenticated can write %', t; end if;
    if not (select relrowsecurity from pg_class where oid = ('public.' || t)::regclass) then raise exception '% has no RLS', t; end if;
  end loop;
  foreach f in array array[
    'public.canvas_daily_save(text,date,jsonb,jsonb,boolean)', 'public.canvas_change_alert_upsert(jsonb)',
    'public.canvas_change_alerts_recent(text,timestamptz)', 'public.canvas_change_alert_posted_today(text)',
    'public.canvas_change_alert_post_log(text,text,text,boolean,text,timestamptz)', 'public.canvas_change_alert_money(numeric)',
    'public.canvas_change_alert_notify(text,text,text,uuid)', 'public.canvas_change_alerts_hourly(boolean)'] loop
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') then
      raise exception '% is executable by anon or authenticated', f;
    end if;
  end loop;
end $$;

-- Every Fender listing in the Featured Offer read was checked just now; two test listings, present.
insert into core.listing (tenant_id, retailer, external_id, title, category)
select id, 'amazon', v.asin, v.title, 'Guitars' from core.tenant, (values ('BCHG000001', 'Big guitar'), ('BCHG000002', 'Small strap')) v(asin, title)
where client_key = 'fender';
insert into core.offer_observation (tenant_id, listing_id, observed_at, offer_status, featured_offer_withheld, offer_price_cents, shipping_cents, detail)
select tenant_id, id, timestamptz '2026-12-09 10:00+00', 'Won', false, 10000, 0, jsonb_build_object('featured_offer_state', 'present')
from core.listing where external_id like 'BCHG%';
insert into core.listing_offer_check (listing_id, tenant_id, featured_offer_checked_at)
select l.id, l.tenant_id, now() from core.listing l join core.tenant t on t.id = l.tenant_id where t.client_key = 'fender'
on conflict (listing_id) do update set featured_offer_checked_at = now(), featured_offer_last_error = null;

-- Yesterday's save: both present; the big one would be worth $120K a year ($10K a month) if withheld.
do $$ begin
  if public.canvas_daily_save('fmic', (now() at time zone 'utc')::date - 1,
    '[{"figure_key": "line:buy_box", "value": 0, "display": "$0"}]'::jsonb,
    '[{"asin": "BCHG000001", "line_id": "buy_box", "state": "present", "if_withheld_mid": 120000},
      {"asin": "BCHG000002", "line_id": "buy_box", "state": "present", "if_withheld_mid": 1200}]'::jsonb) <> 3 then
    raise exception 'the save did not write 3 rows';
  end if;
  -- A rebuilt save never overwrites the real one.
  if public.canvas_daily_save('fmic', (now() at time zone 'utc')::date - 1, '[{"figure_key": "line:buy_box", "value": 999}]'::jsonb, '[]'::jsonb, true) <> 0
     or (select value from public.canvas_daily_figures where client_key = 'fmic' and figure_key = 'line:buy_box') <> 0 then
    raise exception 'a rebuilt save overwrote a real save';
  end if;
end $$;

-- Nothing changed: no alert.
do $$ begin
  perform public.canvas_change_alerts_hourly(true);
  if exists (select 1 from public.canvas_change_alerts) then raise exception 'an alert opened with no change'; end if;
end $$;

-- The big listing goes to withheld.
insert into core.offer_observation (tenant_id, listing_id, observed_at, offer_status, featured_offer_withheld, offer_price_cents, shipping_cents, detail)
select tenant_id, id, timestamptz '2026-12-10 16:01+00', 'Lost', true, 10000, 0, jsonb_build_object('featured_offer_state', 'withheld')
from core.listing where external_id = 'BCHG000001';

do $$
declare a public.canvas_change_alerts;
begin
  perform public.canvas_change_alerts_hourly(true);
  perform public.canvas_change_alerts_hourly(true);
  if (select count(*) from public.canvas_change_alerts) <> 1 then raise exception 'expected exactly one alert'; end if;
  select * into a from public.canvas_change_alerts;
  if a.status <> 'confirming' or a.delta <> 10000 or a.change_window <> '1d' or not a.shadow or a.opened_by <> 'hourly'
     or a.client_key <> 'fmic' or jsonb_array_length(a.listings) <> 1 then
    raise exception 'unexpected alert %', row_to_json(a);
  end if;
  if (select count(*) from public.canvas_change_alert_posts where kind = 'opened' and not sent and text like 'Change alert, Fender: 1 listing went to Buy Box withheld%$10.0K a month%Shadow%') <> 1 then
    raise exception 'expected one logged (unsent) opened note: %', (select array_agg(text) from public.canvas_change_alert_posts);
  end if;
end $$;

-- Row rules: the Fender Lead sees the figures but no shadow or confirming alert; staff see it; Ledlenser sees no Fender rows.
select public.test_act_as('authenticated', '00000000-0000-0000-0000-0000000000a1');
do $$ begin
  if (select count(*) from public.canvas_daily_figures) < 1 then raise exception 'Fender Lead cannot read Fender figures'; end if;
  if exists (select 1 from public.canvas_change_alerts) then raise exception 'Fender Lead sees a confirming shadow alert'; end if;
  if exists (select 1 from public.canvas_change_alert_posts) then raise exception 'Fender Lead sees the Slack log'; end if;
end $$;
reset role;
reset session authorization;
select public.test_act_as('authenticated', '00000000-0000-0000-0000-0000000000b1');
do $$ begin
  if exists (select 1 from public.canvas_daily_figures) or exists (select 1 from public.canvas_daily_listing_lines) then
    raise exception 'Ledlenser sees Fender figures';
  end if;
end $$;
reset role;
reset session authorization;
select public.test_act_as('authenticated', '00000000-0000-0000-0000-0000000000c1');
do $$ begin
  if (select count(*) from public.canvas_change_alerts) <> 1 then raise exception 'staff cannot see the confirming alert'; end if;
end $$;
reset role;
reset session authorization;

-- 25 hours later (moved back in time, since now() is fixed in a transaction), still withheld and re-read: confirmed.
update public.canvas_change_alerts set change_at = change_at - interval '25 hours',
  listings = (select jsonb_agg(l || jsonb_build_object('since', (now() - interval '25 hours')::text)) from jsonb_array_elements(listings) l);
do $$ begin
  perform public.canvas_change_alerts_hourly(true);
  if (select status from public.canvas_change_alerts) <> 'confirmed' then raise exception 'not confirmed after 24 hours'; end if;
  if not exists (select 1 from public.canvas_change_alert_posts where kind = 'confirmed') then raise exception 'no confirmed note'; end if;
end $$;

-- Still shadow: the Fender Lead sees nothing; once a non-shadow confirmed row exists, they see it.
select public.test_act_as('authenticated', '00000000-0000-0000-0000-0000000000a1');
do $$ begin
  if exists (select 1 from public.canvas_change_alerts) then raise exception 'Fender Lead sees a shadow alert'; end if;
end $$;
reset role;
reset session authorization;
update public.canvas_change_alerts set shadow = false;
select public.test_act_as('authenticated', '00000000-0000-0000-0000-0000000000a1');
do $$ begin
  if (select count(*) from public.canvas_change_alerts) <> 1 then raise exception 'Fender Lead cannot see a confirmed live alert'; end if;
end $$;
reset role;
reset session authorization;

-- The collector goes quiet: the small listing flips too, but nothing opens; one quiet note.
delete from public.canvas_change_alerts;
insert into core.offer_observation (tenant_id, listing_id, observed_at, offer_status, featured_offer_withheld, offer_price_cents, shipping_cents, detail)
select tenant_id, id, timestamptz '2026-12-10 17:01+00', 'Lost', true, 10000, 0, jsonb_build_object('featured_offer_state', 'withheld')
from core.listing where external_id = 'BCHG000002';
update core.listing_offer_check c set featured_offer_checked_at = now() - interval '30 hours'
from core.tenant t where t.id = c.tenant_id and t.client_key = 'fender';
do $$ begin
  perform public.canvas_change_alerts_hourly(true);
  perform public.canvas_change_alerts_hourly(true);
  if exists (select 1 from public.canvas_change_alerts) then raise exception 'an alert opened while the collector was quiet'; end if;
  if (select count(*) from public.canvas_change_alert_posts where kind = 'collector_quiet' and client_key = 'fmic') <> 1 then
    raise exception 'expected one collector quiet note';
  end if;
end $$;

do $$ begin
  if not (public.canvas_change_alert_money(30800) = '$30.8K' and public.canvas_change_alert_money(5200) = '$5.20K'
          and public.canvas_change_alert_money(128700) = '$129K' and public.canvas_change_alert_money(980) = '$980') then
    raise exception 'money format';
  end if;
end $$;

rollback;
