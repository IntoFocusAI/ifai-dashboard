-- Worker 38.31: change alerts, part 1 (data and alerts). docs/change-alerts-spec.md; Brian Magazu's
-- answers, 10 Dec 2026 (decision 254).
--
-- What it changes
--   ADDITIVE. Adds four tables and eight functions. No existing table, view, column, row or grant
--   changes. It does not schedule anything (20261210190200_change_alerts_cron.sql does) and grants
--   the writer login nothing (20261210190100_change_alerts_writer.sql, Brian Watson).
--
--   public.canvas_daily_figures        one row per client (set-aside key: fmic, ledlenser), UTC day and
--                                      figure: line:<estimate line>, story:retail-out-of-stock-now,
--                                      hero:buy-box-withheld. Value, display text, N and M, low/mid/high
--                                      a year for dollars, the asterisk, data-as-of, commit, inputs, and
--                                      rebuilt (true when the backfill filled it at today's rates).
--   public.canvas_daily_listing_lines  one row per client, day, listing and estimate line: state, since,
--                                      counted (after line 2's 24-hour rule), low/mid/high a year,
--                                      if_withheld_mid (line 2 if the listing were withheld today) and
--                                      rate source. Every monitored listing has a buy_box row. Daily rows
--                                      are kept 90 days, then Mondays for a year (canvas_daily_save prunes).
--   public.canvas_change_alerts        one row per alert: figure, change time, base day, window (1d/7d),
--                                      kind, direction (loss/gain), before/after/delta (a month for
--                                      dollars, points for shares), listings, status (confirming,
--                                      confirmed, reversed, expired), shadow (the trial), opened_by.
--                                      unique (client_key, figure_key, change_at).
--   public.canvas_change_alert_posts   every #operations note: kind, text, whether it was sent. Staff only.
--
--   Row-level security is on for all four. Signed-in users may SELECT figures and listing lines for
--   the clients they can read (private.can_read_set_aside_client, the canvas_score_snapshots rule from
--   20261123130100_client_data_lockdown). Alerts: staff see every row of their clients; a client
--   member sees only confirmed or expired rows with shadow = false (so nothing during the trial, and
--   never a change still confirming). Posts: staff only. anon gets nothing. No one may write directly.
--
--   Writes go only through SECURITY DEFINER functions with an empty search_path. EXECUTE is revoked
--   from public, anon and authenticated; service_role has it; the writer login gets it in
--   20261210190100 (Brian Watson):
--     canvas_daily_save(client, day, figures jsonb, lines jsonb, rebuilt boolean)
--     canvas_change_alert_upsert(alert jsonb)
--     canvas_change_alerts_recent(client, since)        the writer reads open alerts through this
--     canvas_change_alert_posted_today(client)          the Slack cap
--     canvas_change_alert_post_log(client, kind, text, sent, figure_key, change_at)
--   Used by the hourly check only (owner, cron): canvas_change_alert_money, canvas_change_alert_notify
--   (posts through pg_net with the Vault secret operations_slack_webhook; without the secret it logs
--   the note as not sent), canvas_change_alerts_hourly(shadow boolean).
--
-- How to undo
--   select cron.unschedule('change_alerts_hourly');            -- if 20261210190200 was applied
--   select cron.unschedule('daily_figures_dispatch');          -- if 20261210190200 was applied
--   drop function public.canvas_change_alerts_hourly(boolean);
--   drop function public.canvas_change_alert_notify(text, text, text, uuid);
--   drop function public.canvas_change_alert_money(numeric);
--   drop function public.canvas_change_alert_post_log(text, text, text, boolean, text, timestamptz);
--   drop function public.canvas_change_alert_posted_today(text);
--   drop function public.canvas_change_alerts_recent(text, timestamptz);
--   drop function public.canvas_change_alert_upsert(jsonb);
--   drop function public.canvas_daily_save(text, date, jsonb, jsonb, boolean);
--   drop table public.canvas_change_alert_posts, public.canvas_change_alerts,
--     public.canvas_daily_listing_lines, public.canvas_daily_figures;
--   notify pgrst, 'reload schema';
--   Dropping the tables deletes the saved history and alerts. The dashboard reads absent history as
--   no alerts and shows today's screen.
--
-- Status: NOT APPLIED. Additive: the PM applies it through the Supabase connector after review
-- (decision 252), then records here when and by whom.

-- ---------------------------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------------------------

create table if not exists public.canvas_daily_figures (
  client_key text not null check (client_key ~ '^[a-z0-9-]{2,40}$'),
  day date not null,
  figure_key text not null check (figure_key ~ '^(line|story|hero|score):[a-z0-9_.-]+$'),
  value numeric,
  display text,
  n integer,
  m integer,
  low numeric,
  mid numeric,
  high numeric,
  partial boolean not null default false,
  data_as_of timestamptz,
  commit_sha text,
  inputs jsonb not null default '{}'::jsonb,
  rebuilt boolean not null default false,
  saved_at timestamptz not null default now(),
  primary key (client_key, day, figure_key)
);
create index if not exists canvas_daily_figures_figure on public.canvas_daily_figures (client_key, figure_key, day);
comment on table public.canvas_daily_figures is
  'Change alerts: each watched figure per client and UTC day, as the dashboard computes it. Written only by public.canvas_daily_save.';

create table if not exists public.canvas_daily_listing_lines (
  client_key text not null check (client_key ~ '^[a-z0-9-]{2,40}$'),
  day date not null,
  asin text not null,
  line_id text not null,
  title text,
  state text,
  state_since timestamptz,
  counted boolean not null default false,
  low numeric,
  mid numeric,
  high numeric,
  if_withheld_mid numeric,
  rate_source text,
  rebuilt boolean not null default false,
  saved_at timestamptz not null default now(),
  primary key (client_key, day, asin, line_id)
);
create index if not exists canvas_daily_listing_lines_line on public.canvas_daily_listing_lines (client_key, line_id, day);
comment on table public.canvas_daily_listing_lines is
  'Change alerts: each listing''s estimate line per client and UTC day (lib/estimates). Written only by public.canvas_daily_save.';

create table if not exists public.canvas_change_alerts (
  id uuid primary key default gen_random_uuid(),
  client_key text not null check (client_key ~ '^[a-z0-9-]{2,40}$'),
  figure_key text not null,
  change_at timestamptz not null,
  base_day date,
  change_window text not null check (change_window in ('1d', '7d')),
  kind text not null check (kind in ('dollars', 'points', 'count')),
  direction text not null check (direction in ('loss', 'gain')),
  before numeric,
  after numeric,
  delta numeric not null,
  listing_delta integer,
  listings jsonb not null default '[]'::jsonb,
  status text not null check (status in ('confirming', 'confirmed', 'reversed', 'expired')),
  confirmed_at timestamptz,
  ended_at timestamptz,
  slack_ts text,
  shadow boolean not null default true,
  opened_by text not null check (opened_by in ('hourly', 'daily')),
  notes jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (client_key, figure_key, change_at)
);
create index if not exists canvas_change_alerts_open on public.canvas_change_alerts (client_key, status, change_at);
comment on table public.canvas_change_alerts is
  'Change alerts (decision 254). Clients see confirmed rows with shadow = false only. Written only by SECURITY DEFINER functions.';

create table if not exists public.canvas_change_alert_posts (
  id bigint generated always as identity primary key,
  client_key text not null,
  alert_id uuid references public.canvas_change_alerts (id) on delete set null,
  kind text not null check (kind in ('opened', 'digest', 'confirmed', 'reversed', 'not_reread', 'collector_quiet', 'save_failed')),
  text text not null,
  sent boolean not null,
  posted_at timestamptz not null default now()
);
create index if not exists canvas_change_alert_posts_client on public.canvas_change_alert_posts (client_key, posted_at);
comment on table public.canvas_change_alert_posts is 'Change alerts: every #operations note. Staff only. Never client-facing.';

alter table public.canvas_daily_figures enable row level security;
alter table public.canvas_daily_listing_lines enable row level security;
alter table public.canvas_change_alerts enable row level security;
alter table public.canvas_change_alert_posts enable row level security;

create policy canvas_daily_figures_read on public.canvas_daily_figures
  for select to authenticated using (private.can_read_set_aside_client(client_key));
create policy canvas_daily_listing_lines_read on public.canvas_daily_listing_lines
  for select to authenticated using (private.can_read_set_aside_client(client_key));
create policy canvas_change_alerts_read on public.canvas_change_alerts
  for select to authenticated using (
    private.can_read_set_aside_client(client_key)
    and (command.is_intofocus_admin() or (status in ('confirmed', 'expired') and not shadow))
  );
create policy canvas_change_alert_posts_read on public.canvas_change_alert_posts
  for select to authenticated using (command.is_intofocus_admin() and private.can_read_set_aside_client(client_key));

revoke all on public.canvas_daily_figures, public.canvas_daily_listing_lines,
  public.canvas_change_alerts, public.canvas_change_alert_posts from public, anon, authenticated;
grant select on public.canvas_daily_figures, public.canvas_daily_listing_lines,
  public.canvas_change_alerts, public.canvas_change_alert_posts to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Writer functions (the daily job, through the writer login)
-- ---------------------------------------------------------------------------------------------

-- One client's day. A normal save replaces the day. A rebuilt save (the backfill) never overwrites a
-- normal save: it skips a day that has one, and replaces only its own rebuilt rows. Then prunes listing
-- lines: daily for 90 days, Mondays for a year.
create or replace function public.canvas_daily_save(
  p_client_key text, p_day date, p_figures jsonb, p_lines jsonb, p_rebuilt boolean default false
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  saved integer := 0;
  n integer;
begin
  if p_rebuilt then
    if exists (select 1 from public.canvas_daily_figures f where f.client_key = p_client_key and f.day = p_day and not f.rebuilt) then
      return 0;
    end if;
    delete from public.canvas_daily_figures f where f.client_key = p_client_key and f.day = p_day and f.rebuilt
      and f.figure_key in (select x->>'figure_key' from jsonb_array_elements(coalesce(p_figures, '[]'::jsonb)) x);
    delete from public.canvas_daily_listing_lines l where l.client_key = p_client_key and l.day = p_day and l.rebuilt
      and l.line_id in (select distinct x->>'line_id' from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) x);
  else
    delete from public.canvas_daily_figures f where f.client_key = p_client_key and f.day = p_day;
    delete from public.canvas_daily_listing_lines l where l.client_key = p_client_key and l.day = p_day;
  end if;

  insert into public.canvas_daily_figures (client_key, day, figure_key, value, display, n, m, low, mid, high,
    partial, data_as_of, commit_sha, inputs, rebuilt)
  select p_client_key, p_day, x.figure_key, x.value, x.display, x.n, x.m, x.low, x.mid, x.high,
    coalesce(x.partial, false), x.data_as_of, x.commit_sha, coalesce(x.inputs, '{}'::jsonb), p_rebuilt
  from jsonb_to_recordset(coalesce(p_figures, '[]'::jsonb)) as x(figure_key text, value numeric, display text,
    n integer, m integer, low numeric, mid numeric, high numeric, partial boolean, data_as_of timestamptz,
    commit_sha text, inputs jsonb);
  get diagnostics n = row_count;
  saved := saved + n;

  insert into public.canvas_daily_listing_lines (client_key, day, asin, line_id, title, state, state_since,
    counted, low, mid, high, if_withheld_mid, rate_source, rebuilt)
  select p_client_key, p_day, x.asin, x.line_id, x.title, x.state, x.state_since, coalesce(x.counted, false),
    x.low, x.mid, x.high, x.if_withheld_mid, x.rate_source, p_rebuilt
  from jsonb_to_recordset(coalesce(p_lines, '[]'::jsonb)) as x(asin text, line_id text, title text, state text,
    state_since timestamptz, counted boolean, low numeric, mid numeric, high numeric, if_withheld_mid numeric,
    rate_source text);
  get diagnostics n = row_count;
  saved := saved + n;

  delete from public.canvas_daily_listing_lines l
  where l.client_key = p_client_key
    and ((l.day < p_day - 90 and extract(isodow from l.day) <> 1) or l.day < p_day - 366);

  return saved;
end;
$$;

-- Insert or update one alert, keyed by (client_key, figure_key, change_at).
create or replace function public.canvas_change_alert_upsert(p_alert jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  saved uuid;
begin
  insert into public.canvas_change_alerts as a (client_key, figure_key, change_at, base_day, change_window, kind,
    direction, before, after, delta, listing_delta, listings, status, confirmed_at, ended_at, slack_ts, shadow,
    opened_by, notes)
  values (
    p_alert->>'client_key', p_alert->>'figure_key', (p_alert->>'change_at')::timestamptz,
    (p_alert->>'base_day')::date, p_alert->>'change_window', p_alert->>'kind', p_alert->>'direction',
    (p_alert->>'before')::numeric, (p_alert->>'after')::numeric, (p_alert->>'delta')::numeric,
    (p_alert->>'listing_delta')::integer, coalesce(p_alert->'listings', '[]'::jsonb), p_alert->>'status',
    (p_alert->>'confirmed_at')::timestamptz, (p_alert->>'ended_at')::timestamptz, p_alert->>'slack_ts',
    coalesce((p_alert->>'shadow')::boolean, true), coalesce(p_alert->>'opened_by', 'daily'),
    coalesce(p_alert->'notes', '{}'::jsonb)
  )
  on conflict (client_key, figure_key, change_at) do update set
    after = excluded.after,
    delta = excluded.delta,
    listing_delta = excluded.listing_delta,
    listings = excluded.listings,
    status = excluded.status,
    confirmed_at = excluded.confirmed_at,
    ended_at = excluded.ended_at,
    slack_ts = coalesce(excluded.slack_ts, a.slack_ts),
    notes = a.notes || excluded.notes,
    updated_at = now()
  returning a.id into saved;
  return saved;
end;
$$;

-- The alerts that may still be open, including confirming and shadow rows the writer cannot SELECT.
create or replace function public.canvas_change_alerts_recent(p_client_key text, p_since timestamptz)
returns setof public.canvas_change_alerts
language sql
stable
security definer
set search_path = ''
as $$
  select * from public.canvas_change_alerts a
  where a.client_key = p_client_key and (a.change_at >= p_since or a.status in ('confirming', 'confirmed'))
  order by a.change_at;
$$;

-- Own notes for new alerts posted today (UTC), for the cap of 5 per client per day.
create or replace function public.canvas_change_alert_posted_today(p_client_key text)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.canvas_change_alert_posts p
  where p.client_key = p_client_key and p.kind = 'opened' and p.posted_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc';
$$;

create or replace function public.canvas_change_alert_post_log(
  p_client_key text, p_kind text, p_text text, p_sent boolean, p_figure_key text, p_change_at timestamptz
)
returns bigint
language sql
security definer
set search_path = ''
as $$
  insert into public.canvas_change_alert_posts (client_key, alert_id, kind, text, sent)
  values (
    p_client_key,
    (select a.id from public.canvas_change_alerts a where a.client_key = p_client_key and a.figure_key = p_figure_key and a.change_at = p_change_at),
    p_kind, p_text, p_sent
  )
  returning id;
$$;

-- ---------------------------------------------------------------------------------------------
-- The hourly Buy Box check (spec 4.2). The rules match lib/alerts/rules.ts CHANGE_ALERT_RULES;
-- scripts/change-alerts.test.ts checks the numbers here against it.
-- ---------------------------------------------------------------------------------------------

-- "$30.8K", "$5.20K", "$128K", "$1.05M": close to lib/fender-canvas/format.ts formatMoneyShort.
create or replace function public.canvas_change_alert_money(p_value numeric)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_value is null then 'Not available*'
    when abs(p_value) < 1000 then '$' || round(p_value)::text
    when abs(p_value) < 10000 then '$' || to_char(p_value / 1000, 'FM0.00') || 'K'
    when abs(p_value) < 100000 then '$' || to_char(p_value / 1000, 'FM90.0') || 'K'
    when abs(p_value) < 1000000 then '$' || round(p_value / 1000)::text || 'K'
    else '$' || to_char(p_value / 1000000, 'FM999990.00') || 'M'
  end;
$$;

-- Post one #operations note through pg_net and log it. Without the Vault secret operations_slack_webhook
-- the note is logged as not sent.
create or replace function public.canvas_change_alert_notify(p_client_key text, p_kind text, p_text text, p_alert_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  hook text;
begin
  begin
    select s.decrypted_secret into hook from vault.decrypted_secrets s where s.name = 'operations_slack_webhook';
  exception when others then
    hook := null;
  end;
  if hook is not null and hook <> '' then
    perform net.http_post(
      url := hook,
      headers := jsonb_build_object('Content-Type', 'application/json'),
      body := jsonb_build_object('text', p_text),
      timeout_milliseconds := 10000
    );
  end if;
  insert into public.canvas_change_alert_posts (client_key, alert_id, kind, text, sent)
  values (p_client_key, p_alert_id, p_kind, p_text, hook is not null and hook <> '');
  return hook is not null and hook <> '';
end;
$$;

create or replace function public.canvas_change_alerts_hourly(p_shadow boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- CHANGE_ALERT_RULES (lib/alerts/rules.ts)
  c_day_usd constant numeric := 5000;          -- buyBoxDayMonthlyUsd
  c_week_usd constant numeric := 10000;        -- buyBoxWeekMonthlyUsd
  c_confirm_hours constant integer := 24;      -- confirmHours
  c_not_reread_hours constant integer := 30;   -- notRereadHours
  c_active_days constant integer := 7;         -- activeDays
  c_cooldown_days constant integer := 7;       -- figureCooldownDays
  c_fresh_hours constant integer := 26;        -- collectorFreshHours
  c_min_share constant numeric := 0.9;         -- collectorMinShare
  c_max_posts constant integer := 5;           -- slackMaxNewPerClientDay
  c_dashboard constant text := 'https://ifai-dashboard.netlify.app/dashboard';

  t record;
  a record;
  v_now timestamptz := now();
  v_key text;
  v_brand text;
  v_base date;
  v_readings jsonb;
  v_total integer;
  v_read integer;
  v_quiet boolean;
  v_held jsonb;
  v_left jsonb;
  v_wait jsonb;
  v_held_sum numeric;
  v_wait_sum numeric;
  v_threshold numeric;
  v_not_reread boolean;
  v_new jsonb;
  v_new_sum numeric;
  v_new_count integer;
  v_first timestamptz;
  v_id uuid;
  v_seen text;
  v_text text;
  v_summary jsonb := '[]'::jsonb;
  v_opened integer;
  v_confirmed integer;
  v_reversed integer;
begin
  for t in
    select tn.client_key as data_key, tn.client_config->>'set_aside_key' as set_aside_key, tn.name as brand
    from core.tenant tn
    where tn.is_active and tn.client_config ? 'set_aside_key'
  loop
    v_key := t.set_aside_key;
    v_brand := t.brand;
    v_opened := 0; v_confirmed := 0; v_reversed := 0;

    -- Expire confirmed alerts 7 days after confirmation.
    update public.canvas_change_alerts x set status = 'expired', ended_at = v_now, updated_at = v_now
    where x.client_key = v_key and x.status = 'confirmed' and x.confirmed_at <= v_now - make_interval(days => c_active_days);

    -- The latest Featured Offer reading per listing.
    select coalesce(jsonb_object_agg(r.asin, jsonb_build_object(
             'state', r.featured_offer_state, 'checked', r.featured_offer_checked_at,
             'err', nullif(btrim(coalesce(r.featured_offer_last_error, '')), ''), 'title', r.title)), '{}'::jsonb),
           count(*),
           count(*) filter (where r.featured_offer_checked_at >= v_now - make_interval(hours => c_fresh_hours))
      into v_readings, v_total, v_read
    from core_read.canvas_retail_listings r
    where r.client_key = t.data_key;
    v_quiet := v_total = 0 or v_read::numeric / v_total < c_min_share;

    -- 1. Confirm or reverse Buy Box changes still confirming (spec 3.2). A gap leaves them waiting.
    for a in
      select * from public.canvas_change_alerts x
      where x.client_key = v_key and x.figure_key = 'line:buy_box' and x.status = 'confirming'
      for update
    loop
      select
        coalesce(jsonb_agg(c.l) filter (where c.cls = 'held'), '[]'::jsonb),
        coalesce(jsonb_agg(c.l || jsonb_build_object('after', c.state)) filter (where c.cls = 'left'), '[]'::jsonb),
        coalesce(jsonb_agg(c.l) filter (where c.cls = 'wait'), '[]'::jsonb),
        coalesce(sum((c.l->>'monthly')::numeric) filter (where c.cls = 'held'), 0),
        coalesce(sum((c.l->>'monthly')::numeric) filter (where c.cls = 'wait'), 0),
        coalesce(bool_or(c.cls = 'wait' and c.since <= v_now - make_interval(hours => c_not_reread_hours)), false)
        into v_held, v_left, v_wait, v_held_sum, v_wait_sum, v_not_reread
      from (
        select e.l, e.since, rd->>'state' as state,
          case
            when rd->>'state' is not null and rd->>'state' <> 'withheld' and (rd->>'checked')::timestamptz >= e.since then 'left'
            when rd->>'state' = 'withheld' and (rd->>'checked')::timestamptz >= e.since + make_interval(hours => c_confirm_hours)
                 and rd->>'err' is null then 'held'
            else 'wait'
          end as cls
        from (
          select l, coalesce((l->>'since')::timestamptz, a.change_at) as since
          from jsonb_array_elements(a.listings) l
        ) e
        left join lateral (select v_readings->(e.l->>'asin') as rd) q on true
      ) c;

      v_threshold := case a.change_window when '7d' then c_week_usd else c_day_usd end;
      if v_held_sum >= v_threshold then
        update public.canvas_change_alerts x set status = 'confirmed', confirmed_at = v_now, delta = round(v_held_sum, 2),
          listings = v_held, updated_at = v_now,
          notes = x.notes || jsonb_build_object('left', v_left, 'waiting', v_wait)
        where x.id = a.id;
        -- The larger change leads: smaller confirmed changes in the slot end.
        update public.canvas_change_alerts x set status = 'expired', ended_at = v_now, updated_at = v_now,
          notes = x.notes || jsonb_build_object('replacedBy', a.change_window || ' ' || a.change_at::text)
        where x.client_key = v_key and x.figure_key = a.figure_key and x.direction = a.direction and x.status = 'confirmed'
          and x.id <> a.id and abs(x.delta) < v_held_sum;
        v_confirmed := v_confirmed + 1;
        if a.direction = 'loss' then
          v_text := format('Confirmed, %s: the change from %s held, %s a month (analyst estimate) on %s listing%s.',
            v_brand, to_char(a.change_at at time zone 'utc', 'FMDD Mon'), public.canvas_change_alert_money(v_held_sum),
            jsonb_array_length(v_held), case when jsonb_array_length(v_held) = 1 then '' else 's' end)
            || case when a.shadow then ' Shadow: the client does not see this yet.' else '' end;
          perform public.canvas_change_alert_notify(v_key, 'confirmed', v_text, a.id);
        end if;
      elsif v_held_sum + v_wait_sum < v_threshold then
        -- Its held and waiting listings can no longer reach the rule: the change undid itself.
        update public.canvas_change_alerts x set status = 'reversed', ended_at = v_now, updated_at = v_now,
          notes = x.notes || jsonb_build_object('left', coalesce(x.notes->'left', '[]'::jsonb) || v_left)
        where x.id = a.id;
        v_reversed := v_reversed + 1;
        if a.direction = 'loss' then
          v_text := format('Reversed, %s: the change from %s UTC on %s undid itself after %s hours. Nothing showed to the client.',
            v_brand, to_char(a.change_at at time zone 'utc', 'HH24:MI'), to_char(a.change_at at time zone 'utc', 'FMDD Mon'),
            round(extract(epoch from (v_now - a.change_at)) / 3600));
          perform public.canvas_change_alert_notify(v_key, 'reversed', v_text, a.id);
        end if;
      else
        -- Still confirming: shrink to the listings still in it, so a stale change never blocks a new one.
        if jsonb_array_length(v_left) > 0 then
          update public.canvas_change_alerts x set listings = v_held || v_wait, delta = round(v_held_sum + v_wait_sum, 2),
            updated_at = v_now, notes = x.notes || jsonb_build_object('left', coalesce(x.notes->'left', '[]'::jsonb) || v_left)
          where x.id = a.id;
        end if;
        if v_not_reread and not (a.notes ? 'notRereadPosted') then
        update public.canvas_change_alerts x set updated_at = v_now,
          notes = x.notes || jsonb_build_object('notRereadPosted', v_now,
            'notReread', (select jsonb_agg(w->>'asin') from jsonb_array_elements(v_wait) w))
        where x.id = a.id;
        v_text := format('Not re-read, %s: %s listing%s in the change from %s %s not been read again in %s hours, so the change stays confirming.',
          v_brand, jsonb_array_length(v_wait), case when jsonb_array_length(v_wait) = 1 then '' else 's' end,
          to_char(a.change_at at time zone 'utc', 'FMDD Mon'),
          case when jsonb_array_length(v_wait) = 1 then 'has' else 'have' end, c_not_reread_hours);
        perform public.canvas_change_alert_notify(v_key, 'not_reread', v_text, a.id);
        end if;
      end if;
    end loop;

    -- 2. The collector guard (spec section 8): no new alert while readings are missing; one note a day.
    if v_quiet then
      if not exists (select 1 from public.canvas_change_alert_posts p where p.client_key = v_key and p.kind = 'collector_quiet'
                     and p.posted_at > v_now - interval '24 hours') then
        perform public.canvas_change_alert_notify(v_key, 'collector_quiet', format(
          'Collector quiet, %s: %s%% of listings (%s of %s) were read in the last %s hours, so no new Buy Box alert opens until readings resume.',
          v_brand, case when v_total = 0 then 0 else round(100.0 * v_read / v_total) end, v_read, v_total, c_fresh_hours), null);
      end if;
      v_summary := v_summary || jsonb_build_object('client', v_key, 'quiet', true, 'confirmed', v_confirmed, 'reversed', v_reversed, 'opened', 0);
      continue;
    end if;

    -- 3. Listings withheld now whose latest save showed them known and not withheld (new listings never count).
    select max(l.day) into v_base from public.canvas_daily_listing_lines l where l.client_key = v_key and l.line_id = 'buy_box';
    if v_base is null then
      v_summary := v_summary || jsonb_build_object('client', v_key, 'quiet', false, 'base', null, 'confirmed', v_confirmed, 'reversed', v_reversed, 'opened', 0);
      continue;
    end if;

    select
      coalesce(jsonb_agg(jsonb_build_object(
        'asin', s.asin, 'title', coalesce(rd->>'title', s.title), 'before', s.state, 'after', 'withheld',
        'monthly', round(s.if_withheld_mid / 12, 2),
        'since', coalesce((
          select max(ol->>'since') from public.canvas_change_alerts o, jsonb_array_elements(o.listings) ol
          where o.client_key = v_key and o.figure_key = 'line:buy_box' and o.status = 'confirming' and ol->>'asin' = s.asin
        ), to_jsonb(v_now)#>>'{}')
      ) order by s.if_withheld_mid desc nulls last), '[]'::jsonb),
      coalesce(sum(s.if_withheld_mid / 12), 0),
      count(*)
      into v_new, v_new_sum, v_new_count
    from public.canvas_daily_listing_lines s
    cross join lateral (select v_readings->s.asin as rd) q
    where s.client_key = v_key and s.day = v_base and s.line_id = 'buy_box'
      and s.state is not null and s.state <> 'withheld' and rd->>'state' = 'withheld';

    if v_new_count > 0 and v_new_sum >= c_day_usd
       -- One alert per client, figure and direction per 7 days, unless this one is larger.
       and not exists (
         select 1 from public.canvas_change_alerts o
         where o.client_key = v_key and o.figure_key = 'line:buy_box' and o.direction = 'loss'
           and o.status in ('confirming', 'confirmed') and o.change_at >= v_now - make_interval(days => c_cooldown_days)
           and abs(o.delta) >= round(v_new_sum, 2))
       -- A flap counts once: every listing already sat in a change that reversed in the last 7 days.
       and not exists (
         select 1 from public.canvas_change_alerts o
         where o.client_key = v_key and o.figure_key = 'line:buy_box' and o.direction = 'loss' and o.status = 'reversed'
           and o.change_at >= v_now - make_interval(days => c_cooldown_days)
           and not exists (
             select 1 from jsonb_array_elements(v_new) n
             where not exists (select 1 from jsonb_array_elements(o.listings) ol where ol->>'asin' = n->>'asin')))
    then
      -- A larger change replaces a smaller one still confirming; a confirmed one keeps leading until this confirms.
      update public.canvas_change_alerts o set status = 'expired', ended_at = v_now, updated_at = v_now,
        notes = o.notes || jsonb_build_object('replacedBy', '1d ' || v_now::text)
      where o.client_key = v_key and o.figure_key = 'line:buy_box' and o.direction = 'loss'
        and o.status = 'confirming' and o.change_at >= v_now - make_interval(days => c_cooldown_days);

      insert into public.canvas_change_alerts (client_key, figure_key, change_at, base_day, change_window, kind, direction,
        delta, listings, status, shadow, opened_by)
      values (v_key, 'line:buy_box', v_now, v_base, '1d', 'dollars', 'loss', round(v_new_sum, 2), v_new, 'confirming', p_shadow, 'hourly')
      returning id into v_id;
      v_opened := 1;

      select min((n->>'since')::timestamptz) into v_first from jsonb_array_elements(v_new) n;
      select string_agg(x.asin || ' withheld on ' || x.days, '; ') into v_seen
      from (
        select l.asin, string_agg(to_char(l.day, 'FMDD Mon'), ', ' order by l.day) as days
        from public.canvas_daily_listing_lines l
        where l.client_key = v_key and l.line_id = 'buy_box' and l.state = 'withheld'
          and l.day between v_base - 30 and v_base - 1
          and l.asin in (select n->>'asin' from jsonb_array_elements(v_new) n)
          and not exists (select 1 from public.canvas_daily_listing_lines y where y.client_key = v_key and y.line_id = 'buy_box'
                          and y.asin = l.asin and y.day = l.day - 1 and y.state = 'withheld')
        group by l.asin
      ) x;

      if public.canvas_change_alert_posted_today(v_key) < c_max_posts then
        v_text := format('Change alert, %s: %s listing%s went to Buy Box withheld at %s UTC on %s, %s a month in all (analyst estimate). %s. Confirming: joins the totals at %s UTC on %s if it holds.%s Open the listings: %s?client=%s',
          v_brand, v_new_count, case when v_new_count = 1 then '' else 's' end,
          to_char(v_first at time zone 'utc', 'HH24:MI'), to_char(v_first at time zone 'utc', 'FMDD Mon'),
          public.canvas_change_alert_money(v_new_sum),
          (select string_agg(n->>'asin' || coalesce(' ' || (n->>'title'), '') || ' (' || public.canvas_change_alert_money((n->>'monthly')::numeric) || ')', ', ')
             from (select n from jsonb_array_elements(v_new) n limit 5) z),
          to_char((v_first + make_interval(hours => c_confirm_hours)) at time zone 'utc', 'HH24:MI'),
          to_char((v_first + make_interval(hours => c_confirm_hours)) at time zone 'utc', 'FMDD Mon'),
          coalesce(' Seen before: ' || v_seen || '.', ''), c_dashboard, t.data_key)
          || case when p_shadow then ' Shadow: the client does not see this yet.' else '' end;
        perform public.canvas_change_alert_notify(v_key, 'opened', v_text, v_id);
      else
        perform public.canvas_change_alert_notify(v_key, 'digest', format('%s: 1 more change today (line:buy_box %s a month). See the staff view.',
          v_brand, public.canvas_change_alert_money(v_new_sum)), v_id);
      end if;
    end if;

    v_summary := v_summary || jsonb_build_object('client', v_key, 'quiet', false, 'base', v_base,
      'confirmed', v_confirmed, 'reversed', v_reversed, 'opened', v_opened);
  end loop;
  return v_summary;
end;
$$;

revoke all on function public.canvas_daily_save(text, date, jsonb, jsonb, boolean) from public, anon, authenticated;
revoke all on function public.canvas_change_alert_upsert(jsonb) from public, anon, authenticated;
revoke all on function public.canvas_change_alerts_recent(text, timestamptz) from public, anon, authenticated;
revoke all on function public.canvas_change_alert_posted_today(text) from public, anon, authenticated;
revoke all on function public.canvas_change_alert_post_log(text, text, text, boolean, text, timestamptz) from public, anon, authenticated;
revoke all on function public.canvas_change_alert_money(numeric) from public, anon, authenticated;
revoke all on function public.canvas_change_alert_notify(text, text, text, uuid) from public, anon, authenticated;
revoke all on function public.canvas_change_alerts_hourly(boolean) from public, anon, authenticated;

grant execute on function public.canvas_daily_save(text, date, jsonb, jsonb, boolean) to service_role;
grant execute on function public.canvas_change_alert_upsert(jsonb) to service_role;
grant execute on function public.canvas_change_alerts_recent(text, timestamptz) to service_role;
grant execute on function public.canvas_change_alert_posted_today(text) to service_role;
grant execute on function public.canvas_change_alert_post_log(text, text, text, boolean, text, timestamptz) to service_role;

notify pgrst, 'reload schema';
