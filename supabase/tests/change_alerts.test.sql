-- Change alerts part 1 (20261210190000, NOT APPLIED; Worker 38.31): grants and row rules; the daily save
-- replaces a day and a rebuilt save never overwrites a real one; the hourly Buy Box check opens one
-- confirming alert for a $10K-a-month flip (and not twice) and posts nothing when it opens, confirms it once a
-- reading 24 hours later still shows it and logs the confirmed note (not sent: no Vault here); a change that
-- grows posts again only at $5K a month or more above its last note; past 5 notes a day it waits for the
-- digest; the daily digest says what is still confirming, reversed, not re-read or capped, once a day and
-- only when there is something to say; and nothing opens while the collector is quiet;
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
    'public.canvas_change_alert_notify(text,text,text,uuid)', 'public.canvas_change_alert_announce(uuid,text)',
    'public.canvas_change_alerts_digest(text,text,boolean)', 'public.canvas_change_alerts_hourly(boolean)'] loop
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
  -- Opening posts nothing (the digest runs only in the 16:00 UTC check; Ledlenser has no listings here, so its collector is quiet).
  if exists (select 1 from public.canvas_change_alert_posts where client_key = 'fmic' and kind not in ('digest', 'collector_quiet')) then
    raise exception 'a change that opened posted a note: %', (select array_agg(text) from public.canvas_change_alert_posts);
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
  if (select count(*) from public.canvas_change_alert_posts where kind = 'confirmed' and not sent
      and text like 'Confirmed, Fender: the change from % held, $10.0K a month (analyst estimate) on 1 listing. Shadow: the client does not see this yet.') <> 1 then
    raise exception 'expected one confirmed note: %', (select array_agg(text) from public.canvas_change_alert_posts);
  end if;
  if (select (notes->>'postedDelta')::numeric from public.canvas_change_alerts) <> 10000 then raise exception 'postedDelta not kept'; end if;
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

-- Growth: a larger change in the same slot confirms. $2K more posts nothing; $6K more than the last note posts "grew".
create or replace function pg_temp.grown(p_minutes integer, p_monthly numeric) returns void language sql as $f$
  insert into public.canvas_change_alerts (client_key, figure_key, change_at, change_window, kind, direction, delta, listings, status, shadow, opened_by)
  values ('fmic', 'line:buy_box', now() - interval '25 hours' + make_interval(mins => p_minutes), '1d', 'dollars', 'loss', p_monthly,
    jsonb_build_array(jsonb_build_object('asin', 'BCHG000001', 'monthly', p_monthly, 'since', (now() - interval '25 hours')::text)),
    'confirming', true, 'hourly');
$f$;
do $$ begin
  perform pg_temp.grown(1, 12000);
  perform public.canvas_change_alerts_hourly(true);
  if (select count(*) from public.canvas_change_alert_posts where kind in ('confirmed', 'grew')) <> 1 then
    raise exception 'a $2K growth posted: %', (select array_agg(text) from public.canvas_change_alert_posts);
  end if;
  if (select (notes->>'postedDelta')::numeric from public.canvas_change_alerts where status = 'confirmed') <> 10000 then
    raise exception 'the last-posted delta did not carry forward';
  end if;
  perform pg_temp.grown(2, 16000);
  perform public.canvas_change_alerts_hourly(true);
  if (select count(*) from public.canvas_change_alert_posts where kind = 'grew'
      and text like 'Grew, Fender: Buy Box withheld is now $16.0K a month (analyst estimate) on 1 listing, up $6.00K a month since the note on %. Shadow: the client does not see this yet.') <> 1 then
    raise exception 'expected one grew note: %', (select array_agg(text) from public.canvas_change_alert_posts);
  end if;
  if (select count(*) from public.canvas_change_alerts where status = 'confirmed') <> 1 then raise exception 'the larger change does not lead alone'; end if;
end $$;

-- The cap: 5 confirmed or grew notes a day. The sixth posts nothing now and is marked for the digest.
do $$ begin
  perform public.canvas_change_alert_post_log('fmic', 'confirmed', 'filler', false, null, null) from generate_series(1, 3);
  if public.canvas_change_alert_posted_today('fmic') <> 5 then raise exception 'posted_today should count confirmed and grew'; end if;
  perform pg_temp.grown(3, 22000);
  perform public.canvas_change_alerts_hourly(true);
  if public.canvas_change_alert_posted_today('fmic') <> 5 then raise exception 'a note went past the cap'; end if;
  if not exists (select 1 from public.canvas_change_alerts where status = 'confirmed' and delta = 22000 and notes ? 'cappedAt') then
    raise exception 'the capped change is not marked for the digest';
  end if;
end $$;

