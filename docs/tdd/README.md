**Documentation version: 34.15**

> **Source of truth.** This TDD moved from Google Docs into the repo on 10 Nov 2026 at version 24.4. History: [changelog.md](changelog.md). FDD: [../fdd/README.md](../fdd/README.md).

**INTOFOCUS AI**

**Technical Design Document**

Implementation guide for the Functional Design Document.

| **Field** | **Value** |
|---|---|
| Version | 34.15 (the documentation version in lib/fender-canvas/build-canvas-spec.tsx and docs/pm-handoff.md; moved into the repo at 24.4) |
| Date | December 1, 2026 (PM34 close-out); stale lines caught up 3 Dec 2026 |
| Companion | Functional Design Document 34.15. Feature IDs match. Row statuses: ../fdd/register.md. |
| Code verified | History, as of 9 Nov 2026 (later approvals are in changelog.md): Worker 23.1 was approved by Brian Magazu on 9 Nov 2026 and merged to main by PM23 (pull request 148, main c8561cb; DOCUMENTATION_VERSION 23.1 on pull request 150). Workers 21.1 through 21.8 were approved by Brian Magazu on 4 Nov 2026 and merged to main by PM21 (last merge e0f91e3; DOCUMENTATION_VERSION 21.8 on pull request 136). Workers 20.2 and 20.4 through 20.9 were approved on 3 Nov 2026 and merged to main by PM20 (main fff5dd2; DOCUMENTATION_VERSION 20.9 on pull request 116, commit 9cb465f). Worker 20.3 (pull request 110) is open. Worker 20.1 was approved on 3 Nov 2026 on pull request 105, commits 4ae1cce and a51c107. DOCUMENTATION_VERSION is 20.1. Workers 19.1 through 19.5 were approved on 3 Nov 2026 and published on main at aa6f29c. Workers 18.1 through 18.4 were approved on 29 Oct 2026 and published on main at 167de76. Worker 18.1 is pull request 89, commit 39a79c0, main 48875fe. Worker 18.2 is pull request 91, commits b5c44d0 and 482b92d, main eb1d9a4. Worker 18.3 is pull request 90, commits 7eecc0c and 295bcc0, main 86a5d91. Worker 18.4 is pull request 92, commits 7bf55cf and b5c6ce2, main 65e2c79. Header label commit 193ca85, main 167de76. Documentation version 18.4. X-08, D-07, D-08, R-14, SC-01, SC-02, and SC-04 are CURRENT. SC-03 stays TARGET. R-18 is TARGET. Workers 17.6 through 17.9 were approved on 29 Oct 2026 and published on main at d91bffa. Worker 17.6 is pull request 84, commits 6d87cee and a189b3f. Worker 17.7 is pull request 88, commit 921c81e. Worker 17.8 is pull request 86, commit ed72d84. Worker 17.9 is pull request 85, commit b0c368e. Header label commit 29441ce. Documentation version 17.9. N-01, X-31, S-01, and X-28 are CURRENT. S-02 stays TARGET. Workers 17.2 through 17.5 were approved on 29 Oct 2026. Worker 17.2 is pull request 79, commit 021ba89, main 60afa6f. Worker 17.3 is pull request 82, commit 429ed30, main 4cb03ee. Worker 17.4 is pull request 81, commit b25aeb8, main 85e076b. Worker 17.5 is pull request 80, commit 457f790, main b2aa735. Header label commit de85d24, main 27c0109. Documentation version 17.5. A-09, D-01, X-05, and N-05 are CURRENT. Worker 17.1 is pull request 78, commits d2cb887 and 43d7b59, published on main at 2cb2a5a on 29 Oct 2026. Documentation version 17.1. Header title IntoFocus AI Consensus Control. Version label 17.1. X-26 CURRENT. Workers 16.1 through 16.4 are pull request 76, published on main at 677f077 on 28 Oct 2026. Pull requests 74, 75, and 77 merged with that pull request. Documentation version 16.4. Out of Stock (R-17) is commit 95ed0de on main, recorded as documentation version 15.3 on 28 Oct 2026. No worker label. Prior line: main commit 7af49b0, PR 72 merged 28 Oct 2026 (preview commit 48814d1). Worker 15.2. Prior line: main commit 3b333ae, PR 71 merged 28 Oct 2026 (preview commit 8e70ae5). Workers 13.1 through 14.4. Prior line: main commit dd32396, PR 67 merged 27 Oct 2026 (worker commit fe4c0c4). Production https://ifai-dashboard.netlify.app/dashboard. Workers 12.1 through 12.8. Next.js 16 App Router. Route /dashboard. Prior line: main 345a755, PR 58, workers 11.5 through 11.7. Earlier line: main 874c9cb, workers 11.1 through 11.4, PRs 50, 51, 52, and 53. Earlier line: PR 46, commit d9911c9, workers 9.1 through 10.5, approved 26 Oct 2026. |
| Data verified | Retail Overview, Findability, and Summary Briefing leads were checked on the approved preview on 27 Oct 2026. Run Details, Product Fact Checks, and Citation Ecosystem leads, and the shared table fit, were checked on the approved previews the same day. The map shows the published run and its matching API run. AI Search and Competitive Radar use the last 30 UTC days. Catalog Health detail tabs were checked on the approved preview on 28 Oct 2026. AI Readiness heroes, the missing-fields chevron, and the fender.com Yes link were checked on the approved preview the same day. The Out of Stock tab (R-17) was recorded from commit 95ed0de and the hourly stock views on 28 Oct 2026. This closeout did not open a new preview. |
| Purpose | Tell implementers what is true now, what the target architecture is, and which FDD decisions block formulas or schema. |

# 1. Scope and FDD IDs

| **If the FDD says** | **Engineering does** |
|---|---|
| CURRENT | Keep the behavior. Add a test if not pinned. |
| REFINE | Change copy, layout, links, or labels. Do not invent a metric. |
| TARGET | Build behind flags or as a vertical slice; no demo values as intelligence. |
| DECISION | Do not implement the contested part; keep a stub only if harmless. |
| LATER | Leave a note. Do not scaffold the workflow. |

**Documentation governance (FDD X-20) applies to this TDD: PM agents read current docs before delegating, update after verified work, set the first line to “Documentation version: \<approved PM/Worker version\>” for every affected update, and add a change-log row. Project Manager N's workers are N.1, N.2, N.3 in delegation order. The documentation version is that label. PM7 ended at 7.5. The approved documentation line is 16.4, covering workers 16.1 through 16.4. The prior lines are 15.3, covering the Out of Stock tab (R-17) from commit 95ed0de, 15.2, covering worker 15.2, 14.4, covering workers 13.1 through 14.4, and 12.8, covering workers 12.1 through 12.8. The earlier lines are 11.7, covering workers 11.5 through 11.7, 11.4, covering workers 11.1 through 11.4, and 10.5, covering workers 9.1 through 10.5. Do not continue 7.x after 7.5, and do not continue another Project Manager's sequence. Named Google versions are optional; Google history is for recovery.**

# 2. Current architecture and verified constraints

