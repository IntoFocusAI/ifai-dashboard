-- Pipeline watch registry: Fender rows, and Fender's watchdog becomes the hub.
--
-- STATUS: APPLIED to production 7 Dec 2026 20:00:52 UTC (version 20261207200052) by Claude for Brian Watson
-- ("let's work on the alerts", 7 Dec 2026), with Toolbelt apply_migration (Fender assistant), name
-- pipeline_watch_seed_fender, without the begin/commit lines. Needs 20261207120000_pipeline_watch_registry.sql.
--
-- ADDITIVE ONLY. Two new nullable columns on command.pipeline_jobs and new rows in the two registry tables.
-- No existing row, table, view, function, policy or grant is changed. Read only by the watchdog wrenches.
--
-- What it adds:
--   1. command.pipeline_jobs.schedule_label and alert_ref (text, nullable): the "Normally runs" text and the
--      reference line of a workflow alert, so Fender's alerts read exactly as before the switch-over.
--   2. The Fender watcher row (assistant AEO_Product_Research-FenderTest, 8a2db70d), is_hub = true, with its
--      watchdog workflow e2212998 ("Slack watchdog: pipeline health to #data-alerts"). battery_check is null:
--      Fender's battery stall rules stay in fender_ai_battery_stall_alert (a7e26aad) for now.
--      As the hub, fender_slack_watchdog (ba72bbdd v16) checks that every other active watcher's watchdog ran in
--      the last 3 hours. The Ledlenser watchdog's "No hub check" alert resolves once this row exists.
--   3. One command.pipeline_jobs row per active Fender scheduled task (20) and scheduled workflow (6), as listed
--      on 7 Dec 2026 at 19:50 UTC. Display names, severity, "what this affects", the ignored error and the
--      job_state keys are copied from ba72bbdd v15's JOBS / JOB_STATE / WORKFLOWS, so alerts read the same.
--      stale_after_hours for tasks is the threshold v15 computed (2x the interval, or its override).
--      New watched jobs: R-15 price-match search (3ac09760), daily cost report (0e8ca226) and the AI engine
--      error check (985ced2d, created 7 Dec 16:09 UTC; it runs for all clients but lives in Fender's assistant).
--      Not registered: paused tasks, manual-only workflows, zz_ workflows and the watchdog's own workflow.
--   freshness records: v16 reads the job_state ones (kind job_state, table command.fmic_job_state) and the
--   Findability abort flag from here. The max_column / storage_file records describe sources v16 still reads
--   in code (same as v15).
--
-- Check after applying:
--   select client_key, is_hub, watchdog_workflow_id from command.pipeline_watchers order by 1;
--     -- fender | true | e2212998-...   ledlenser | false | c47be4c0-...
--   select source_kind, count(*) from command.pipeline_jobs where client_key = 'fender' group by 1;
--     -- scheduled_task 20, workflow 6
--
-- Undo (switch the Fender watchdog back to v15 first, or v16 posts "Watchdog check failed: registry" and uses
-- its built-in list; the Ledlenser watchdog posts "No hub check" again once the hub row is gone):
--   delete from command.pipeline_jobs where client_key = 'fender';
--   delete from command.pipeline_watchers where client_key = 'fender';
--   alter table command.pipeline_jobs drop column if exists schedule_label, drop column if exists alert_ref;

begin;

alter table command.pipeline_jobs add column schedule_label text, add column alert_ref text;
comment on column command.pipeline_jobs.schedule_label is 'Optional "Normally runs" text for alerts, e.g. "every 6 hours (02:00, 08:00, 14:00, 20:00 UTC)".';
comment on column command.pipeline_jobs.alert_ref is 'Optional last line of an alert naming the workflow and wrench, e.g. "Workflow: ... (8d3b06ee), wrench ... (c4174648)".';

insert into command.pipeline_watchers (client_key, assistant_id, assistant_name, slack_channel, watchdog_workflow_id, is_hub, battery_check, notes) values
  ('fender', '8a2db70d-9381-421f-a057-e47fba63a5f1', 'AEO_Product_Research-FenderTest', 'C0CGQ6EBL5V',
   'e2212998-b1a4-4987-bb5e-f36d1ef87ad1', true, null,
   'Hub (7 Dec 2026). Watchdog wrench fender_slack_watchdog (ba72bbdd), not client_pipeline_watchdog. Battery stall rules: fender_ai_battery_stall_alert (a7e26aad).');

insert into command.pipeline_jobs (client_key, job_key, display_name, source_kind, toolbelt_id, stale_after_hours, severity, affects, freshness, check_outputs, ignore_error_regex, schedule_label, alert_ref) values
 -- scheduled tasks (legacy; protocol rule 2)
 ('fender','spec_readiness','Spec readiness checker','scheduled_task','72287fdd-ea25-4f55-bc36-d65179694297',2,'red','Spec readiness scores on the dashboard are going stale.','{"kind":"job_state","table":"command.fmic_job_state","key":"spec_readiness"}',true,null,null,null),
 ('fender','dashboard_metrics_sync','Dashboard metrics sync','scheduled_task','7d61cb86-99ba-4c6e-bcb0-3175668fb7bf',26,'red','Headline numbers on the dashboard canvas are not being refreshed.','{"kind":"storage_file","file":"fender-v3-spec.json"}',true,null,null,null),
 ('fender','ai_battery_start_sun','AI Search run start','scheduled_task','cb8b49c5-c605-4098-a6bd-4e2ac53479a1',144,'red','No new AI Search run starts, so the dashboard keeps showing the last published run.','{"kind":"max_column","table":"command.fmic_audit_runs","column":"started_at","where":"run_kind = ''ai_simulation''"}',true,null,null,null),
 ('fender','ai_battery_start_tue','AI Search run start','scheduled_task','b31ad442-387f-4d7d-8ab4-941cb3d8b74a',144,'red','No new AI Search run starts, so the dashboard keeps showing the last published run.','{"kind":"max_column","table":"command.fmic_audit_runs","column":"started_at","where":"run_kind = ''ai_simulation''"}',true,null,null,null),
 ('fender','ai_battery_start_thu','AI Search run start','scheduled_task','38758ecb-29f1-49da-ab87-6dfec40322f8',144,'red','No new AI Search run starts, so the dashboard keeps showing the last published run.','{"kind":"max_column","table":"command.fmic_audit_runs","column":"started_at","where":"run_kind = ''ai_simulation''"}',true,null,null,null),
 ('fender','ai_battery_worker','AI Search battery worker','scheduled_task','2c847070-3330-4838-8bcd-eb2d95746cda',1,'red','The current AI Search run is not being answered, finalized or published.',null,true,'Wrench execution timeout after 540000ms',null,null),
 ('fender','walmart_map','Walmart MAP checker','scheduled_task','37afeb74-b7e4-4074-9e38-548d4aed6a1b',2,'red','Walmart prices and MAP leakage on the dashboard are going stale.','{"kind":"job_state","table":"command.fmic_job_state","key":"map_leakage_walmart"}',true,null,null,null),
 ('fender','musiciansfriend_map','Musician''s Friend MAP checker','scheduled_task','f75da59f-de67-44e0-a3a3-b050f15b23ee',2,'red','Musician''s Friend prices and MAP leakage on the dashboard are going stale.','{"kind":"job_state","table":"command.fmic_job_state","key":"map_parity_musiciansfriend"}',true,null,null,null),
 ('fender','omnichannel_sync','Omnichannel sync (Buy Box and featured offer)','scheduled_task','fe89922a-a0a0-491c-99b3-3cdb7ca8ff3d',2,'red','Buy Box and featured offer figures on the dashboard are going stale.','{"kind":"job_state","table":"command.fmic_job_state","key":"featured_offer_keepa"}',true,null,null,null),
 ('fender','copy_upkeep','Copy upkeep (prompt sync and write replay)','scheduled_task','bae7ec4b-4d46-42f1-b54e-fc0560e2a6f1',2,'orange','The sandbox, mirror and Claude copies are not being caught up. Production and the dashboard are fine.',null,true,null,null,null),
 ('fender','keepa_history','Keepa history harvester','scheduled_task','f8306707-4342-4b39-bf27-765d49702aba',4,'red','Daily sales rank and price history are not being updated, so out-of-stock and sales-loss figures go stale.','{"kind":"job_state","table":"command.fmic_job_state","key":"keepa_history"}',true,null,null,null),
 ('fender','keepa_content','Keepa listing content refresh','scheduled_task','5b3e8ab7-3d48-4486-b5d7-608268f7ebc0',48,'red','Listing description, A+ and video data are not being refreshed.','{"kind":"max_column","table":"command.fmic_listing_content","column":"content_checked_at"}',true,null,null,null),
 ('fender','smartscout_snapshot','SmartScout snapshot','scheduled_task','5c1eabf2-aef8-4b9f-be6c-44535d61552d',336,'red','SmartScout sales estimates are not being refreshed.','{"kind":"job_state","table":"command.fmic_job_state","key":"smartscout_snapshot"}',true,null,null,null),
 ('fender','monday_ai_check','Monday AI Search check','scheduled_task','5628f294-f49f-406f-ab47-2157f2328c3c',336,'orange','The weekly AI Search check is not running, so a failed run may go unreported.',null,true,null,null,null),
 ('fender','ai_stall_alert','AI battery stall alert','scheduled_task','3c289d5a-c1ba-47ce-8764-e2c2bdcceee7',4,'orange','The AI battery stall check is not running, so a stuck run may go unreported.',null,true,null,null,null),
 ('fender','drift_sandbox','Copy drift checks','scheduled_task','376fd89b-7005-48fd-8f7a-b1d89f1400bd',10.6667,'orange','The copies are not being compared with production. Production and the dashboard are fine.',null,true,null,null,null),
 ('fender','drift_mirror','Copy drift checks','scheduled_task','2915ab58-0eb8-453b-b03b-7715a8afbd16',10.6667,'orange','The copies are not being compared with production. Production and the dashboard are fine.',null,true,null,null,null),
 ('fender','drift_claude','Copy drift checks','scheduled_task','971d9321-d2dc-423c-9643-a4b98021d3e7',10.6667,'orange','The copies are not being compared with production. Production and the dashboard are fine.',null,true,null,null,null),
 ('fender','ai_subchat','AI sub-chat lane','scheduled_task','2451bb7a-246b-45fa-a47c-133d73a009ac',2,'orange','The AI sub-chat lane run is not being answered or closed. It does not publish to the dashboard.',null,true,null,null,null),
 ('fender','site_type','Site type classifier','scheduled_task','5566cef8-41de-4edc-ab8d-14c4b61140ba',48,'red','Newly cited domains are not being classified by site type.',null,true,null,null,null),
 -- workflows
 ('fender','findability','Findability recheck','workflow','1bb03a5c-7ec0-44d8-be2a-cd536280479f',1,'red','fender.com Findability is not being refreshed.','{"kind":"job_state","table":"command.fmic_job_state","key":"findability_recheck","abort_flag":true}',false,null,'every 30 minutes','Workflow: Fender Findability weekly recheck (1bb03a5c), wrench fender_findability_recheck (ac814a8b)'),
 ('fender','catalog_harvester','Catalog harvester','workflow','8d3b06ee-d3ff-47a2-94e9-53310361ce69',13,'red','New Fender listings and price changes from Keepa are not being loaded.',null,true,null,'every 6 hours (02:00, 08:00, 14:00, 20:00 UTC)','Workflow: Fender catalog harvester (every 6h) (8d3b06ee), wrench fender_catalog_harvester (c4174648)'),
 ('fender','buybox_seller_harvester','Buy Box seller harvester','workflow','0a17de3b-e968-428e-80dd-def08c09745a',13,'red','Buy Box seller names are not being refreshed.',null,true,null,'every 6 hours (02:30, 08:30, 14:30, 20:30 UTC)','Workflow: Fender Buy Box seller harvester (every 6h) (0a17de3b), wrench fender_buybox_seller_harvester (892063d0)'),
 ('fender','r15_price_match','R-15 price-match search','workflow','3ac09760-6114-4a7f-b1fb-f08c740d9072',49,'orange','Withheld listings are not being searched for price matches.',null,true,null,'daily at 14:41 UTC','Workflow: Fender R-15 price-match search (3ac09760), wrench r15_price_match_search (558a63f3)'),
 ('fender','cost_report','Daily cost report','workflow','0e8ca226-9631-4e12-9f5a-ca2ba117af4f',3,'orange','Toolbelt run costs are not being recorded, and the daily summary in #cost-updates may not post. Missed hours cannot be filled in later.',null,true,null,'every hour at :05 UTC','Workflow: Fender daily cost report to #cost-updates (0e8ca226), wrench fender_daily_cost_report (5b104f82)'),
 ('fender','ai_engine_error_check','AI engine error check','workflow','985ced2d-bddd-48e9-9021-88dff9e20533',49,'red','Engine error text in stored AI answers is not being marked, so it can count as real answers in AI Search figures.',null,true,null,'daily at 13:10 UTC','Workflow: AI engine error check (daily, all clients) (985ced2d), wrench ai_engine_error_check (f949de6a)');

commit;
