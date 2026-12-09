# Toolbelt wrench drafts

Source for Toolbelt wrench versions that are written but **not yet active**. Toolbelt keeps the live
code; these files exist so a reviewer can read a change before it ships and so the draft isn't lost.
Once a version is activated in Toolbelt, delete its file here in the same PR that records it.

## Live: X-40 Ledlenser API-engine fact checks (activated 8 Dec 2026)

Decisions 221-222 (data parity). The Ledlenser sub-chat collector asked only fixed questions, and Ledlenser has
no fixed fact-check questions (its fact checks are the battery's rotating catalog checks), so its five API lanes
never stored a fact check. Fender's lanes ask Fender's 2 fixed fact checks.

`ledlenser_ai_subchat_collector.v5.js` is the live code (Ledlenser workspace, d6c36609, Toolbelt version 5):

- `start` copies the plan rows with `repeat_no <= repeats` (9 at the default 3) of `l30`–`l32` from the newest
  published battery run into this run's own `ledlenser.ai_probe_plan`, and adds those questions to the run.
- Each is asked once per lane and graded with the battery's `grade()` (copied unchanged from
  `ledlenser_ai_search_battery` v7: none / suspected / not_evaluated, never confirmed), with the `probe_*`
  columns stored.
- `expected_calls` counts the planned checks; `tick` reads it.
- New `start` option `probesOnly`, and new action `probe_dryrun` (asks a sample, writes nothing).

| Workspace | Wrench | ID | Rollback file (was live) | Now live |
|---|---|---|---|---|
| Ledlenser | ledlenser_ai_subchat_collector | d6c36609 | `ledlenser_ai_subchat_collector.v4.js` | v5 (`.v5.js`) |

Re-save the rollback file with `wrench_update` (scriptContent = the file, setActive true). The live code was
re-read just before the save (still v4, 4 versions).

- **Dry run:** temporary wrench `zz_tmp_x40_subchat_v5_dryrun` (Ledlenser, db6780ed; the v5 code with only
  `probe_dryrun` enabled, not scheduled, safe to delete). 15 asks, 12 answered (3 hit the 10-chat limit), 32
  credits.
- **Real pass:** run 523bcb05 (`probesOnly`, manual): 45 of 45 answered, 89 credits.
- **Cost:** about 89 credits per scheduled run, three runs a week.

## Live: A-12 answer brand reader (7 Dec 2026)

`ai_answer_brand_reader.v4.js` is the code of wrench `ai_answer_brand_reader` v4 (Fender workspace,
34187ac4, Toolbelt version 5), active since 7 Dec 2026: rule 9 per decision 218 (never after rule 7; a
sole brand named is the pick unless the answer is negative about it; a brand pick needs a pick rule).
`ai_answer_brand_reader.v3.js` (Toolbelt version 4) is the rollback: save it as a new version in
Toolbelt; it writes the same columns. v3 brought counted question types only, Haiku first with unsure
readings sent to Sonnet, a rules version on every row and reuse of readings for identical inputs (needs
migration 20261207210625, applied). `ai_answer_brand_reader.v1.js` and `.v2.js` are
kept for history. Kept here because the A-12 plan asks for its source in the repo; spec in
`docs/answer-brand-reader.md`. Its workflow (55d069b6) is manual only until the cost is approved, so
the wrench reads nothing on its own yet.

## Live: A-12 expert check sheet (7 Dec 2026)

`a12_review_sheet.v1.js` is the code of wrench `a12_review_sheet` (Fender workspace, 36e41b87, Toolbelt
version 3), active since 7 Dec 2026. It reads only: builds the weekly check sheet from
`public.ai_answer_review_set` (migration 20261207214400) and saves it to workspace storage with a 7-day
link. Workflow `a12_weekly_check_sheet` (3926bb20) runs it Mondays 12:00 UTC with the inputs in
`a12_review_sheet.inputs.json`. Spec and the Monday steps: `docs/answer-brand-reader.md`, "Expert check".
Until the reader's workflow runs, the sheet is empty ("None this week").