> • Next.js App Router canvas at /dashboard; browser reads public.canvas\_\* via anon/publishable key; service role never in browser.
>
> • Login required (X-15 CURRENT, 23 Nov 2026, PR 265 main a17b271). The guest path and Skip Login are removed. Roles come only from command.organization_memberships: Staff (active intofocus_admin on the platform org), Org Lead (org_admin), Org User (org_viewer). Canvas reads send the signed-in user's access token so RLS applies; the CSV export route requires a login and serves only a client that login may open.
>
> • Retailer prices now exist as rows (R-10 step 1, migration 20261123170000; step 2, the collectors in docs/toolbelt-wrenches also write retail_price_observations on every check). The screens have not moved yet: they still read the hard-coded wmt\_\* / mf\_\* columns until step 3 (PR 291, open) merges; step 4 removes the columns (not before 7 Dec 2026). R-10 stays TARGET.
>
> • AI run immutable once published. The battery asks 3 repeats per question per engine (306 calls, 549 with the catalog rotation, on since 13:27 UTC 4 Nov 2026). Wave 2 (migration 20261111205426, applied 11 Nov 2026) makes 64 active prompts, 61 fixed: 819 calls with the rotation from the 12 Nov run. Ledlenser's API job (ledlenser_subchat_v1) is read through ledlenser.canvas_ai_api_* (20261111222737). Brian Watson's API job asks the active fixed prompts (fender_ai_subchat_collector v13), so it goes from 465 calls (31 questions) to 915 (61 questions) at 3 repeats on 5 engines. ChatGPT model often blank.
>
> • Estimate fallbacks for Phase 1 / enterprise dollars still in templates — must stay labeled estimates.
>
> • No fee fields in client views (X-17).
>
> • Why not Fender is one sentence from the stored answer and cited pages: who was named most, whether Fender/Squier was mentioned, and how many cited pages are Fender pages (C-04 CURRENT, workers 9.1 and 10.2).
>
> • The six main bubbles and every satellite have no explanatory hover text (X-23 CURRENT, H-02 CURRENT). Panels keep custom definition tooltips. Workers 16.1 through 16.4, pull request 76, main 677f077.
>
> • Hover or focus on a main bubble opens three signal slots and slides the map clear of them. Slots stay until a click outside. X-22 is CURRENT (PM33 close-out, 30 Nov 2026): the slots show the largest gap, the largest opportunity, and the highest-priority action from the central ranking.
>
> • Every main bubble and every satellite shows one hero figure and a short label, sized to fit inside its circle. The Summary bubble shows the logo and the title only. AI Readiness satellites open Findability, Machine Readability, and Amazon A+ Matrix. Competitive Radar satellites open Competitor Wins and Engine Comparison. A satellite repeats its main bubble's figure only when that tab has no next-best figure. The client dashboard does not present the catalog SKU count or the division count. Workers 16.1 through 16.4, pull request 76. The Run Summary trend chart is at the top and can be collapsed. Spoke panels keep the one-line description and do not render the badge, the duplicate title, or the AI Search header stat boxes (workers 9.5, 10.1, and 10.5).
>
> • Run Details leads with Unbranded Discovery and Branded Consideration. Product Fact Checks leads with Accuracy beside its explainer. Citation Ecosystem leads with the Fender-owned link share. Category Battlecards, Competitor Wins, and Engine Comparison each open with a bold hero and a graph of the issue on that tab. Retail Overview opens with three share pies: Buy Box withheld of current readings, MAP leakage of listings with a stored MAP price, and splintered bundles of the bundles in this read. Findability opens with a hero percentage, ratio, and disc for each outcome, led by exact official product pages. Summary Briefing opens with those shares plus unbranded discovery, each as N of M and a percentage, and a monthly potential lost brand revenue placeholder that reads Not available\* until a stored field exists. Resizable tables fill the panel on a first visit and keep short cells on one line. A saved drag still wins. X-03 and X-08 stay REFINE. D-01 stays REFINE (workers 11.1 through 12.8). Suppressed Listings, MAP, and Catalog Governance each lead with their share. On Catalog Governance the bundle share is labeled Splintered listings, and Specs complete sits beside it. A chevron on each hero switches the table underneath. The specs table filters by the top three missing fields and by how many fields are missing. A third-party offer shows the Amazon seller id. Workers 13.1 through 14.4, pull request 71, commit 8e70ae5. AI Readiness opens with four heroes: fender.com page found, Amazon attribute completeness, fender.com completeness when a page is found, and found pages missing additionalProperty. Page found is red under 85%, yellow from 85% through 95%, and green above 95%. Completeness when a page is found is red under 95%, yellow from 95% through 98%, and green above 98%. The missing-fields chart opens from a chevron. A found row with a stored URL links Yes to that page. Worker 15.2, pull request 72, commit 48814d1.
>
> • Catalog Health tabs are Retail Overview, Suppressed Listings, MAP Leakage, Catalog Governance, and Out of Stock (R-17, commit 95ed0de). Out of Stock reads public.canvas_listing_sales_loss and public.canvas_listing_stock_episodes. Those views read command.mv_listing_sales_loss and command.mv_listing_stock_episodes. pg_cron job refresh_stock_loss refreshes both at minute 17 of every hour. Day windows count back from that refresh, so a row can be up to an hour behind. The browser reads the public views with the anon key. The materialized views are not granted to anon. A live listing is an electric-catalog row with a current price above zero. The table includes a live listing with at least one out-of-stock day or no-Buy-Box day in the last 365 Keepa days. Out of stock is a Keepa day with no new price. No Buy Box is a Keepa day with a new price and no Buy Box price. A day with no Keepa row is unknown, is not counted, and ends a stretch. The sales rate prefers SmartScout 12-month revenue divided by in-stock days in that year when revenue is above zero and in-stock days are at least 30. Otherwise it uses SmartScout revenue for the last 30 days divided by in-stock days in those 30 when that revenue is above zero and in-stock days are at least 7. Estimated lost sales is that rate times out-of-stock days in the last 365 days, rounded to the cent. The no-Buy-Box upper bound is the same rate times no-Buy-Box days and is not added to lost sales. A null rate is shown as Not estimated, never zero. Rows sort by estimated lost sales, then by out-of-stock days. Opening a row lists the inputs, the dated stretches, and links to the Keepa chart and the Amazon listing. This figure is not the R-06 80% suppression model. Phase 1 and enterprise dollar figures stay analyst estimates with their formulas still unopened.
>
> • Recorded at documentation version 18.4 (history): ResizableTable sort marks are directional chevrons. Suppressed Listings omits the Buy Box column and the Source column. AI Readiness tabs are Findability, Amazon Specs, Brand-Site Specs, and Amazon A+ Matrix. Amazon Specs does not show a brand-site percentage. Brand-Site Specs does not show an Amazon percentage. Catalog Governance Specs complete opens Amazon Specs. consensus-scores.ts scores AI Foundation, AI Commerce, and AI Consensus. A missing component is dropped and the remaining weights rescale. It is never zero. Active products available and AI Actuation are omitted. The Partner-led authorized names on screen are a placeholder: Amazon Retail, Austin Bazaar, and GearTree. A score under 40 is danger, 40 through 70 is warning, and above 70 is success. Out of Stock leads with the summed estimated lost sales. The Estimate tooltip holds the population and the rate rule. DOCUMENTATION_VERSION is 18.4. R-18 is not built.
>
> • On main (worker 18.6, pull request 100, merged 3 Nov 2026): Out of Stock moves to public.canvas_listing_sales_loss_v2 and public.canvas_listing_offer_state_v2, over command.mv_listing_sales_loss_v2 and command.mv_listing_offer_state_v2, refreshed by pg_cron job refresh_stock_loss_v2 at minute 37 of every hour. The population is electric-catalog rows with a current price above zero or a retail-map row, so listings with no active offer are included. The rate is SmartScout 12-month revenue over in-stock days in the last 365 when revenue is above zero and in-stock days are at least 30, otherwise last-30-day revenue over in-stock days in the last 30 when at least 7. Estimated lost sales is that rate times out-of-stock days in the last 30, 90, and 365 days. Each row carries revenue_source, baseline_method, currency, the revenue window dates, and in_stock_days_used. A row without a rate carries awaiting_inputs_reason: no_keepa_history, no_sales_source, smartscout_reports_no_sales, or too_few_in_stock_days. There is no no-Buy-Box dollar and no 80%. Offer-state stretches carry Keepa sales-rank drops as activity only. The v1 views stay in place.
>
> • On main (worker 18.5, pull request 101, merged 3 Nov 2026): Done and Set aside live in public.issue_set_asides, one row per client_key, check_key, and entity_key, with outcome done or set_aside, and registries public.set_aside_clients, public.set_aside_checks, and public.set_aside_reasons. A done row has no reason. RLS is on with no policies, so the public key cannot write the tables. The browser writes only through the SECURITY DEFINER functions public.mark_issue_done, public.set_aside_issue, and public.reopen_set_aside, which share private.check_issue_input. They validate the client, check, reason (set-aside only), note, name, and entity id, and record auth.uid() when a session exists. A trigger writes each insert and update to public.audit_log. The browser reads public.canvas_issue_set_asides, public.canvas_set_aside_reasons, and public.canvas_set_aside_events, each with an outcome column. Reopen updates the same row. Wired checks: command_center_queue, amazon_specs, brand_site_specs, listing_content, buybox_suppression, and map_pricing. out_of_stock is registered and not yet wired.
>
> • Failed reads (X-13, worker 21.2, PR 118): lib/canvasData.ts settles each bundle read on its own with a 20-second limit. bundle.unavailable names each failed view, and failedReadTip(bundle, key) in lib/fender-canvas/canvas-reads.ts gives the Not available\* tooltip. A piece that loaded before keeps its last good value and the Stale badge shows. The full error shows only when every read fails.
>
> • Map interaction (X-32, worker 21.1, PRs 127, 132, 135): inspecting a bubble no longer re-renders the graph. IOM_CUSTOM_CURSOR is false in lib/canvas-sdk/IomCursor.tsx, so the native cursor shows; the cursor: none rules in iom-theme.css apply only under html.iom-custom-cursor-active. The pointer glow is one composited layer moved by transform, SVG blur filters are pre-rendered gradients, the panel slides by transform in 0.45 s, and prefers-reduced-motion stills both. The tour card picks its side per step, and tour-from-live builds one-line bullets.
>
> • Catalog Health (worker 21.4, PR 121): usePortfolioRetailSnapshot excludes Approved exception set-asides from MAP figures once (R-12). The bundle population is bundle-flagged retail rows with a live offer (R-13). Division rows come from divisionRowModels with N of M and one next-step link (H-04).
>
> • AI Readiness (worker 21.3, PR 119): page-found-evidence maps the spec check's stored codes (search_results_no_matching_model, search_candidate_page_missing, findability_page_not_read, search_page_lacks_this_sku, search_page_lacks_part_number) to plain reasons, grouped in one select. A reason opens Findability with evidence=asin:\<ASIN\>. newestCheckTime is shared by Findability and Amazon Specs; page found uses the spec_readiness job time from canvas_freshness.
>
> • Action Items (worker 21.5, PR 122): urgent-interventions-html renders Fixes in priority order. Revenue Estimates and Opportunity show a method table with Not available\* for undocumented steps. The Current findings tab is removed and aliased to Urgent Interventions in canvas-url-state. e2e/figure-first-audit.spec.ts lists stated exemptions and no known gaps. generate-fender-v3-spec no longer emits {division_count}.

