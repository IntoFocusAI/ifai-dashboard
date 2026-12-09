-- Applied to production 9 Dec 2026 about 22:14 UTC by Brian Watson (SQL editor; PR 472).
--
-- #status-alerts bot: add the Pipedream status page (https://status.pipedream.com).
--
-- Not dashboard work. Brian Watson applies it; no Brian Magazu approval is needed.
--
-- ADDITIVE: one new row in ops.status_feeds. No existing object, row or permission is changed.
--
-- The row starts seeded = TRUE on purpose (the earlier feeds started false). With seeded = true
-- the first poll runs the normal path:
--   * incidents already resolved are recorded quietly (no post), as the function always does;
--   * incidents older than 7 days are skipped;
--   * an incident still OPEN gets a top message in #status-alerts with every update so far
--     threaded under it, and is then followed to resolution like any other.
-- On 9 Dec 2026 that means one thread: "Outage" (critical, opened 4 Dec, status identified,
-- 13 updates). To add the feed without posting it instead, change seeded to false below.
--
-- Logo: upload pipedream.png to the public Storage bucket status-logos (same as the other feeds).
-- A missing file just shows Slack's default image.
--
-- Check after applying (within a minute):
--   select key, seeded, last_ok_at, last_error from ops.status_feeds where key = 'pipedream';
--     -- last_ok_at set, last_error null
--   select incident_id, title, status, slack_ts, resolved_posted from ops.status_incidents
--    where source = 'pipedream' order by opened_at desc;
--     -- the open incident has slack_ts set; resolved ones have slack_ts null
--   select * from ops.status_runs order by id desc limit 3;   -- errors = []
--
-- Undo:
--   delete from ops.status_incidents where source = 'pipedream';  -- cascades ops.status_updates
--   delete from ops.status_feeds where key = 'pipedream';
--   -- Slack posts already made stay; delete them by hand if wanted.

begin;

insert into ops.status_feeds (key, display_name, url, page_url, kind, seeded, icon_url) values
  ('pipedream', 'Pipedream', 'https://status.pipedream.com/api/v2/incidents.json',
   'https://status.pipedream.com', 'statuspage', true,
   'https://qftczrlksczfimnzfiov.supabase.co/storage/v1/object/public/status-logos/pipedream.png');

commit;
