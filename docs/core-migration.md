# Core multi-tenant migration

Plan documents (shared Drive, 17 Nov 2026): `rm-multi-tenant-migration-plan.md`, `rm-schema-mapping-old-to-new.md`, `rm-core-schema-diagrams.md` (and `.html`), `rm-frontend-effort-assessment.md`.

## Decisions (18 Nov 2026, Brian Watson)

| ID | Decision | Effect on the plan |
|---|---|---|
| D0 | Move to one `core` schema with `tenant_id` on every table. | No new per-brand schemas or brand-named columns, including for Ledlenser. Brand #3 onboards straight into `core`. |
| D1 | Identity stays on `command.organizations` and `command.organization_memberships` (changed 8 Dec 2026: the dashboard login decided on 23 Nov uses `command.*` only, and `public` has no client organizations). | `core.tenant.org_id` points to `command.organizations`. Access checks reuse `command.can_read_organization`. The plan's "drop the `command` org tables" step is cancelled; the unused `public` identity tables are the candidates instead. |
| D2 | External and dealer users will log in later. | Build `core.member_scope` in Phase 0 so access rules aren't retrofitted. Login and permission UI come later. |
| D3 | Keep 13 months of raw observations in **monthly** partitions, keep daily rollups forever, and move raw data older than 13 months to cold Parquet storage. | Replaces the "30 days, daily partitions" wording in the plan. Revisit if one tenant's monthly partition passes about 10M rows. |
| D4 | Sandbox data is backfilled into `core` through the same crosswalk. | Not thrown away. |
| D5 | Approvals stay as AGENTS.md "Database changes" says: Brian Magazu approves additive changes; Brian Watson applies changes to existing objects. | No change to AGENTS.md. |

## Phase 0 checklist