# 3. Proposed target architecture

> • Three density shells (Minimal / Balanced / Deep) over one published snapshot + period (X-21).
>
> • Balanced hub: bubble hover slots from computed gap/opportunity/action feed (X-22); no top-left widgets.
>
> • Summary IA: Briefing / Performance / Opportunity (H-07).
>
> • Catalog Health spoke with seller-type label (R-01/R-02).
>
> Actuation records (SC-03) are CURRENT from 23 Nov 2026: staff sign-in is live (PR 265) and the #operations webhook is set. The Partner-led authorized-seller list saved in this browser is R-18 CURRENT. A per-client database list is R-19 LATER, After launch: it starts when the first Partner-led client signs (Brian Magazu, 3 Dec 2026, decision 186); when stored, it takes precedence.
>
> • Observation rows for retailers (R-10); calculation container for R-06/R-09.
>
> • Done-Together actions with Need help? conversation request (N-07); no ownership toggle.

# 4. Client / tenant configuration

| **Setting** | **Uses** | **FDD** |
|---|---|---|
| Seller model | Controlled Buy Box rules; Overview label | R-02, SC-02 |
| Authorized sellers | User chooses who is controllable when seller type is Partner-led | R-18 |
| Retailer list | Observation rows | R-10, X-30 later |
| Catalog + MAP uploads | Approved foundation data | R-16 |
| Prompt set version | Questions, roles, locale | A-08 |
| Engine allow-list + cap | Three search engines and five API engines; cap is the question set times 3 repeats | A-02 |
| Staff assignment | Who may open the client | X-15 |
| Actuation programs | Evidence + dates for SC-03 | SC-03 |

# 5. Data flow

Source → collection jobs → observation storage → published snapshot → canvas views → UI. New writes from the browser only for allowed preferences and approved uploads after server validation. The Partner-led authorized-seller list is one of those browser preferences (R-18).

# 6. Provenance, freshness, nulls

> • Every published figure carries population, coverage, source, checked_at, job id.
>
> • Partial → asterisk semantics (X-25). Null ≠ 0 (X-13).
>
> • Keepa labeled observed vs modeled when used under R-06.
>
> • Raw payloads retained server-side for evidence; not dumped into client bundles.

# 7. Retailer extensibility

One row per client, listing, retailer, check. Do not add Sweetwater/Reverb as another column prefix. Google/TikTok Shop are LATER (X-30) but must use the same observation model.