## Rollback copies: D-05 required field capture (activated 8 Dec 2026)

Brian Magazu, 8 Dec 2026 (decision 221): launch on the 17 Nov lists. Both spec checks now read every field on
the listing's product type list in `public.amazon_required_fields` (no list is kept in the wrench) and store
`amazon_spec_values.d05` = `{product_type, list_source, expected, found, missing[], fields{}}`. A product type
with no list stores `expected: 0` and the dashboard reads Not available*. Built on the live v16 / v11 code, so
the D-09 changes stay. The older drafts (Fender v14, `zz_draft_*_d05` 87323e95 and 9b512628) were not used.

| Workspace | Wrench | ID | Rollback file (was live) | Live now |
|---|---|---|---|---|
| Fender | fender_spec_readiness_audit | db3c834c | `fender_spec_readiness_audit.v16.js` | v17 |
| Ledlenser | ledlenser_spec_readiness_audit | 74cb4763 | `ledlenser_spec_readiness_audit.v11.js` | v12 |

Dry runs (temporary wrenches 9390f813 and 5b22a1c3, no writes): Fender 118 of 136 field slots filled on 8
guitars (86.8%), Ledlenser 121 of 176 on 8 flashlights (68.8%). First live Fender rows landed 8 Dec 17:04 UTC.
Re-save a rollback file with `wrench_update` (scriptContent = the file, setActive true); the dashboard then
reads Not available* for listings without a capture.

## Rollback copies: D-09 unread variants on Fender, Ledlenser product page session (activated 7 Dec 2026)