- [x] Snapshot every live `canvas_*`, `canvas_private.*` and `ledlenser_private.*` view into `supabase/view-snapshots/` with `scripts/snapshot-canvas-views.sh` (87 views on 18 Nov 2026; refreshed 8 Dec 2026: 111 views, 22 new and 11 changed since 18 Nov, every file's definition checked by md5 against production). This becomes the contract the `core`-backed read layer must match. If the CLI has no project access, run the query in the script in the Supabase SQL Editor, copy the JSON result, and pass that file to `scripts/snapshot-canvas-views.py`.
- [ ] Contract tests: same fixtures, same column names, types and meaning for each view.
- [x] List every job that writes to the database: [core-migration-writers.md](core-migration-writers.md) (18 Nov 2026). Confirm the per-wrench target tables from wrench source before Phase 4.
- [x] Write the `core` DDL, RLS and partitions as migration files. They only add objects. Done in Phase 1 below.
- [ ] Finish the cut-off §9 (crosswalk keys) of the mapping document.

## Phase 1: the `core` schema (applied 8 Dec 2026)

`supabase/migrations/20261208160050_core_schema.sql`, applied to production 8 Dec 2026 by Claude for Brian Watson (Toolbelt `apply_migration`, version 20261208160050). Additive only.

- 21 tables and 5 monthly-partitioned observation tables (105 partitions: Nov 2025 to Jun 2027 plus a default each). pg_cron job `core_month_partitions` adds partitions on the 1st of each month.
- `core.tenant.org_id` points to `command.organizations` (D1). Every tenant table has one read policy: rows whose tenant the caller can read through `command.can_read_organization` (staff see every client, members their own). `core.seller`, `core.member_scope`, the partitions and `migration.*` are backend only. anon has no access to either schema.
- `service_role` (the collectors, from Phase 4) can insert and update reference tables and only insert observations. Nobody but the owner can delete.
- `core` is not in the PostgREST exposed schemas, so the app cannot reach it yet; Phase 5 adds read views.
- Not in the plan as written: listings use `external_id` (the ASIN on Amazon) instead of `asin`; `product_price_rule` also holds listing-level MAP (`listing_id`), because staff keep MAP per ASIN today.
- Test: `supabase/tests/core_isolation.test.sql` (RLS on every table and partition, no anon grants, append-only observations, each org sees only its own tenant, staff see both, backend-only tables refused, and the Phase 2 backfill adds nothing when run twice).

## Phase 2: reference data (applied 8 Dec 2026)

`supabase/migrations/20261208161211_core_reference_backfill.sql`, applied to production 8 Dec 2026 by Claude for Brian Watson (version 20261208161211). Copies tenants, brands and competitors, products and identifiers, listings, listing-to-product matches, MAP/MSRP, sellers, seller authorization, the question store and the sandbox metric registry, and maps sandbox rows in `migration.crosswalk` (D4). Re-runnable. Results: `select * from migration.backfill_check where phase = '2' order by id`.

Every step matched its legacy count (2 tenants; 4,359 products; 4,800 listings; 1,105 listing-to-product matches; 5,099 MAP/MSRP rules; 91 sellers; 100 questions with all revisions; 25 metrics) except Ledlenser identifiers, 362 → 340: 17 values are claimed by two SKUs. 11 are model numbers shared across editions (expected). **5 UPCs and 1 GTIN repeat on the Ledlenser brand sheet**: a sheet problem to raise with the client; core keeps the first SKU for each.

Fender listing-to-product matching uses the rules of `command.v_fmic_sku_map`, rewritten set-based: the view scans the dealer sheet once per listing and takes several minutes. Both gave the same 969 matches on 8 Dec.

## Phase 3: history backfill (applied 8 Dec 2026)

Brian Watson chose option A on 8 Dec: copy history now, then run a catch-up copy just before Phase 4 switches the collectors to core. Two additive migrations, applied to production 8 Dec 2026 by Claude for Brian Watson:

- `20261208164607_core_history_backfill_3a.sql`: the queue (`migration.backfill_queue`), the runner `migration.run_backfill_chunk()` and a temporary pg_cron job `core_phase3_backfill` that copies one chunk a minute inside the database (the connector stops at 120 seconds) and removes itself when the queue is empty. Each chunk is all-or-nothing and checks its own counts; a failed chunk keeps its error and can be retried by setting it back to `pending`. 3a copies Keepa days (price rows per channel plus a rank/rating row), retailer price checks, and the Buy Box hash log (one offer row per Featured Offer change).
- `20261208165341_core_history_backfill_3b.sql`: AI audit runs, answers, citations and probe plans; listing content snapshots (a new row only when content changes, not when only stock or fee metrics move); spec readiness (an Amazon and a brand-site observation per row) and findability attempts (web-page observations).

Only the last 13 months go to core (D3): from 1 Nov 2025. Older Keepa days stay in the legacy tables. Legacy tables are read, never changed.

Mapping choices (approved by Brian Watson, 8 Dec 2026):

- Legacy `prompt_revision_no` is empty on every AI answer, so each answer gets the prompt revision in force when it was made.
- Winners are matched to `core.competitor_brand` by name ("Fender/Squier" to Fender). "Error" and "Unclear" stay unmatched; the raw winner is kept in `detail`.
- `fender_win` and `brand_win` both become `client_win`; the legacy value is kept in `detail`.
- An audit run becomes one `reading_run` plus one `llm_run` per engine. Probe plans belong to the audit run, not one engine, so their `llm_run_id` is empty and `detail.reading_run_id` points to the run.

Results: `select fn, client_key, month, legacy_count, core_count, note from migration.backfill_queue order by id` (also copied to `migration.backfill_check`).

All 44 chunks done on 8 Dec 2026 (16:47–17:31 UTC); the job removed itself. Every check matched; no row landed in a default partition; no legacy row's ASIN was missing from core.

| Copy | Fender | Ledlenser |
|---|---|---|
| Keepa days (Nov 2025–8 Dec 2026), each with matching Buy Box price totals | 1,444,786 | 74,552 |
| Retailer price checks (price totals match to the cent) | 12,103 | 2,497 |
| Buy Box hash log → Featured Offer changes | 291,286 → 23,856 | 14,814 → 2,492 |
| AI answers (all with a prompt revision; every named winner matched a brand) | 41,177 | 12,365 |
| AI citations / probe plans | 102,323 / 1,440 | 30,323 / 561 |
| Spec readiness → Amazon + brand-site observations | 14,923 → 22,417 | 7,355 → 10,727 |
| Findability attempts | 5,005 | 7,355 |

Core now holds 1.36M price rows, 1.52M rank rows, 26K offer rows, 54K answers and 133K citations; the database is 3.9 GB.

Fixes on the day:

- `20261208172527_core_history_backfill_3a_fix.sql` (applied): 28 price-search rows have no retailer, only a domain. Their channel is now the retailer list's slug for that domain, else the domain (for example `chucklevins.com`). The two failed chunks were re-run.
- `20261208175751_core_content_snapshot_redo.sql` (applied 8 Dec 2026 17:57 UTC by Claude, approved by Brian Watson; it emptied `core.content_snapshot`). The first content copy kept 318,306 snapshots (679 MB) because older legacy rows carry `checked_at`, `raw_payload_ref` and `keepa_last_update`, which change on every read. Re-copied without them: Fender 17,266 snapshots (10,924 Oct, 5,245 Nov, 1,097 Dec), Ledlenser 1,696; 57 MB.

### Catch-up copy (applied 8 Dec 2026)

`20261208182114_core_history_catchup.sql`, applied 8 Dec 2026 18:21 UTC by Claude for Brian Watson. Adds one catch-up function per source (`migration.bf_cu_*`) and makes `migration.bf_ai` fill gaps: answers added to an audit run already copied join its engine run, late citations and probe plans are filled in, and audit runs still in progress at the first copy get their status, end time and counts refreshed. Each function copies only what core does not have yet, so it can run any number of times. A Keepa day already copied keeps its first values.

First run (8 Dec, 18:22–18:35 UTC): Ledlenser 60 retailer checks; Fender 1 Featured Offer change, 1 new audit run, 10 spec readiness rows (15 observations), 6 findability attempts. Nothing else had changed since the first copy.

To run it again (do this just before Phase 4 switches the collectors), as a migration:

```sql
insert into migration.backfill_queue (phase, fn, client_key, month)
select '3c', fn, client_key, current_date from migration.backfill_queue
where phase = '3c' and month = date '2026-12-08' on conflict do nothing;
select cron.schedule('core_phase3_backfill', '* * * * *',
  'set statement_timeout = ''25min''; select migration.run_backfill_chunk()');
```

Core reference data (products, listings, MAP, sellers) is not refreshed by the catch-up: re-run the Phase 2 file for that. On 8 Dec no legacy ASIN was missing from core.

## Phase 4: collectors write to core (started 8 Dec 2026)

Each collector keeps writing its legacy table and also sends the same rows to a `core.record_*` function. The core write never fails the collector run: an error is logged in the run's outputs (`core.errors`) and the catch-up copy (Phase 3c) fills the gap. Mapping lives in the database function, so every collector for that source shares it and it is tested locally.

| Source | Function | Collectors writing to core | Since |
|---|---|---|---|
| Keepa daily history | `core.record_keepa_days(client, run key, rows)` (migration 20261208190250) | Ledlenser `ledlenser_keepa_history_harvester` v3 (1ce2e69b); Fender `fender_keepa_history_harvester` v4 (3eb4e871, prod only, not the three copies) | 8 Dec 2026 |
| Retailer price checks | `core.record_retail_checks(client, run key, rows)` (migration 20261208193408) | Ledlenser `ledlenser_walmart_price_audit` v12 (c9e882ff); Fender `fender_retail_buybox_map_audit` v20 (1ecc6b76, Walmart), `fender_map_checker_musiciansfriend` v25 (a4c64ed0, Musician's Friend) | 8 Dec 2026 (Fender 9 Dec) |
| Spec readiness and findability | `core.record_spec_checks(client, run key, readiness rows, attempt rows)` (migration 20261208194003) | Ledlenser `ledlenser_spec_readiness_audit` v13 (74cb4763); Fender `fender_spec_readiness_audit` v18 (db3c834c, readiness), `fender_findability_recheck` v9 (ac814a8b, attempts) | 8 Dec 2026 (Fender 9 Dec) |
| Catalog listings and listing content | `core.record_catalog_content(client, run key, catalog rows, content rows)` (migration 20261208194718) | Ledlenser `ledlenser_catalog_harvester` v4 (c9086050), `ledlenser_keepa_content_enrich` v3 (e95ed157); Fender `fender_catalog_harvester` v19 (c4174648, per page), `fender_keepa_content_enrich` v4 (5310a0c4) | 8 Dec 2026 (Fender 9 Dec) |
| Featured Offer state and sellers | `core.record_offers(client, run key, map rows, seller rows)` (migration 20261208195145) | Ledlenser `ledlenser_omnichannel_audit_sync` v4 (0b870a0d, map rows), `ledlenser_buybox_seller_harvester` v3 (cd9cb626, sellers); Fender `fender_omnichannel_audit_sync` v17 (5be13583, map rows), `fender_buybox_seller_harvester` v8 (892063d0, sellers; same code body as the Ledlenser save) | 8 Dec 2026 (Fender 9 Dec) |
| AI answers (battery and sub-chat) | `core.record_ai_runs(client, audit run ids)` (migration 20261208195946) | Ledlenser `ledlenser_ai_search_battery` v8 (4858570e: finalize, publish, stale-run close), `ledlenser_ai_subchat_collector` v6 (d6c36609: finalize); Fender `fender_ai_simulation_battery_v11` v24 (34d68651: finalize, stale-run close in pick), `fender_ai_subchat_collector` v16 (63f7c160: finalize) | 8 Dec 2026 (Fender 9 Dec) |
| SmartScout product estimates | new table `core.market_estimate` and `core.record_smartscout(client, snapshot date)` (migration 20261208211300) | Ledlenser `ledlenser_smartscout_snapshot` v3 (cf36be66: after the legacy upsert); Fender `fender_smartscout_snapshot` v5 (46730735) | 8 Dec 2026 (Fender 9 Dec) |

First checks (8 Dec, manual run for 2 listings): 7 days re-read, 4 skipped as unchanged, 3 written; the latest core reading equals `ledlenser.keepa_daily` on all 16 December days (rank, reviews, Buy Box price). Fender, same check on 2 listings: 6 days re-read, 4 unchanged, 2 written, 16 of 16 December days equal `command.fmic_keepa_daily`; the sandbox, mirror and claude copies still written.

Walmart, first check (8 Dec, manual run for 3 listings): 3 legacy observations, 3 core rows, all fields equal, one reading_run. `record_retail_checks` takes the same rows as the legacy `retail_price_observations` insert, keeps priced, no_match and check_failed rows, uses the Phase 3 channel mapping, and skips a row already in core (same listing, channel and time), so a retry or the catch-up copy adds nothing. Its reading_run key is the one the Phase 3 copy used (`<legacy table>:<run id>`).

Spec, first check (8 Dec, manual run for 2 listings): 2 Amazon, 1 brand-site and 2 web_page observations; Amazon and brand-site completeness, page URL and Amazon field values equal the legacy rows. The collector passes the rows it just wrote, read back from `spec_readiness` (its batch) and `spec_findability_attempt` (its attempt keys), so core gets exactly what the legacy tables hold; mapping is the Phase 3 one.

Catalog and content, first checks (8 Dec): catalog harvester on one 10-listing page and content enricher on 2 listings; no new or changed listings, all 12 content rows unchanged in core. The legacy history logged 2 rows in that time, both changing only volatile Keepa fields (last price change, rating update, out-of-stock share), which the snapshot hash leaves out. The content hash is the one the history trigger and the Phase 3 copy use (941 of 946 current Ledlenser rows matched their latest core snapshot before the first call; the other 5 had changed since the catch-up). `keepa_stats` has no core table yet and is not sent.

Buy Box, first checks (8 Dec): before the first call, all 214 Ledlenser map rows equalled their latest core offer. The omnichannel sync (Keepa pass on 3 listings) wrote 3 offer changes and left 211 unchanged; afterwards the latest core offer again equals the map on all 214. The seller harvester (2 listings) found its one seller already current in core. A change counts only when one of the Phase 3 fingerprint fields changes (status, winner, offer price, withheld, Featured Offer state, observed price and seller), so Walmart or MAP columns on the same row do not add offer rows.

AI answers: a run is copied when it closes, not cell by cell, because a running run's error cells are retried and its answers re-scored in place. `record_ai_runs` copies only named runs that have closed, with the Phase 3 mapping (`migration.bf_ai`), skipping rows already in the crosswalk, and refreshes the status and published flag of every copied run of the client (so the run a publish replaced is refreshed too). Before it went live every closed Ledlenser AI run (12,365 answers) was already in core and none differed from the legacy rows. Its first real calls come with the next battery and sub-chat slots (Mon/Wed/Fri 08:00 UTC). Battery v8 checked with `close_stale` (nothing to close); sub-chat v6 checked with `status`.

The battery and sub-chat edits were saved with `zz_tool_wrench_patcher` (e5712d93, Ledlenser workspace): it applies exact-text edits to a wrench's active code and saves a new version, so a 50 KB script is not pasted by hand.

`record_keepa_days` keeps one reading_run per collector run. Collectors re-read the last two days on every run, so a day that has not changed since the latest core reading is skipped; a changed day gets a new reading. Readers take the latest reading of each listing and day.

SmartScout had no core table, so `core.market_estimate` is new (additive). It keeps every ASIN SmartScout returns, with `listing_id` null when the ASIN is not a core listing (decision: Brian Watson, 8 Dec 2026; most Fender SmartScout ASINs are not core listings). Money is in cents; one row per ASIN per snapshot, and a same-day re-run that changed values adds a newer row. The function reads the snapshot from the client's legacy table, so the collector change is one call and the catch-up copy uses the same code: all 38,884 legacy rows (13 snapshots, both clients) were copied on 8 Dec 2026.

Fender collectors (9 Dec 2026): all 11 Fender collector wrenches now call the same functions with client `fender`, after their legacy write (and after the sandbox, mirror and claude copies, which are unchanged). The core functions already handled both clients, so no migration was needed. Where a wrench builds its rows in SQL, the call reads the rows it just wrote back from the legacy table (by batch id, run id, attempt key or ASIN), so core gets exactly what the legacy table holds. Edits were saved with a copy of the patcher wrench in the Fender workspace (`zz_tool_wrench_patcher`, dd7be95c); every wrench's previous version is its rollback.

Fender scheduling still mixes workflows and prompt tasks (an LLM agent that runs the wrench). The core call is inside the wrench, so it runs however the wrench is started. Two things stay with prompt tasks until they become workflow steps: the AI battery's publish (the worker task publishes; each core copy refreshes the published flag of every copied run, so core catches up at the next close) and whether the task runs the wrench at all on a given day.

First checks (9 Dec, manual runs): Walmart v20 on 2 listings, 2 legacy observations and 2 core rows with equal price, status, time, URL and seller; spec v18 on 1 listing, 1 Amazon observation. The other Fender wrenches were checked only for matching edit points; their first scheduled runs show the result in output key `core`.

Next: check each Fender collector's first scheduled run (output key `core`), then re-run the catch-up before Phase 5.

## Phase 5: read views (started 9 Dec 2026)

Schema `core_read` (migration 20261209152017, applied 9 Dec 2026) holds one view per canvas view the app reads (41 names; 15 unread snapshot views are skipped). Rules for every view:

- `security_invoker = true`; SELECT for authenticated and service_role only. Core RLS decides which tenants' rows a user sees.
- First column `client_key`, then the current view's columns, in order, under the brand-neutral (Ledlenser) names; outcome values neutral too (`brand_win`). The app already reads neutral names through `lib/client/column-aliases.ts`.
- Parity: for each client, the core_read rows equal the current view's rows (Fender compared after renaming to neutral names). Differences are listed per view, not hidden.
- AI wins keep per-client rules (Brian Watson, 9 Dec 2026): Fender counts answers whose winner names a brand in the client's brand family, including the run-1 archive; Ledlenser counts by recorded outcome. The rule is a tenant setting, not view code.
- Build order: retail prices, MAP and Buy Box; catalog, spec and findability; sales and stock; AI answers; mixed rollups (canvas_metrics, canvas_freshness, divisions, set-asides, site types).
- The app does not switch to core_read in this phase.

### Progress (9 Dec 2026)

Applied to prod (additive): sales `20261209153236`, spec `20261209153339`, retail `20261209153645`, AI `20261209153801` and `20261209153805`. Rollup `20261209155018` (canvas_metrics, canvas_freshness, canvas_divisions, canvas_issue_set_asides, canvas_site_types). 40 of the 41 views; canvas_set_aside_reasons stays in public (a global lookup with no client data). Before parity, migration `20261209153510` filled the gap between the 8 Dec catch-up and the Phase 4 switch (Fender: 758 spec, 120 findability, 796 retailer checks, 12 Keepa days). After it, Fender retail prices and price history equal the legacy views row for row; AI views match except probe facts (no core table) and a run still in progress.

**Applied 9 Dec 15:41 UTC after Brian Watson approved (data change to core.tenant.client_config):** `20261209154150_core_tenant_ai_win_rule.sql` (ai_win_rule, ai_history_extra_runs, ai_probe_models_in_scope) and the spec settings (Ledlenser `listing_scope = 'client_brand'`; Fender `catalog_category_attribute = 'product_subtype'`, `catalog_group_source = 'division'`).

**Gaps found and closed 9 Dec 2026 (data core fixes, all additive, approved by Brian Watson):**
- Item `condition`, retailer lists (`core.retailer`), price-match searches and results (`core.price_match_check`, `core.price_match_result`, `core.record_price_matches`); R-15 wrenches write core (Fender 558a63f3 v11, Ledlenser 1a08597d v4). Migration 20261209155021. A migration that edits a legacy retailer list must end with `select core.record_retailers('<client>');`.
- MAP: `record_offers` opens and closes `product_price_rule` rows from the hourly omnichannel sync. Featured Offer check fields and `attempted_at` (`core.listing_offer_check`), catalog-harvest fields and current price (`core.listing_catalog_state`), seller names readable by signed-in users (public seller data, no client column). Seller harvesters Fender 892063d0 v9, Ledlenser cd9cb626 v4. Migration 20261209155410.
- Keepa stats (`core.listing_stat_observation`, `core.record_keepa_stats`); Keepa price that stops reporting now ends the price. Catalog harvesters Fender c4174648 v20, Ledlenser c9086050 v5. Migration 20261209155444.
- Speed: sales and offer-state views read materialized views refreshed hourly at :52 (pg_cron `core_refresh_stock_loss_v2`) through tenant-checking reader functions; 32 ms. Migrations 20261209155730, 20261209160223, 20261209160325.
- Brand page not found now writes a brand-site row (11,765 backfilled; run `migration.bf_spec_brand_site_gap` after any `bf_cu_spec` catch-up). Findability skips (`core.findability_skip`, no collector writes skips yet). Migration 20261209155329.
- AI probe facts (`core.ai_probe_fact`, synced hourly at :05 by pg_cron `core_ai_probe_facts_sync`). Fender run-1 archive (1,967 answers) under reading_run source `ai_audit_archive`, read by `core_read._ai_archive_call`; `canvas_metrics` adds it only when `ai_win_rule.include_archive` is true. Migration 20261209155828.
- Review counts come from Keepa (Brian Watson, 9 Dec); the old Buy Box review count was always 0.

**Still open:**
- KPI summary, division metrics and job state read legacy tables (no core home yet).
- `wmt_checked_at` / `mf_checked_at`: legacy stamps every attempt, core the latest priced or no-match check (Fender 94 / 110, Ledlenser 45 listings differ).
- 7 Fender ASINs differ in spec population; `canvas_spec_missing_fields` Fender Amazon counts are off by 1–4 on 12 fields.
- `core_read._amazon_stock_day` is still slow (the app doesn't read it); `canvas_ai_history_probes` for Fender needs a better plan (jsonb misestimate).
- ~~Unused first sales materialized views~~ dropped 9 Dec 2026 (20261209162252, Brian Watson approved).

## Phase 6: app reads core_read (switch built 9 Dec 2026, off)

The app can read its canvas views from `core_read` instead of each client's own schema. Nothing changes on the live site until a client is flipped.

- **Setting.** `data_source` in `data/clients/<key>.json`: `"legacy"` (the client's `data_schema`, the default when left out) or `"core"`. Both clients ship on `"legacy"`.
- **What moves.** Only reads (GET, HEAD) of the 40 core_read views (`CORE_READ_RELATIONS` in `lib/client/core-read.ts`) go to `core_read`, with the neutral column names renamed back to the dashboard's for every client (Fender too). Functions (`rpc/...`), other tables (`ai_prompts`, `command.*`), writes, and `canvas_set_aside_reasons` stay where they were. The shared public reads of `canvas_issue_set_asides` and `canvas_site_types` (keyed by set-aside key) also stay on `public` in this phase.
- **Brand isolation.** Staff see every client's rows in core_read, so every rerouted read gets `client_key=eq.<client_key>`, replacing any `client_key` filter the caller sent. A unit test (`scripts/core-read.test.ts`) checks it.
- **Server reads.** CSV exports, the category-mismatch counts route, and the staff Sites to review and Actuation records pages follow the same rule (`runWithDataSource` in `lib/client/server-client.ts`).
- **Staff compare.** Add `?data=core` to any dashboard URL (for example `/dashboard?client=ledlenser&data=core`); `?data=legacy` goes back. The choice is kept in a cookie (`ifai_data_source`, 30 days) and works only for IntoFocus staff; everyone else always reads the client's setting. Staff see "Data: current" or "Data: core (preview)" next to the client switcher, with a link to the other.
- **Flip a client.** Change `data_source` to `"core"` in `data/clients/<key>.json` in a pull request; it takes effect when it deploys. Undo with the same one-line change.
- **Needed first.** PostgREST must expose `core_read` (Supabase API settings, exposed schemas; on 9 Dec 2026 they were public, graphql_public, command, ledlenser). Until then every core read fails with "Invalid schema: core_read".
- **Known differences on core.** Review counts come from Keepa (the old Buy Box count was always 0). Ledlenser AI totals are lower while its AI run is in progress.

## What the snapshot shows (things the core read layer must settle)

Added 8 Dec 2026 from the 33 new or changed views:

- Client keys written into view SQL: `command.ai_run_is_complete('fender', …)` in `canvas_private.ai_current_run` (and `'ledlenser'` in its twin); `client_key = 'fender'` / `'ledlenser'` in both `canvas_ai_error_calls`.
- `ledlenser.canvas_findability_unchecked_context` filters titles with `'%led%lenser%'`; the Fender view has no title filter.
- `canvas_listing_catalog_category` matches listings to products differently per brand: Fender through `command.fmic_dealer_catalog` (model number, then UPC), Ledlenser by a join to `brand_catalog`. `core.listing_product` replaces both.
- `ledlenser.canvas_spec_findability_reasons` returns `findability_state` as text; the Fender view returns the enum.
- The newer generic tables (`command.retailers`, `command.price_match_checks`, `command.retail_price_observations`) already have Ledlenser twins, and the materialized-view refresh functions are per client (`private.mv__command__*`, `private.mv__ledlenser__*`).

From 18 Nov 2026:

- **Fender and Ledlenser count AI wins differently.** `public.canvas_metrics` takes `sim_*` from `canvas_private.sims_all`, which includes the run-1 archive and matches on the winner text 'Fender/Squier'. `ledlenser.canvas_metrics` reads `ledlenser.ai_simulations` by outcome. Pick one definition before porting.
- **Hard-coded values.** `canvas_private.ai_history_runs`/`ai_history_calls` force two Fender run ids into history and pin `collector_version = 'v11'`. `public.canvas_ai_probe_coverage` defaults models in scope to 180, while Ledlenser counts its brand sheet. `public.canvas_competitor_sov` hard-codes 'Fender/Squier'.
- **Brand-named columns across 9 views.** `fender_*` vs `brand_site_*`, `fender_win` vs `brand_win`, `probe_fender_sku` vs `probe_brand_sku`, plus `mf_*` columns that exist only for Fender. The core read layer keeps the old names as aliases until the frontend rename (Path 3).
- **Extra or legacy views.** Fender has `canvas_listing_sales_loss` (v1), `canvas_listing_stock_episodes`, the set-aside and site-type views, and no `canvas_client_config` or `canvas_ai_prompts`. Ledlenser has `canvas_client_config` and `canvas_ai_prompts`. Check which ones the frontend still reads before porting them.

## Can be done now, separate from the migration

- ~~Index the 52 foreign keys that have no index (additive).~~ Done 9 Dec 2026: 66 found by then, all indexed (migration 20261209151336_fk_indexes.sql).
- Fix the RLS initplan warnings from the Supabase advisor.
- Delete `fender-brand-canvas-v3.html` (1.7 MB) from the repo root.