> • R-10 step 1 (migration 20261123170000, plan [../r10-retailer-rows-plan.md](../r10-retailer-rows-plan.md), approved by Brian Magazu 23 Nov 2026). Additive; nothing on screen reads these yet (step 3).
> • Retailer list, one per client schema, staff-edited by migration: command.retailers (Fender: walmart and musicians-friend active MAP channels; sweetwater and reverb inactive) and ledlenser.retailers (walmart only). Columns slug (PK, lowercase-hyphen), display_name, domains (hosts, for R-15 placement), map_channel, active, sort_order.
> • Price checks, append-only: command.retail_price_observations and ledlenser_private.retail_price_observations. One row per check of one listing at one retailer: asin, retailer (FK to the list; null only for an R-15 result from an unlisted seller, kept under domain), domain, observed_at, recorded_at, run_id, collector, status (priced, no_match, check_failed), item_cents (set exactly when priced), shipping_cents, msrp_cents, url, title, seller, condition, match_confidence (0–1), source (retailer_checker, price_search for R-15, backfill). Every check is kept, unchanged prices included: this is the MAP history R-09 needs. Index (asin, retailer, observed_at desc). No role but the owner may UPDATE or DELETE (no grant, plus a trigger, private.reject_retail_observation_change). service_role may SELECT and INSERT (step 2 writers).
> • Backfill: one row per listing per retailer from the wmt_* / mf_* columns where a check time is stored (source backfill, collector r10_step1_backfill). The miss-streak columns (PR 244) are not copied; streaks can be derived from rows once step 2 writes them, and the columns can go with the step-4 column removal.
> • Read views (security_invoker, SELECT for authenticated and service_role only): public.canvas_retailers / ledlenser.canvas_retailers; canvas_retail_prices (latest priced or no_match check per listing and retailer, last_attempt_at including failed checks, map_price, leakage = price − MAP on MAP channels, is_below_map; R-15 rows excluded); canvas_retail_price_history (every check; leakage against the MAP stored now); canvas_retailer_metrics (per retailer: checked, priced, leaks, last_observed_at).
> • Access follows 1.6: RLS client_read policy (select command.can_read_client_key('fender' | 'ledlenser')), staff read both, members only their client, anon nothing. Grants are explicit, not from default privileges. Tests: supabase/tests/r10_retailer_rows.test.sql.
>
> • R-10 step 3 (app only; no migration). The dashboard reads retailer prices from rows: lib/fender-canvas/retailer-prices.ts (pure rules) and retailer-prices-read.ts (reads). canvas_retailers gives the active retailers in sort order; inactive ones are left out of every figure. canvas_retail_prices gives the latest priced or no_match check per listing and retailer. A retailer with no rows adds no cell, column, count or gap.
> • First-miss rule: when the latest check is no_match and the check before it (check_failed skipped, R-15 price_search rows excluded) was priced, the listing stays priced at that price, checked at the miss; from the second straight miss it is missing. This matches the checkers' PR 244 miss streak. The read fetches only the history it needs: priced rows in the last 14 days for listings whose latest check missed, then the misses since. Moving this rule into canvas_retail_prices in step 4 would drop those two reads.
> • Violation math: worst_leakage = least of Amazon's stored leakage and every MAP-channel gap (price − MAP from canvas_retail_prices); is_map_violation = any of them below zero. Display-only retailers (map_channel false) show a price and never a gap. loadRetailListings (lib/canvasData.ts) attaches the cells, applies the violations-only filter and sorts by worst leakage in the app; canvas_retail_listings is read in ASIN order and its wmt_* / mf_* / worst_leakage / is_map_violation columns are no longer used.
> • Carried listings per retailer (MAP channel lines' N of M) = listings whose row has a price or a checked page; stale notes read each row's observed_at against the client's retailers[].recheck_days (settings key = slug without hyphens).
> • Parity check: scripts/r10-parity.ts (read-only, signs in as the test login) prints every MAP and Catalog Health figure from the columns and from the rows for both clients. Remove it with step 4.
> • R-09 duration: canvas_retail_price_history keeps every check, so a violation's duration is the run of consecutive priced checks below MAP per listing and retailer (leakage_vs_current_map until MAP itself has history).

**R-15 price matches** (migration 20261123190000, plan [../r15-price-match-plan.md](../r15-price-match-plan.md), approved by Brian Magazu 23 Nov 2026 with changes).

> • Scope: withheld listings with Amazon's benchmark (competitive_price_threshold_cents, state present). Match rule: an outside new-condition offer, not Amazon, whose landed price (item + known shipping) or item price equals the benchmark to the cent. Near misses are never stored or shown.
> • Search job: Toolbelt wrench r15_price_match_search (Fender workspace 558a63f3-e80a-47c4-9d19-226a6f5daf1b, Ledlenser workspace 1a08597d-5fda-49f6-b963-d7d0f206814e; same code, input client). It loads Bing Shopping in Toolbelt's browser (SerpApi's Google Shopping is out of searches and its Toolbelt tool has no google_shopping engine; Google blocks the browser), keeps cards priced at the benchmark, resolves each card's store page from Bing's "Visit site" link, and runs the same-product check: UPC when the offer names one, then rules (model, series, model code, finish, fingerboard, pickups, handedness, bundle), re-run on the store page address because Bing cuts long titles, with Toolbelt's classifier as a second opinion only where the rules are unsure. "Different" is dropped; "same" and "unsure" are stored.
> • Schedule (decision 3, the spend cap): workflows 3ac09760-6114-4a7f-b1fb-f08c740d9072 (Fender, daily 14:41 UTC) and 2928e1d0-de6b-4369-8417-e53eb1364f65 (Ledlenser, daily 14:53 UTC). Each run searches at most 12 listings and only those never searched, whose benchmark changed since the last search, or last searched 7+ days ago. A day with nothing due costs one SQL read.
> • Storage: each search is a price_match_checks row (command / ledlenser_private: asin, benchmark_cents searched, provider bing_shopping, query, status searched or failed, result_count, exact_count, kept_count, different_count). Each kept offer is a retail_price_observations row (source price_search, retailer from retailers.domains or null with its domain) plus a price_match_results row (check_id, observation_id, match_kind landed or item, verdict same or unsure, verdict_reason, verdict_by upc / rules / rules+classifier, confidence). Both tables are append-only (same trigger as R-10). Access as R-10: client_read RLS, explicit grants, service_role SELECT + INSERT.
> • Views (security_invoker): canvas_price_match_checks (latest completed search per listing, last attempt, the benchmark searched and today's, benchmark_changed) and canvas_price_matches (the kept offers of that search, with retailer name, domain, url, item, shipping, landed, match kind and verdict).
> • Screen: Catalog Health → Suppressed listings → Price matches (components/v3/live/PriceMatchesSection.tsx, logic lib/fender-canvas/price-match.ts). "Price match found for N of M listings with a reference price" (N excludes a benchmark that changed since the search). Each store links as "price match", never "cause"; the caveat that Amazon does not name its retailer is in the tooltip. Unsure offers sit under "Unsure same-product checks". Next step by the client's seller_type setting (decision 4): brand-led "Price the Amazon offer at the benchmark"; partner-led asks the authorized seller(s) holding the offer to price at the benchmark (named from canvas_withheld_offer_sellers, below).
> • Seller holding a withheld offer (decision (a), Brian Magazu 23 Nov 2026; migration 20261123210000): the Buy Box seller harvester (Toolbelt fender_buybox_seller_harvester v7, ledlenser_buybox_seller_harvester v2; one code body, source docs/toolbelt-wrenches/buybox_seller_harvester.js, only DEFAULT_CLIENT differs) has a second pass. For listings whose featured_offer_state is withheld, it reads Keepa live offers (get_product_offers) and stores the seller id(s) at the lowest landed New price, the offer Amazon withholds, in withheld_offer_seller_ids, withheld_offer_landed_cents and withheld_offer_checked_at on the catalog table (command.fmic_electric_catalog, ledlenser.catalog), and resolves names into the sellers table. Sellers tied at that price are all stored. Per run: at most withheldMax (20) listings, inside withheldBudgetSec (60 s) after the Buy Box pass, re-read after refreshOlderThanHours. Fender writes these columns to production only (its mirrors lack them). View canvas_withheld_offer_sellers (public / ledlenser, security_invoker, authenticated + service_role): asin, seller_ids, seller_names (same order, null when unknown), landed_cents, checked_at, featured_offer_state, featured_offer_observed_price_cents. The partner-led next step names them (lib/fender-canvas/withheld-offer-seller.ts): "Ask A, B, C and 2 more, the authorized sellers holding this Amazon offer, to price it at the benchmark". Tests: supabase/tests/withheld_offer_seller.test.sql, scripts/withheld-offer-seller.test.ts.
> • Ignore (decision 5): the existing set-aside functions on a new check, public.set_aside_checks 'price_match', with reason 'keep_amazon_price' (Brand keeps the Amazon price). An ignored listing leaves the list and both counts; Reopen in the history restores it. Tests: supabase/tests/r15_price_matches.test.sql, scripts/price-match.test.ts.
> • Marketplaces (Brian Magazu 23 Nov 2026, wrench Fender v10 / Ledlenser v3, collector r15_price_search_v2): an eBay or Reverb offer counts only when the marketplace's own condition field says new. Reverb: the job opens api.reverb.com/api/listings/<id> in the browser and reads condition (must be "Brand New"), state (live), price and shop_name; the row's seller is the Reverb shop and condition is "Brand New". eBay: the item page is blocked in Toolbelt's browser and Bing shows no condition field, so eBay offers are dropped. Any marketplace offer whose condition can't be read is dropped. The screen labels marketplace offers "Reverb · <shop>", counts each shop as its own entry, and hides a marketplace row with no shop name. Rollback copy of the earlier code: docs/toolbelt-wrenches/r15_price_match_search.v8.js.
> • Retailer lists per client (migration 20261123220000, Brian Magazu 23 Nov 2026): command.retailers adds guitar-center, display only (map_channel false, active false, like Sweetwater and Reverb), so R-15 names Guitar Center results. No display-only column: those two flags say it. Every client starts with Amazon (the home channel, not a row) and Walmart; its own retailers are added as its own rows; Guitar Center, Musician's Friend, Sweetwater and Reverb stay Fender-only. A new client schema copies ledlenser.retailers' single walmart row, and its settings record lists retailers: [walmart]. Tests: supabase/tests/retailer_lists.test.sql, scripts/client-retailers.test.ts.

# 8. AI-search run model

> • Prompt set versioned; run immutable when published.
>
> • Call stores engine AND model; missing model → “not recorded” (A-03).
>
> • 3 calls × question × engine since 3 Nov 2026 (A-02). The cap for any added engine is the question set times 3 repeats. API engines count repeats 1 to 3 only (API_REPEAT_CAP).
>
> • An engine that failed every call is omitted from result tallies. Provider errors stay on errorLine. No IntoFocus alert (A-09 CURRENT).
>
> • AI Search and Competitive Radar default to the last 30 days ending on the published run's date, counting published review runs with answered calls only (defaultWindowBounds and defaultWindowRuns, X-09 CURRENT, worker 21.6, PR 120). One run, the previous run, a range, or all time come from the same pill. The map shows the published run and its matching API run, except the Competitive Radar bubble: it reads the Battlecards rows for the 30-day window at map load with the tab's category-lead function (lib/ai-search/radar-bubble.ts, canvas-surfaces.ts; decision 40, worker 24.8, PR 158). A period shared by every spoke remains TARGET. History compares like prompt-set versions.
>
> • Fact checks require coverage or stated sample (A-05). In Run Details, factCheckColumnLabel returns the stored accuracy label for probe rows and exactly “n/a” for non-fact-check rows. The same helper drives display, sorting, and the shopping drawer (A-03; implemented in 7.5).
>
> • API engines (A-02, worker 21.8, PRs 129 and 134): migration 20261104160000 adds canvas_private.ai_api_runs and ai_api_calls and public.canvas_ai_api_runs, \_calls, \_probes, and \_citations (SELECT only for anon and authenticated), applied on production at 21:30:42 UTC on 4 Nov 2026 (recorded version 20261104213042) by the FenderTest agent after Brian Magazu's approval. A run counts when it finished completed or partial, matches the battery's questions, and has answers; the dashboard also requires the battery's fixed questions, so one-question smoke runs stay out. The All · Without API · API only switch drives every AI Search tab; with API engines included, fact checks count fixed questions only; Brian Magazu decided on 9 Nov 2026 that every engine choice will count the rotating catalog questions (A-05), which ChatGPT, Gemini, and Perplexity ask. mapAiSearch pairs the published run with the nearest counted API run for the map. NEXT_PUBLIC_AI_API_ENGINE_VIEWS is on by default; '0' turns the reads off.

# 9. Identity model

Client SKU (active/discontinued/replaced); marketplace listing (ASIN/parent/variation); offer; bundle (brand vs dealer); official page outcome; seller identity for Controlled Buy Box. Hub SKUs and retail monitored populations must not share one label. The client dashboard does not present the catalog SKU count or the division count.

# 10. Calculation framework

> • Versioned assumption sets; Brian approves weight changes (SC-\*).
>
> • Suppression opportunity (R-06, R-07; worker 32.10, PR 286, decisions 134 and 142) = sales per Buy Box day × the date pill's period days (lib/estimates/period.ts) × buy_box_lost_share 70 / 80 / 90%, for listings withheld today (lib/estimates/buy-box.ts). Rate order per listing: SmartScout last 30 days over 7+ Keepa Buy Box days, last 12 months over 30+ Buy Box days in 365, the Amazon sales-rank or bought-in-past-month estimate (estimatedSalesPerInStockDay in lib/estimates/sales-coverage.ts, with its own range), else Not available*. A blank SmartScout revenue is unknown, not $0, for this figure only (overrides decision 113). Not shown on Out of Stock.
>
> • Out of stock lost sales = sales per in-stock day × out-of-stock days, for the last 30, 90, and 365 days. No 0.80 and no projection (R-17).
>
> • MAP exposure = gap × estimated units; never “lost revenue”; no double count with Buy Box (R-09).
>
> • Coverage-aware rescale; missing ≠ zero.
>
> • One central ranking (workers 31.3, 32.5, PR 268; decisions 130, 135, 136, 138, 140): lib/fender-canvas/priority-rank.ts and priority-list.ts order every prioritized list by AI-answer or listing reach on a common base, then monthly estimate dollars, then effort. Critical, then At risk, lead only at 5% or more of the item's common base (SEVERITY_FLOOR). Each item carries one count that every surface reads. The listing base is lib/fender-canvas/monitored-listings.ts (Buy Box population, MAP population fallback). Ranked lists render only after every read settles (lib/fender-canvas/plan-settled.ts, shared components/v3/live/LoadingMark.tsx; worker 32.13, PR 288; decision 144). Dollar lift (worker 33.1; Brian, decision B, 30 Nov 2026): liftLargestDollars in priority-rank.ts, run by rankPriorities, keeps the 3 action-tier items with the largest monthly estimate in the first 10 (DOLLAR_LIFT_COUNT, DOLLAR_LIFT_WINDOW); each displaces the lowest-ranked item there that is not lifted, and the first 10 keep the normal order.
> • Out of Stock rates and next-period columns (worker 33.1; items 1 of PR 285, Option A): withEstimateRates in lib/fender-canvas/stock-loss.ts attaches each row's sales per in-stock day from the shared estimate read (resolveListingSales on the estimate inputs and context), so the tab, its CSV (lib/export/retail-export.ts) and the yearly line price the same rows; the view's SmartScout rate is used until that read lands. The 12-month column stays the view's figure where the view priced it, else rate x out-of-stock days. The 30- and 90-day columns are expected missed sales in the next 30 or 90 days: the whole period for a listing out of stock today (offline_now), else the period x oos_days_365 / observed_days_365. SmartScout with no sales reported prices at $0 (decision 113).
> • Amazon bullets line (worker 33.1; item 4): amazon_bullets in lib/estimates/content.ts, bullet_lift_per_missing 0.6 / 1 / 1.6% per missing bullet, read from canvas_listing_content.bullet_count, in Phase 1 (PHASE_1_LINES) under the 30% content cap; the Priorities bullets item reads its monthly mid.
> • AI slices (worker 33.1; items 2 and 5): lib/estimates/ai-slices.ts. Exact pages = all-channel revenue (settings revenue_inputs) x (line 8 + line 9 rates) x brand_pages_source_share x the sales-weighted share of checked findability rows with no exact page (a family page counts as half: family_page_credit 50%, Brian 30 Nov 2026) x brand_site_first_year_capture. Outreach by publication = all-channel revenue x (line 8 + line 9 rates) x 85% x the publication's share of sources (one site per answer) in rival-led Unbranded Discovery answers in the date-pill window (questionRole, callOutcome, citationEvidence; editorial sites). Range only (EstimateResult.rangeOnly), never added to Phase 1. Joined in withAiEstimates (with the findability read) for Revenue Estimates, and in assembleRoadmapPlan onto the official-pages finding and each publication source item (PlanItem.slice; RankInputs.monthly and monthlyRange).
>
> • Retail card grading (worker 32.12, PR 282; decision 139): toneForShare(numerator, denominator) in lib/fender-canvas/retail-overview-lead.ts grades Buy Box Withheld, MAP Leakage and Splintered Listings on each card's own shown share (0 Good, under 5% Fair, 5% or more Poor). The ranking base stays monitored-listings.ts.
>
> • No silent fallback dollars; no fee multiples.
>
> • Revenue source order for R-06 and R-17, decided 2 Nov 2026: brand-reported Amazon sales for a brand-led client, otherwise SmartScout. Keepa is not a revenue source, except as the bought-in-past-month input to the R-06 sales-rank estimate (see above). Each dollar names its source, and sources are never summed. No source means awaiting inputs, never zero.

# 11. Deterministic vs assisted

Deterministic: counts, joins, freshness, publication, score arithmetic, suppression/MAP math. Assisted: classifications beside stored text; suppressed-listing price-match suggestions (R-15) labeled; roadmap text only after finding ids. Models must not move collector payloads or invent units/MAP/recovery.

# 12. Jobs, failures, monitoring

| **Job** | **Observation, as of 21 Oct 2026** | **Target** |
|---|---|---|
| featured_offer_keepa | 20:41 UTC; 1076 cursor | Keep full-pass claims honest |
| buybox_seller_harvester | 20:46 UTC | Seller identity for SC-02 |
| spec_readiness | 20:04 UTC | Feed D-07 |
| map_parity_musiciansfriend | 07:35 UTC | URL publish R-11 |
| map_leakage_walmart | 20:54 UTC | Keep links |
| ai_simulations | Oct 18 partial | 306-call recurring before month default |
| findability | Not a named freshness job. The screen last-checked time is the newest stored attempt among checked listings (X-12). | Weekly batches D-02 |

# 13. Auth, tenancy, secrets, audit

> • Auth on before non-IntoFocus users (X-15 CURRENT, live 23 Nov 2026).
>
> • Tenant predicate in views or signed requests (X-16 CURRENT, live 23 Nov 2026).
>
> • Client data isolation (1.6, migrations 20261123130000, 20261123130100 and 20261123130200, after the login-roles migrations 20261123120000 and 20261123120100; all applied to production on 23 Nov 2026 by Brian Watson together with the dashboard's switch to signed-in reads, PRs 263 and 264; follow-up 20261123140000 closes public.canvas_set_aside_events to anon, PR 267, applied 23 Nov). After apply, anon reads 0 of 156 client relations (61 before); the only public canvas_* view anon can still read is canvas_set_aside_reasons (reason labels, open on purpose). Roles live only in the command sign-in tables: staff (active intofocus_admin on the platform org, command.is_intofocus_admin()) read every client; an active org_admin (Org Lead) or org_viewer (Org User) reads the client mapped to their org in command.client_organizations (client_key = org slug = data/clients client_key). The rule lives in command.can_read_organization; command.can_read_client_key, command.can_read_schema, command.my_clients() and the private sandbox and set-aside helpers build on it. Client data lives in command and canvas_private (fender), ledlenser and ledlenser_private (ledlenser), sandbox (per row, sandbox.client.organization_id is a command org id) and eight public tables keyed by the set-aside client_key (command.client_organizations.set_aside_key). Never from an id in a request. Every client table has RLS with a client_read policy calling command.can_read_client_key, private.readable_client_ids or private.can_read_set_aside_client; every view over client data runs with security_invoker; materialized views are read through SECURITY DEFINER readers private.mv__<schema>__<name>() that apply the same check (service_role and direct database sessions bypass it, as they bypass RLS); anon reads and executes nothing in the client schemas. Read and write functions over client data check membership first. supabase/tests/catalog_guard.test.sql fails the build on any regression; the full list of changed objects is docs/tdd/1.6-lockdown-inventory.md.
>
> • One intentional public key; service role server-only.
>
> • Writes before login (Done and set-aside, N-08) go through SECURITY DEFINER functions that validate every input. The tables stay closed to the public key. Auth is on (X-15 CURRENT, 23 Nov 2026), so these writes now require a signed-in session. 1.6 Step 0a (20261118190000, applied 23 Nov 2026): EXECUTE on the three set-aside functions and the two prompt functions is revoked from PUBLIC and anon and kept for authenticated and service_role; the dashboard calls them with the signed-in session (lib/supabase/session-client.ts), and a signed-out save shows a sign-in message. Every new public view revokes all from anon and authenticated, then grants SELECT (20261104145317, 20261104152213, 20261104160000); the set-aside views were writable until Brian Watson applied 20261104152213 on 4 Nov 2026.
>
> • Audit: prompt edits, publication, MAP exceptions, Done, set-aside, and reopen (N-08), uploads, exports, Need help? requests.
>
> • Security protocol content is documentation of real controls only (X-29 REFINE). The page is /dashboard/security, linked from UserMenuDropdown, and states nothing about fees. Ryan and Brian Watson review it before launch.

# 14. Export architecture

Server-side from the same published query as the screen; CSV for rows at launch, with filter, sort, as-of time, and population sentence; Excel and a PDF of the view are LATER (decided 9 Nov 2026); cap and audit (X-10).

# 15. Performance and accessibility

> • Desktop-first (X-14). Custom tooltips keyboardable (X-07).
>
> • One type scale and one font family (X-27 CURRENT). Decided 9 Nov 2026: Geist and Geist Mono, weights up to 600, colors and status colors from the IntoFocus AI Brand Book V2 in docs/brand (X-34), a flat map, and every data table sorting, searching, and downloading CSV (X-33). Nothing on the client dashboard smaller than 10px; labels and table chrome may sit at 10px; a sentence uses nearby body size; raised type causes no overlaps, wraps, or collisions (X-31 CURRENT). Inactive tabs are outline pills; the selected tab stays the filled pill (X-05 CURRENT).
>
> • Bubble pulse per viewer (X-24) must not harm accessibility (prefer motion-safe).
>
> • Map effects stay light on slower laptops (X-32): measure with scripts/measure-map-hover.mjs at 4x and 6x CPU throttle before adding an always-running effect.

# 16. Migration from stale/demo fields

| **Item** | **Move** |
|---|---|
| Brand Portfolio strings | → Summary (H-06). Client copy done in 7.4. Spoke id hub unchanged. |
| Portfolio Retail strings | → Catalog Health (R-01). Client copy done in 7.4. Spoke id ecommerce unchanged. |
| Commercial Sizing | → Opportunity (H-05). Client copy done in 7.4. Estimate labels kept. |
| Featured Offer primary copy | → Buy Box + tooltip “Amazon also calls it the Featured Offer.” (X-19). Client copy done in 7.4. Do not rename featured_offer\_\* columns or the featured_offer_keepa job key. |
| Simulations tab | → Run Details (A-03). Tab title done in 7.4. Empty model string is “not recorded”. File name SimulationsExplorer unchanged. |
| Interactive ROI tab | → removed. Current findings was removed on 4 Nov 2026; Action Items is Urgent Interventions and Revenue Estimates (N-05). |
| Example action/roadmap HTML | Urgent Interventions is Fixes in priority order (N-01 CURRENT). The roadmap has one tab, the five current findings (S-01 CURRENT). The plan of activity is S-02 CURRENT. |
| Estimate template fallbacks | Keep labels; never look measured |
| Owner chips as ownership | Replace with Done-Together / Need help? (N-07) |
| Title AEO Consensus Control | → IntoFocus AI Consensus Control + the current documentation version (DOCUMENTATION_VERSION, 34.15 on 1 Dec 2026) (X-26 CURRENT) |

# 17. Test strategy

> • Renames R-01, H-06, A-03, and X-19 are covered by unit tests and updated e2e labels. The 7.5 A-03 regression pins non-probe “n/a”, preserved probe labels, the Checked header, and date-only Checked cells; the production desktop pass also covered sorting, row opening, the drawer, and the simulations alias. Fee absence X-17 still applies.
>
> • Score tests: coverage rescale; missing ≠ 0; no-managed-Amazon weight split.
>
> • R-06: scripts/buy-box-forward.test.ts covers the rate order, blank revenue never $0, source wording and the any-day retail calendar. R-06 and R-17: 80% labeled on R-06 only; each dollar named by its source; sources never summed; awaiting-inputs count; awaiting never \$0.
>
> • N-08: Done needs a name; set-aside needs a reason and a name; reopen keeps one row; e2e mocks the Done and set-aside endpoints so tests never write the live audit log.
>
> • A-09: failed run not renderable in client fixture.
>
> • Signed-in review (worker 31.4, PR 272): scripts/review-login-core.mjs signs in through the real login form for e2e (e2e/review-global-setup.ts saves the git-ignored e2e/.auth/review.json) and scripts/review-screenshot.mjs; scripts/review-login.test.ts covers env and argument handling. Ranking tests: scripts/priority-rank.test.ts, one-count.test.ts, own-pages-count.test.ts, retail-bands.test.ts.
>
> • Brand and layout checks (Tooling Worker, PR 161): `npm run lint:brand` (scripts/lint-brand.mjs) flags font weights, native title tooltips, TSX files over 400 lines, and em dashes in client copy; 73 issues on main, as of 10 Nov 2026. e2e/overflow-1280.spec.ts checks that no page scrolls sideways at 1280 px and reports tables that scroll inside their panels.
>
> • e2e cleanup (worker 24.9, PR 159): AI Search tests wait up to AI_READ_MS (90 s) in e2e/fixtures. Temporarily loosened: the Battlecards pies 720 px height check and the history test's Scoring method changed marker; restore both, and lower AI_READ_MS, once the AI Search reads are faster.
>
> • Do not freeze Oct 21 counts as product copy. Consensus score tests cover rescale, a dropped input is not zero, and the Partner-led placeholder sellers. Do not freeze a live score percentage as product copy.

# 18. Risks and open decisions

| **Risk** | **Why it matters** | **Hold** |
|---|---|---|
| Four populations, one glance | Executives add 3,682 and 1,076 | Labeled denominators D-04 |
| 80% without revenue inputs | False precision | Awaiting-inputs lane; source order decided 2 Nov 2026 |
| Scores before coverage | Zeros look like failures | Rescale rule SC-\* |
| HMR/local env hang | next dev HMR can block hydration. next start verified the 7.4 terminology pass. | Prefer API + e2e in CI |
| Roadmap omit (closed) | Was a risk of wasted build while undecided | S-03 decided by Brian Magazu 9 Nov 2026, CURRENT from 11 Nov 2026 (PRs 170, 171) |

# 19. FDD-to-TDD traceability

| **FDD** | **Technical home** |
|---|---|
| X-21/X-22/X-23 | Canvas shells + hub slot feed + tooltip removal |
| H-06/H-07/H-05 | Summary IA + Opportunity drill-downs. H-03 is CURRENT: Summary Briefing shows the AI Consensus score in the findings row, and the result sentence is the tooltip on that title. H-07 is CURRENT. |
| SC-01 / SC-02 / SC-04 / SC-03 / R-18 | Score service is live for Foundation, Commerce, and Consensus. Actuation records are CURRENT (staff sign-in live 23 Nov 2026). The Partner-led authorized-seller control saved in this browser is R-18 CURRENT. A per-client database list is R-19 LATER, After launch (decision 186). |
| R-01/R-06/R-09/R-15/R-16/R-17 | Catalog Health + calc + assistant + uploads + out-of-stock estimate |
| A-02/A-03/A-05/A-09/A-10 | Run pipeline + API engine views and switch + Run Details + fact-check method + alerts + citation rank |
| D-07/D-08/D-01/D-02 | Amazon Specs and Brand-Site Specs are live. Findability last-checked is X-12 CURRENT. The Amazon Specs hero share uses stored field totals. D-04 is CURRENT. The findability schedule is D-02 CURRENT (weekly Fender recheck since 23 Nov 2026). D-10 and D-11 are CURRENT. D-09 is REFINE: the Unchecked table leads with a stored reason, and the count is not generally zero. |
| N-07/N-05/N-08 | Done-Together + digest + Done and set-aside history |
| X-20/X-29 | Docs governance + security protocol content |
| S-03 | Decided 9 Nov 2026; Roadmap 30-60-90 Days plan, CURRENT (PRs 170, 171) |

| X-32 | Map interaction: hover isolation, native cursor, light effects, measure-map-hover script |
|---|---|
| X-13 | Per-read settle in canvasData, bundle.unavailable, failedReadTip |

# 20. Pieces added since the move to the repo

Short notes for rows the sections above do not cover. Each says what it is, where it lives in code, and where its data comes from. The status is the FDD register's.

**X-35 Client settings and one template (TARGET).**
- What it is: every client gets the same views. Differences come only from a settings record and the client's own data (decisions 105 and 106).
- Where in code: one JSON file per client in `data/clients/` (`fender.json`, `ledlenser.json`), checked by `validateClientSettings` in `lib/client/settings-schema.ts`. Page code asks `activeClient()` or `activeClientSettings()` in `lib/client/active-client.ts`, never a client name. Since PR 311 (merged 1 Dec 2026) the server reads every file (`lib/client/registry-files.ts`), and the browser gets only the clients the signed-in viewer may open: `viewerClientSettings()` in `lib/client/viewer-clients.ts`, handed over by `ClientSettingsSeed` in `app/(canvas)/layout.tsx` (staff get all, a client login gets its own, a signed-out visitor gets none). PR 314 (open) moves the remaining client text and fixture data out of the browser build. Tests: `e2e/client-settings.spec.ts`, `e2e/client-parity.spec.ts`.
- Data source: the repo files for now. Field names follow `ledlenser.client_config`, so a database table can replace the files later. The third-client test is approved and waits for PR 314.

**X-36 One layout rule (TARGET).**
- What it is: hero cards line up from the top left, notes fill the space beside them, and each tab's main table starts within the first screen at 1280 by 720 (decision 110).
- Where in code: not built. It runs alone and last (docs/pm-handoff.md). The nearest existing check is `e2e/overflow-1280.spec.ts`.
- Data source: none; layout only.

**R-21 Saved page per price check (TARGET, planned).**
- What it is: every retailer price check saves the page it read, and the price on screen links to it (decision 177).
- Where in code: the collectors in `docs/toolbelt-wrenches/` (Walmart price audits, Musician's Friend checker) write a page address into the `url` column of `retail_price_observations` when they have one; R-21 makes that every check. The screens link from each row's `url` once R-10 step 3 (PR 291) merges. Not built; owned by Watson.
- Data source: `command.retail_price_observations` and `ledlenser_private.retail_price_observations` (R-10, section 7).

**D-05 Amazon required fields (REFINE; the database path is planned and waits on Amazon).**
- What it is: the required-field list for each Amazon product type, used by Specs complete and attribute completeness.
- Where in code: today the lists live in `lib/findability/amazon-field-lists.ts`. The shared table `public.amazon_required_fields` (migration 20261117150000, applied 30 Nov 2026 by Brian Watson; 39 rows, 2 product types) is not read by the dashboard yet. Seed test: `scripts/amazon-required-fields-migration.test.ts`.
- Data source (planned): Amazon's Product Type Definitions (getDefinitionsProductType) through the Selling Partner API (SP-API), about 60 product types across both clients, loaded into that table (method approved by Brian Magazu 30 Nov 2026). Blocked until Amazon approves the SP-API application (Marc owns it).

**D-12 Repeatable miscategorization method (approved in principle).**
- What it is: a way to flag Potentially Miscategorized listings that needs no per-client rule file (decision 178).
- Where in code: today's flags come from the rule files `data/amazon-type-rules/*.json` and the catalog-peer views (migration 20261130120000). The method is `docs/proposals/d12-repeatable-miscategorization.md`. Check 1 (the shelf check) ships next, on top of the rule-file flags (PM35). Check 2 (a stored title read) runs as a Toolbelt job. The proposal's measurement script, `scripts/proposals/d12-repeatable-method.ts`, is not wired into the app.
- Title read storage (Watson's part; migration 20261203220000, additive, not applied yet): views `public.canvas_listing_filing` (Fender, `command.fmic_listing_content`) and `ledlenser.canvas_listing_filing` give every tracked listing (about 3,800 and 940, not only the Specs tab's) with title, product type and code, Amazon category, category ID and path, `input_hash` (sha256 of title, category ID and type) and the newest kept title read for that input. Table `public.listing_title_reads` stores one read per client, ASIN, input, model and prompt version: what it is, the quoted title words (the database refuses a kept read whose words are not in its title), best type, fits filed type (yes, no, unsure), `read_status` read or discarded with a reason. Client isolation as the set-aside tables: policy `private.can_read_set_aside_client(client_key)`, views `security_invoker`, nothing for anon; only the fill job writes.
- Fill job: `docs/toolbelt-wrenches/d12_title_read.js` (draft, not created in Toolbelt until the spend is agreed with Marc and Ryan). Each run reads listings whose input has no stored row for the model and prompt version, sends 25 titles a request to the clean Toolbelt assistant (create_sub_chat, default Claude Haiku 5.5), checks the quoted words against the title, and upserts after each request; it stops starting requests before 240 s. Helpers tested in `scripts/d12-title-read.test.ts`.
- Data source: the client's listings, their Amazon categories and titles, and the catalog category when the client gave one.

**A-12 answer brands (Launch, planned).** A Toolbelt step reads `answer_text` of stored AI Search answers and writes, per answer, the recommended brand (or no clear pick) and every brand named, to a new additive table keyed to the answer row, for both clients. Collectors are unchanged. Dashboard "named first" and "wins" figures read the recommended brand once the step covers the window; the hand-typed competitor list becomes a fallback. Rule for "recommends": docs/data-foundations-audit.md.

**A-13 engine errors are not answers (Launch, planned).** Error text returned by an engine (for example "no credits remaining") is stored as an error call, never as an answer; the dashboard excludes error calls from every count; a daily check alerts #data-alerts when stored answer text matches known error patterns.

**X-37 Shopify connector (LATER, planned).**
- What it is: read-only access to a client's Shopify store, with its permission, for orders, products and inventory (decision 196).
- Where in code: not built. Marc Savy's plan (https://claude.ai/artifact/LpK5SThXbxgqDHVjC7MQgT): a private, unlisted Shopify app installed from a link the account expert sends; a one-time order-history load, then Shopify change notifications plus a nightly check; uninstalling stops the sync and deletes the access token. Tables are proposed in that plan and would arrive as additive migrations.
- Data source (planned): the client's Shopify Admin API. Tenant isolation and token storage need Brian Watson's sign-off. Ledlenser is the test store.

**X-16 Isolation tests (CURRENT).**
- What it is: tests that each client login sees no other client's domains, ASINs or prompts (with a staff client switch and the exports), and that an Org Lead cannot list or invite another org's users. Brian Magazu's condition, 30 Nov 2026.
- Where in code: `e2e/client-isolation.spec.ts` (run with `npx playwright test --project=isolation`), accounts in `e2e/isolation-accounts.ts`; database test `supabase/tests/client_isolation.test.sql`.
- Data source: the live database, signed in as the test logins named in the environment variables `IFAI_ISO_FENDER_*`, `IFAI_ISO_LEDLENSER_*` and `IFAI_ISO_FENDER_LEAD_*` (memberships from migration 20261130150000, applied 30 Nov 2026 by Brian Watson). No staff password is stored for agents; the staff test uses a local `IFAI_STAFF_*` login. A test skips when its account is not set.

**N-07 Need help? (TARGET until the webhook is tested on a preview).**
- What it is: a "Need help?" button on each action (Priorities cards, Action Items fix rows, Roadmap items). It opens a short form with an optional note and sends the request to the brand's IntoFocus expert. No owner or tier toggles; ST-07 later adds the expert card.
- Where in code: the button and dialog in `components/v3/live/need-help/` (`NeedHelpButton.tsx`, `PlanNeedHelp.tsx`, `paths.ts`). The server action `requestHelp` in `lib/need-help/need-help-action.ts` checks the session (`getCommandSession`) and that the login may open the client (`loadClientAccess`, the same list the dashboard gate uses), then builds the message and delivers it with the pure helpers in `lib/need-help/need-help.ts`. Delivery is Slack first (`NEED_HELP_SLACK_WEBHOOK_URL`, the #operations incoming webhook); when that is missing or Slack refuses, an email to the account expert through Resend's API (`NEED_HELP_FALLBACK_EMAIL`, `NEED_HELP_EMAIL_FROM`, `RESEND_API_KEY`). All four are server-only Netlify variables; the browser never sees them. The rate limit (one request per action per person per client every 5 minutes) is an in-memory map per server instance, so it is light, not a guarantee. Tests: `scripts/need-help.test.ts` (message, fallback, isolation, input cleaning, rate limit).
- Data source: the session and the client settings. Nothing is stored; no table or migration.

**The benchmark register.**
- What it is: every value and source the analyst estimates use (decision 111).
- Where in code: `docs/benchmark-register.md` mirrors `lib/estimates/benchmarks.ts`. `scripts/benchmark-register.test.ts` fails if the two differ, and checks each client's brand sales base against its settings file.
- Data source: the sources cited in each register row. Any change to a value or formula is proposed to Brian Magazu first.
