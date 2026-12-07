# Toolbelt wrench drafts

Source for Toolbelt wrench versions that are written but **not yet active**. Toolbelt keeps the live
code; these files exist so a reviewer can read a change before it ships and so the draft isn't lost.
Once a version is activated in Toolbelt, delete its file here in the same PR that records it.

## Pending: A-08 question store (7 Dec 2026)

The four AI collectors read their questions from the shared store `command.client_questions`
(through the backend view `command.client_question_battery`, migration
`20261207160000_client_questions.sql`, applied 7 Dec) instead of `command.fmic_ai_prompts` /
`ledlenser.ai_prompts`. The `*.a08-edit.diff` files are minimal edits against the live code as of
7 Dec (the `.v21` / `.v5` / `.v14` / `.v3` copies in PR #365). Other PRs (#365 A-13 guard, #366 run
hygiene) change the same files, so apply these edits on top of whichever version is saved last;
each hunk is independent and matches unchanged lines.

| Workspace | Wrench | ID | Edit |
|---|---|---|---|
| Fender | fender_ai_simulation_battery_v11 | 34d68651 | `fender_ai_simulation_battery_v11.a08-edit.diff` |
| Ledlenser | ledlenser_ai_search_battery | 4858570e | `ledlenser_ai_search_battery.a08-edit.diff` |
| Fender | fender_ai_subchat_collector | 63f7c160 | `fender_ai_subchat_collector.a08-edit.diff` |
| Ledlenser | ledlenser_ai_subchat_collector | d6c36609 | `ledlenser_ai_subchat_collector.a08-edit.diff` |

What each battery edit does: (1) reads questions from the store for its client; (2) records the
store's question-set hash in the run metadata; (3) keeps the whole question list the run asked in
`metadata.questions` and reads that list for every later step, so an edit made while a run is open
is asked from the next run (this replaces the old edit lock). The run row's `prompt_set_hash` still
comes from the old function, so the existing publish functions are unchanged; the old tables are no
longer written once the dashboard change in the same PR is live, so that check always passes. The
sub-chat edits swap the two `FROM` clauses only.

Checked 7 Dec: the store returns the same rows as the old tables for both clients (same counts and
the same checksum over key, wording, category, kind, probe settings and, for Ledlenser, role), so the
switch changes nothing until someone edits a question. Roll back by re-saving the live version.

**First Ledlenser battery from the editable list:** after the Ledlenser battery edit is saved, either
wait for workflow `ledlenser_wf_ai_battery_start` (c9e9f84e, Mon/Wed/Fri 08:00 UTC) or trigger it
once by hand; worker `ledlenser_wf_ai_battery_worker` (eca21fd9, every 30 min) fills, sweeps,
finalizes and publishes. Check `metadata->>'question_set_hash'` on the new `ledlenser.audit_runs` row
equals `command.client_question_set_hash('ledlenser')`.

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

**Other collectors.** Fender `fender_findability_recheck` (ac814a8b, now v5) has the same flaw. When
`/products/<h>.js` is not OK, `handle` is null, the candidate is logged `not_a_product_page`, and the
listing can end as Not found. Fix needed: when `feedStatus` is neither 200 nor 404, log the candidate
`variants_unread(<status>)` and file the listing Blocked if nothing matched. The existing batch-abort rule
then keeps good readings. Not applied on 7 Dec because v5 was saved by another session the same day.
Build the fix from v5 as v6, with a dry run. `fender_spec_readiness_audit` (db3c834c) also treats an
unread variant feed as "no variant match" (`search_page_lacks_this_sku`,
`findability_family_page_no_variant`). It needs its own reason code (`variant_feed_unread`).

## AI battery fixes and parity (3 Dec 2026)

Since about 29 Nov both AI-Search batteries made roughly one Perplexity answer per 30-minute tick. Three causes,
all in Toolbelt's wrench runtime, found with the temporary wrench `zz_tmp_timer_probe` (4220bead, now retired):

1. **Timers.** After `clearTimeout`, every later timer waits until the cleared timer's original due time (a 1 s
   sleep after clearing a 40 s timer took 40 s). `withTimeout` cleared a 90-270 s timer after each call, so a chunk
   made one round of calls and stalled. It now polls every 500 ms and never clears a timer.
2. **300 s cap.** Toolbelt now ends a wrench execution at 300 s whatever timeout is passed. Chunks stop starting
   calls by 250 s.
3. **AI-Search queueing.** Inside one execution a new AI-Search call does not return until every call started
   before it has returned (a 1.5 s Perplexity call waited 51 s for a Gemini call). A chunk now runs ChatGPT and
   Gemini first, then Perplexity alone; in the Perplexity phase a call may start until 20 s before the deadline.

| Workspace | Wrench | ID | Versions (3 Dec) | Active |
|---|---|---|---|---|
| Fender | fender_ai_simulation_battery_v11 | 34d68651 | v19 → v20 (timer fix) → v21 (250 s cap, engine phases) | v21 |
| Ledlenser | ledlenser_ai_search_battery | 4858570e | v3 → v4 (timer fix, 250 s cap, Fender v16/v18 ports) → v5 (Fender v21 phases, Fender v17 budget guard) | v5 |

Files: `fender_ai_simulation_battery_v11.v21.js` and `ledlenser_ai_search_battery.v5.js` are the live code.
`.v19` / `.v20` and `.v3` / `.v4` are the earlier versions. Roll back by re-saving one with `wrench_update`
(scriptContent = the file, setActive true): v20 / v4 undoes only the last step, v19 / v3 undoes all of 3 Dec.

Behaviour that still differs between the two batteries, left as is:

- Scoring: Ledlenser counts each brand mention once when terms overlap (its v2 fix); Fender still adds every term
  match (for example "Mustang Micro" counts for both "mustang micro" and "mustang"). Changing Fender changes its
  win rates, so it waits for a decision.
- Driver: Ledlenser runs `tick` from a no-LLM workflow, one chunk per 30 min; Fender has no `tick` action and is
  driven by an LLM prompt task (2c847070) that runs up to 3 chunks per pass.
- Run window: Fender's worker takes the newest unpublished run started in the last 72 h; Ledlenser's `tick` uses
  40 h. Fender's `start` has no "already running" guard (Ledlenser skips if a run started in the last 20 h).
- Chunk defaults: Fender size 90 / concurrency 6, Ledlenser 60 / 4 (both callers pass their own values). Fender
  also takes perplexityMaxTries, perplexityConcurrency and per-engine timeout inputs; defaults match Ledlenser's
  fixed values.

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