-- The daily digest: one change still confirming, one reversed today, a listing not re-read, the capped change.
insert into public.canvas_change_alerts (client_key, figure_key, change_at, change_window, kind, direction, delta, listings, status, shadow, opened_by, notes)
values ('fmic', 'line:buy_box', now() - interval '5 hours', '1d', 'dollars', 'loss', 7000, '[]'::jsonb, 'confirming', true, 'hourly',
        '{"notReread": ["BCHG000009"]}'::jsonb);
insert into public.canvas_change_alerts (client_key, figure_key, change_at, change_window, kind, direction, delta, listings, status, ended_at, shadow, opened_by)
values ('fmic', 'line:buy_box', timestamptz '2026-12-09 06:07+00', '1d', 'dollars', 'loss', 9000, '[]'::jsonb, 'reversed', now() - interval '1 hour', true, 'hourly');
do $$ begin
  if not public.canvas_change_alerts_digest('fmic', 'Fender', true) then raise exception 'no digest'; end if;
  if public.canvas_change_alerts_digest('fmic', 'Fender', true) then raise exception 'a second digest the same day'; end if;
  if (select text from public.canvas_change_alert_posts where kind = 'digest') <>
     'Daily digest, Fender: 1 change still confirming, $7.00K a month in all (analyst estimate), the oldest opened 5 hours ago. '
     || '1 change reversed in the last 24 hours before showing to the client (opened 9 Dec 06:07 UTC). '
     || '1 listing in a confirming change has not been read again in 30 hours. '
     || '1 change confirmed past the cap of 5 notes a day, $22.0K a month in all (analyst estimate). See the staff view. '
     || 'Shadow: the client does not see this yet.' then
    raise exception 'digest text: %', (select text from public.canvas_change_alert_posts where kind = 'digest');
  end if;
  -- Nothing to say: no digest.
  if public.canvas_change_alerts_digest('zz-none', 'Nobody', true) then raise exception 'an empty digest posted'; end if;
end $$;

-- The collector goes quiet: the small listing flips too, but nothing opens; the check is logged once an
-- hour, never posted, and the digest shows it only as a run of 3 or more.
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
  if (select count(*) from public.canvas_change_alert_posts where kind = 'collector_quiet' and client_key = 'fmic' and not sent
      and text ~ '^0 of [0-9,]+$') <> 1 then
    raise exception 'expected one logged quiet check: %', (select array_agg(text) from public.canvas_change_alert_posts where kind = 'collector_quiet');
  end if;
  -- One or two quiet checks are a short dip: no collector line, so no digest at all.
  delete from public.canvas_change_alert_posts where kind = 'digest';
  if public.canvas_change_alerts_digest('fmic', 'Fender', false) then raise exception 'a digest posted for a short dip'; end if;
  insert into public.canvas_change_alert_posts (client_key, kind, text, sent, posted_at)
  values ('fmic', 'collector_quiet', '0 of 1,223', false, now() - interval '61 minutes');
  if public.canvas_change_alerts_digest('fmic', 'Fender', false) then raise exception 'a digest posted for a 2-hour dip'; end if;
  -- Three quiet checks in a row (an outage of about 3 hours) show, with the length in hours.
  insert into public.canvas_change_alert_posts (client_key, kind, text, sent, posted_at)
  values ('fmic', 'collector_quiet', '0 of 1,223', false, now() - interval '121 minutes');
  if not public.canvas_change_alerts_digest('fmic', 'Fender', false) then raise exception 'no digest for a 3-hour outage'; end if;
  if (select text from public.canvas_change_alert_posts where kind = 'digest') !~
     '^Daily digest, Fender: The collector was quiet for 3 hours in a row in the last 24 hours, so no new Buy Box alert could open then \(latest: 0 of [0-9,]+ listings read in 26 hours\)\.$' then
    raise exception 'quiet digest text: %', (select text from public.canvas_change_alert_posts where kind = 'digest');
  end if;
  -- Runs apart do not add up: a 2-hour dip and another 2-hour dip are not 4 hours.
  delete from public.canvas_change_alert_posts where kind in ('digest', 'collector_quiet');
  insert into public.canvas_change_alert_posts (client_key, kind, text, sent, posted_at)
  select 'fmic', 'collector_quiet', '0 of 1,223', false, now() - m * interval '1 minute' from unnest(array[1, 61, 301, 361]) m;
  if public.canvas_change_alerts_digest('fmic', 'Fender', false) then raise exception 'two short dips posted a digest'; end if;
end $$;

do $$ begin
  if not (public.canvas_change_alert_money(30800) = '$30.8K' and public.canvas_change_alert_money(5200) = '$5.20K'
          and public.canvas_change_alert_money(128700) = '$129K' and public.canvas_change_alert_money(980) = '$980') then
    raise exception 'money format';
  end if;
end $$;

rollback;
