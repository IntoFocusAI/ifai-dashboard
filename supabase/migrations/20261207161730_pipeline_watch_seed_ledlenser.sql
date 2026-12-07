-- Pipeline watch registry, seed rows for Ledlenser.
--
-- STATUS: APPLIED to production 7 Dec 2026 16:17:30 UTC (version 20261207161730) by Claude for Brian Watson ("just go ahead", 7 Dec 2026),
-- with Toolbelt apply_migration (Fender assistant), name pipeline_watch_seed_ledlenser, without the
-- begin/commit lines. Needs 20261207120000_pipeline_watch_registry.sql first.
--
-- ADDITIVE ONLY. Inserts rows into the two new registry tables; nothing else is touched.
--
-- What it adds:
--   1. The Ledlenser watcher row (assistant AEO_Product_Research-Ledlenser, 2b7f7953). is_hub false.
--      watchdog_workflow_id is set by the update at the end (applied separately, after the workflow was created).
--   2. One command.pipeline_jobs row per scheduled workflow in the Ledlenser assistant, as listed by
--      manage_workflows on 7 Dec 2026 (12 workflows; Ledlenser has 0 scheduled tasks). The manual-only
--      zz_tmp_ledlenser_probe_workflow (87436630) is not listed; the watchdog skips zz_ names.
--      stale_after_hours is about 2x the interval plus 1 h.
--
-- Fender rows are NOT seeded here. They come with the Fender watchdog switch-over (ba72bbdd v14), which
-- will also make Fender the hub (is_hub = true). Until then nothing checks that the Ledlenser watchdog
-- itself runs; the Ledlenser watchdog says so in Slack once ("No hub check") until a hub row exists.
--
-- Check after applying:
--   select client_key, assistant_id, is_hub, watchdog_workflow_id from command.pipeline_watchers;
--     -- ledlenser | 2b7f7953-4eb9-4873-a636-3706d4ce3cd0 | false | c47be4c0-3ef5-4d51-b28f-06f250c84708
--   select count(*) from command.pipeline_jobs where client_key = 'ledlenser';   -- 12
--
-- Undo:
--   delete from command.pipeline_jobs where client_key = 'ledlenser';
--   delete from command.pipeline_watchers where client_key = 'ledlenser';

begin;

insert into command.pipeline_watchers (client_key, assistant_id, assistant_name, is_hub, battery_check, notes) values
  ('ledlenser', '2b7f7953-4eb9-4873-a636-3706d4ce3cd0', 'AEO_Product_Research-Ledlenser', false,
   '{"runs_table":"ledlenser.audit_runs","answers_table":"ledlenser.ai_simulations","start_dows":[1,3,5],"start_hour_utc":8,"publish_window_h":72,"quiet_h":3,"subchat":true,"ref":"Watchdog client_pipeline_watchdog, battery wrench ledlenser_ai_search_battery (4858570e)"}'::jsonb,
   'First client on the registry (7 Dec 2026).');

insert into command.pipeline_jobs (client_key, job_key, display_name, source_kind, toolbelt_id, stale_after_hours, severity, affects, freshness) values
 ('ledlenser','spec_readiness','Spec readiness checker','workflow','9118d36a-1585-404c-9307-c2c08a40711f',7,'red','Spec readiness and Findability scores are going stale.','{"kind":"job_state","table":"ledlenser.job_state","key":"spec_readiness"}'),
 ('ledlenser','walmart_prices','Walmart price checker','workflow','6526704f-457c-4d00-aa81-1c9ba4958494',17,'red','Walmart prices and MAP leakage are going stale.','{"kind":"job_state","table":"ledlenser.job_state","key":"map_leakage_walmart"}'),
 ('ledlenser','ai_battery_start','AI Search run start','workflow','c9e9f84e-83ef-494f-a03f-369bd8dda9e0',80,'red','No new AI Search run starts, so the dashboard keeps showing the last published run.',null),
 ('ledlenser','ai_battery_worker','AI Search battery worker','workflow','eca21fd9-fe56-482b-a118-27645db7a0bf',2,'red','The current AI Search run is not being answered, finalized or published.',null),
 ('ledlenser','ai_subchat','AI sub-chat lane','workflow','89c6f7a0-b259-4501-b89b-1eb9d8884153',2,'orange','The AI sub-chat comparison run is not being answered or closed. It does not publish to the dashboard.',null),
 ('ledlenser','keepa_history','Keepa history harvester','workflow','2b7f3916-6d5e-4a7b-bf54-929a5d6e3c42',5,'red','Daily sales rank and price history are not being updated, so out-of-stock and sales-loss figures go stale.','{"kind":"job_state","table":"ledlenser.job_state","key":"keepa_history"}'),
 ('ledlenser','keepa_content','Keepa listing content refresh','workflow','5a0cce6f-e9a7-4204-822f-e145a205df8f',49,'red','Listing description, A+ and video data are not being refreshed.','{"kind":"max_column","table":"ledlenser.listing_content","column":"content_checked_at"}'),
 ('ledlenser','omnichannel_sync','Omnichannel sync (Buy Box and featured offer)','workflow','3e0870e4-6b8f-472c-95e5-40312021ffe8',13,'red','Buy Box and featured offer figures are going stale.','{"kind":"job_state","table":"ledlenser.job_state","key":"featured_offer_keepa"}'),
 ('ledlenser','buybox_sellers','Buy Box seller harvester','workflow','1e6afe61-6ebf-4441-9e2f-131cb7a3e001',49,'red','Buy Box seller names are not being refreshed.','{"kind":"job_state","table":"ledlenser.job_state","key":"buybox_seller_harvester"}'),
 ('ledlenser','catalog_harvester','Catalog harvester','workflow','653feccf-17e0-4cbc-812c-02012efe8e79',49,'red','New Ledlenser listings and price changes from Keepa are not being loaded.','{"kind":"job_state","table":"ledlenser.job_state","key":"catalog_harvester"}'),
 ('ledlenser','smartscout_snapshot','SmartScout snapshot','workflow','08479466-1914-4288-bb8f-35cc7248e1f2',170,'red','SmartScout sales estimates are not being refreshed.','{"kind":"job_state","table":"ledlenser.job_state","key":"smartscout_snapshot"}'),
 ('ledlenser','r15_price_match','R-15 price-match search','workflow','2928e1d0-de6b-4369-8417-e53eb1364f65',49,'orange','Withheld listings are not being searched for price matches.',null);

commit;

-- Applied 7 Dec 2026 16:22:25 UTC (version 20261207162225) as migration pipeline_watch_ledlenser_watchdog_id, after the workflow was created:
update command.pipeline_watchers set watchdog_workflow_id = 'c47be4c0-3ef5-4d51-b28f-06f250c84708', updated_at = now() where client_key = 'ledlenser';