Watson approved, 7 Dec 2026. The Fender checkers had the flaw the Ledlenser recheck had before v10 (PR #360):
a page whose Shopify variant feed (`/products/<handle>.js`) could not be read was treated as a real result.

- **Fender Findability (v6, kept in v7 and v8).** A candidate whose feed status is neither 200 nor 404 (or a
  200 that did not parse, or no response) is logged `<handle>:variants_unread(<status>)`, not
  `not_a_product_page`. A listing with no match and any unread candidate is filed `blocked`, with `last_error`
  such as "Product variants unread for 1 of 2 candidate pages (HTTP 429)", never Not found. After an HTTP 429
  the run stops reading fender.com for the rest of the batch (those listings are not written and stay first
  in the queue). The abort rule (write nothing when most listings are blocked or time out) now counts the
  listings checked. A 404 feed is still `not_a_product_page`, so the dashboard's trail wording is unchanged.
  Another session saved v7 and v8 (refresh windows by state) on top of v6 the same evening.
- **Fender Spec Readiness (v16).** An unread feed is logged `variants_unread(<status>)`, not
  `no_variant_match` / `findability_family_page_no_variant`, and a not-found row with any unread page stores
  `not_found: variants_unread (...)` instead of a SKU-mismatch code. The dashboard has no label for that
  code, so the row falls back to its Findability result, as for any unknown code. After an HTTP 429 the
  listing's search stops. No extra requests; `collector_version` stays `spec_readiness_v12`.
- **Ledlenser Spec Readiness (v11).** The matched product page opens in a fresh browser session. All 53
  accepted pages that stored `jsonld_not_read` had the bot-check title "Just a moment...": the page was the
  second or later load in the search's session (the v8 finding for searches). Same number of page loads.

| Workspace | Wrench | ID | Rollback file (was live) | Saved | Live now |
|---|---|---|---|---|---|
| Fender | fender_findability_recheck | ac814a8b | `fender_findability_recheck.v5.js` | v6 | v8 |
| Fender | fender_spec_readiness_audit | db3c834c | `fender_spec_readiness_audit.v15.js` | v16 | v16 |
| Ledlenser | ledlenser_spec_readiness_audit | 74cb4763 | `ledlenser_spec_readiness_audit.v10.js` | v11 | v11 |

Re-save a rollback file with `wrench_update` (scriptContent = the file, setActive true). Rolling Findability
back to v5 would also drop v7/v8; roll back to v7 or v6 code instead if only one change must go. The v5 file
keeps the copy-servers-optional connect guard. Dry runs used temporary wrenches `zz_tmp_d09_fender_dryrun`
(Fender, 9390f813) and `zz_tmp_d09_ledlenser_spec_v11_dryrun` (Ledlenser, 5b22a1c3) and workflow
`zz_tmp_d09_spec_dryrun` (88ebbbc4); none writes or is scheduled.

## Rollback copies: A-13 engine error guard + A-08 question store (activated 7 Dec 2026)

Brian Watson approved 7 Dec 2026. One new version per AI collector, built on the live code and adding
only two changes:

- **A-13 (PR #365):** a reply whose text matches `command.ai_engine_error_patterns` ("Maximum concurrent
  chats", "no credits remaining", Gemini's error line, an empty reply) is saved as an error call and asked
  again by the collector's own retry, never as an answer. Patterns load once per run.
- **A-08 (PR #368):** questions come from the shared store `command.client_question_battery` for the
  client instead of `command.fmic_ai_prompts` / `ledlenser.ai_prompts`. Each battery run keeps the
  questions it asked in `metadata.questions` and the store hash in `metadata.question_set_hash`, and reads
  that list for every later step. The run row's `prompt_set_hash` still comes from the old function, so the
  publish functions are unchanged.

Not included: PR #366's run pick/close changes (they need #366's migrations, not applied), and the
suggested sub-chat concurrency cut (15 to 8), which stays a separate decision.

| Workspace | Wrench | ID | Rollback file (was live) | Now live (file) |
|---|---|---|---|---|
| Fender | fender_ai_simulation_battery_v11 | 34d68651 | `fender_ai_simulation_battery_v11.v21.js` | v22 (`.v22.js`) |
| Fender | fender_ai_subchat_collector | 63f7c160 | `fender_ai_subchat_collector.v14.js` | v15 (`.v15.js`) |
| Ledlenser | ledlenser_ai_search_battery | 4858570e | `ledlenser_ai_search_battery.v5.js` | v6 (`.v6.js`) |
| Ledlenser | ledlenser_ai_subchat_collector | d6c36609 | `ledlenser_ai_subchat_collector.v3.js` | v4 (`.v4.js`) |

Each rollback file was checked against the live code by length and two hashes before the save, and each
saved version was checked the same way against its file here after the save. The Fender battery's
`WRENCH_VERSION` constant still reads 21 (unchanged from live).

Checked after the save (read-only): `status` on a finished sub-chat run for each client and on Fender
run 0cb59a7d, and Ledlenser `plan_preview`. First Ledlenser battery from the store: run 5a60087a
(started 7 Dec 17:38 UTC by hand), `metadata->>'question_set_hash'` equals
`command.client_question_set_hash('ledlenser')`, 32 questions frozen; the first tick answered 30 of 31
cells with no error text stored as an answer.

Re-save a rollback file with `wrench_update` (scriptContent = the file, setActive true).

## Rollback copies: R-10 parity rules and Ledlenser title search (activated 7 Dec 2026)

Watson's decisions of 7 Dec 2026. The old price columns now follow the same rules as the retailer rows,
so R-10 parity can match:

- **Failed checks don't count as checked.** An empty or off-topic search (and, for Ledlenser, a listing
  with nothing to search for) no longer stamps `wmt_checked_at` / `mf_checked_at`. The observation row
  still records the failed check and its reason. All three checkers.
- **Musician's Friend drops a stored price on the 2nd miss in a row**, also when the stored page could not
  be re-read (before, it kept the price to the 3rd miss). Because failed checks no longer stamp
  `mf_checked_at`, the MF queue also reads the last attempt from `command.retail_price_observations`
  (page-read failures excluded, so those retry soon).
- **Musician's Friend option A.** A listing with no catalog price uses its MAP, else its buy-box price,
  for the $100 floor and the price band. 64 listings with no catalog price entered the queue, including
  the 7 whose prices dated from early October.
- **Ledlenser title search.** A listing with no model code is searched on Walmart by its Amazon title
  (`Ledlenser` + the first 7 title words after the brand words). The brand guard stays (Ledlenser title or
  River City Tools seller, not Coast-era); a result must also carry every title word with a digit (part
  numbers, H7R.2), share 60% of the other words, and agree on accessory, bundle, color and price band.

| Workspace | Wrench | ID | Rollback file (was live) | Now live | Collector |
|---|---|---|---|---|---|
| Fender | fender_retail_buybox_map_audit | 1ecc6b76 | `fender_retail_buybox_map_audit.v18.js` | v19 | `fender_retail_buybox_map_audit_v19` |
| Fender | fender_map_checker_musiciansfriend | a4c64ed0 | `fender_map_checker_musiciansfriend.v23.js` | v24 | `fender_map_checker_musiciansfriend_v24` |
| Ledlenser | ledlenser_walmart_price_audit | c9e882ff | `ledlenser_walmart_price_audit.v10.js` | v11 | `ledlenser_walmart_v5` |

Re-save a rollback file with `wrench_update` (scriptContent = the file, setActive true). The MF v23 file
keeps the copy-servers-optional connect guard; v24 keeps it too.

## Rollback copies: R-21 saved page (activated 7 Dec 2026)

Every price check stores the page it read. A `no_match` row stores the retailer search page whose results
were judged; a `check_failed` row stores the search page it tried and its reason in `title`, as
`check failed: <reason>` (the observation tables have no reason column, and `title` is otherwise empty on
these rows). The only rows left without a page are checks with nothing to search for (no title, no model
code), and those carry the reason. Column writes, the miss streak and the R-10 step 2 observation insert
are unchanged. The dashboard links a price only to a listing page (PR #358), so a search page never counts
a listing as carried.

Activated on 7 Dec 2026 after PR #358 merged and deployed. The files below are the versions that were live
just before, kept for rollback: re-save one with `wrench_update` (scriptContent = the file, setActive true).

| Workspace | Wrench | ID | Rollback file (was live) | Now live | Collector |
|---|---|---|---|---|---|
| Fender | fender_retail_buybox_map_audit | 1ecc6b76 | `fender_retail_buybox_map_audit.v17.js` | v18 | `fender_retail_buybox_map_audit_v18` |
| Fender | fender_map_checker_musiciansfriend | a4c64ed0 | `fender_map_checker_musiciansfriend.v21.js` | v23 | `fender_map_checker_musiciansfriend_v21` |
| Ledlenser | ledlenser_walmart_price_audit | c9e882ff | `ledlenser_walmart_price_audit.v9.js` | v10 | `ledlenser_walmart_v4` |

Musician's Friend: another session saved v21 (connect-retry guard with copy servers optional) minutes
before the R-21 code went in. v22 was the R-21 draft on the old guard and dropped that change; v23 is the
v21 guard plus the R-21 body, so it keeps both. Its code still reports `VERSION = 21` and collector `_v21`.
The v17 and v9 files are rebuilt from the `.v16` / `.v8` files inside `connect-retry-guard.js` and were
checked against the live code (wrench_get) before activation. The MF v21 file is the code the other session saved.

The R-21 drafts (Fender Walmart v18, MF v21, Ledlenser v10, PR #358) are live and removed from here. The
previous drafts (Fender Walmart v15, Fender MF v18, Ledlenser Walmart v7, PR #244) were activated on
23 Nov 2026.

## Rollback copy: Ledlenser spec readiness site pacing (3 Dec 2026, D-09)

`ledlenser_spec_readiness_audit.v6.js` is the version that was active before v7 to v9 (Ledlenser workspace,
74cb4763). From 2 Dec ledlenserusa.com showed a bot check on the second search page loaded in one browser
session, and returned HTTP 429 to the in-page `/products/<handle>.js` variant lookups.

- v7: every ledlenserusa.com page load goes through one limiter (2 at a time, 2 s apart); variant lookups
  are 300 ms apart; on a bot-check page all workers pause 20 s (then 45 s), and the search is retried in a
  new session while time remains.
- v8: each search after the first runs in a new browser session. This alone stopped the bot-check pages.
- v9: the trail adds `search(q):variants_unread N/M (codes)` when result products could not be read.

Matching, outcomes and writes are unchanged. Roll back by re-saving the v6 file with `wrench_update`
(setActive true).

## Rollback copy: Ledlenser variants unread → Blocked (7 Dec 2026, D-09)

`ledlenser_spec_readiness_audit.v9.js` is the version that was active before v10 (same wrench). The saved
v10 code was checked against the repo draft by length and hash.

**Why the checks were blocked.** ledlenserusa.com (Shopify behind Cloudflare) rate-limits the Toolbelt
browser. v9 asked for up to 8 `/products/<handle>.js` lookups per search, up to 3 searches per listing,
about 20 listings per run, every 3 hours. After a burst, the site answers in-page requests with HTTP 429
with no `Retry-After` header. The product page itself also gets 429 at those times, so the problem is not
specific to the `.js` endpoint. One request from a fresh session, or 10 in a row at a quiet time, gets 200.
That fits a volume limit, not a ban. A second page load in the same session still sometimes shows the bot
check ("Just a moment").

**v10.**
- Rule for every client's collector: a listing whose search results could not all be read is filed
  **Blocked**, never Not found. It has `browser_outcome` `variants_unread`, and `last_error` gives the
  count, the HTTP code and any Retry-After. The listing appears in Unchecked with that reason.
- The search page already carries each result's handle, type and variants (id, SKU, name) in
  `ShopifyAnalytics.meta.products`, so SKU matching needs no extra request.
- `.js` is fetched only when a barcode is still needed. If it fails, v10 reads the product page's JSON-LD
  (`hasVariant` sku/gtin) instead.

Roll back by re-saving the v9 file.

**Other collectors.** The Fender checkers had the same flaw; fixed the same day (see "D-09 unread variants
on Fender" above).

## Rollback copies: connect retry (24 Nov 2026)

Twice on 23 Nov a scheduled run failed in 0.3 s with `MCP server "…" (Supabase (IntoFocus AI)) could not
be connected` (Findability workflow `1bb03a5c`, execution `1b96cbd4`; earlier the MF checker). Toolbelt
connects a wrench's MCP servers once, when the run starts; `callTool` only looks the connection up, so
retrying `callTool` in the same run cannot help. A new execution does connect again.

Each wrench below now starts with the block in `connect-retry-guard.js`: before any work it calls
`listTools` on each required server; if one "could not be connected", it waits 10 s (then 20 s) and runs
itself again through `workspace` `wrench_execute` with the same inputs. Nothing has been read or written
at that point, so no write can run twice. Other errors are not retried. The original code follows
unchanged, with `run()` renamed `__runMain()`.

The `<name>.v<N>.js` files here are the versions that were active before the change. Roll back by
re-saving a file with `wrench_update` (scriptContent = the file, setActive true).

| Workspace | Wrench | ID | Old → new |
|---|---|---|---|
| Fender | fender_findability_recheck | ac814a8b | v3 → v4 |
| Fender | fender_catalog_harvester | c4174648 | v16 → v17 |
| Fender | fender_daily_cost_report | 5b104f82 | v5 → v6 |
| Fender | fender_slack_watchdog | ba72bbdd | v12 → v13 |
| Ledlenser | ledlenser_walmart_price_audit | c9e882ff | v8 → v9 |
| Ledlenser | ledlenser_spec_readiness_audit | 74cb4763 | v4 → v6 (v5 is the inactive D-05 draft) |
| Ledlenser | ledlenser_ai_subchat_collector | d6c36609 | v2 → v3 |
| Ledlenser | ledlenser_ai_search_battery | 4858570e | v2 → v3 |
| Ledlenser | ledlenser_smartscout_snapshot | cf36be66 | v1 → v2 |
| Ledlenser | ledlenser_keepa_content_enrich | e95ed157 | v1 → v2 |
| Ledlenser | ledlenser_keepa_history_harvester | 1ce2e69b | v1 → v2 |
| Ledlenser | ledlenser_omnichannel_audit_sync | 0b870a0d | v2 → v3 |
| Ledlenser | ledlenser_catalog_harvester | c9086050 | v2 → v3 |

Second pass, same day: wrenches run by Toolbelt scheduled tasks (all in the Fender workspace; the
Ledlenser workspace has no scheduled tasks). For prompt tasks the assistant calls `wrench_execute`
with the task's timeout; `stepMs` is that timeout (per action for the battery).

| Workspace | Wrench | ID | Old → new | Task / timeout |
|---|---|---|---|---|
| Fender | fender_map_checker_musiciansfriend | a4c64ed0 | v19 → v20 | f75da59f prompt, 240 s |
| Fender | fender_retail_buybox_map_audit | 1ecc6b76 | v16 → v17 | 37afeb74 wrench, 420 s |
| Fender | fender_spec_readiness_audit | db3c834c | v13 → v15 (v14 is the inactive D-05 draft) | 72287fdd wrench, 420 s |
| Fender | fender_dashboard_metrics_sync | 964a76a0 | v6 → v7 | 7d61cb86 wrench, 120 s |
| Fender | fender_omnichannel_audit_sync | 5be13583 | v15 → v16 | fe89922a wrench, 600 s |
| Fender | fender_keepa_history_harvester | 3eb4e871 | v2 → v3 | f8306707 wrench, 330 s |
| Fender | fender_ai_subchat_collector | 63f7c160 | v13 → v14 | 2451bb7a wrench, 600 s |
| Fender | fender_ai_simulation_battery_v11 | 34d68651 | v18 → v19 | battery start/worker prompts, 120 s (chunk 540 s) |
| Fender | fender_keepa_content_enrich | 5310a0c4 | v2 → v3 | 5b3e8ab7 prompt, 330 s |
| Fender | fender_smartscout_snapshot | 46730735 | v3 → v4 | 5c1eabf2 prompt, 280 s |
| Fender | fmic_sandbox_drift_check | 75859a8f | v9 → v10 | 3 drift-check prompts, 180 s |
| Fender | fmic_ai_prompts_sync | 98d15382 | v1 → v2 | bae7ec4b prompt, 120 s |
| Fender | fmic_dual_write_replay | d24cb6e6 | v3 → v4 | bae7ec4b prompt, 180 s |
| Fender | fender_ai_battery_stall_alert | a7e26aad | v1 → v2 | 3c289d5a prompt, 120 s |

Not changed: R-15 search (558a63f3, 1a08597d) and Buy Box harvesters (892063d0, cd9cb626), updated
earlier on 23 Nov; and site_type_classifier_21a (a2bdfbe5), whose task (5566cef8, approved by Brian M)
says never to retry it. To add the guard to another wrench, prepend the block, fill `__CR` (`self` =
wrench id, `servers` = its requiredMcpServers, `stepMs` = the calling step's timeout), and rename its
`run(` to `__runMain(`.

## Rollback copies and shared source (23 Nov 2026, R-15 decision (a))

- `buybox_seller_harvester.js`: the live code of `fender_buybox_seller_harvester` v7 (Fender workspace) and
  `ledlenser_buybox_seller_harvester` v2 (Ledlenser workspace). The two saves differ only in `DEFAULT_CLIENT`.
  Change this file and re-save both.
- `fender_buybox_seller_harvester.v6.js`, `ledlenser_buybox_seller_harvester.v1.js`: the versions before, kept
  for rollback (re-save with `wrench_update`). Delete them once v7 / v2 have run cleanly for a week.
- `r15_price_match_search.v8.js`: R-15 search before the marketplace condition check (Fender workspace 558a63f3 v8 = Ledlenser 1a08597d v2). Active now: Fender v10, Ledlenser v3. To roll back, re-save this file (without its 3-line header) as a new version in each workspace.

Rollback copies: `a12_review_sheet.v3.js` is the check sheet's v3 (sample and flipCap default 20), kept when v5
raised both to 30 on 9 Dec 2026. `a12_review_sheet.v1.js` is the live source.
