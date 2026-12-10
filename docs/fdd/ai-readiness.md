# 10. AI Readiness requirements

**D-01 CURRENT** · Launch

**Status source:** Explicit

- **Current:** Findability does not say JSON-LD or older spec read. The five outcome tooltips use the approved sentences. The visible labels are unchanged. The Schema.org pointer stays.
- **Desired:** Plain client copy; Findability stays separate from specs tabs.
- **User value:** Operators understand official-page outcomes.
- **Acceptance:** No “older spec read” / JSON-LD in Findability headlines.
- **Evidence:** Workers 12.4 and 12.6 removed the header count paragraph. The JSON-LD and older-spec note is gone from Findability. Worker 17.3, pull request 82, commit 429ed30, published on main at 4cb03ee, set the five outcome tooltips. Approved by Brian Magazu on 29 Oct 2026.
- **Open decision:** None.

**D-07 CURRENT** · Launch

**Status source:** Explicit meeting

- **Current:** Amazon Specs shows Amazon attribute completeness, the missing Amazon fields, and the per-listing table. No brand-site percentage is on this tab. The completeness hero and Top missing Amazon fields share one row. The hero shows the average percent and filled fields over expected fields. The pie sits beside the figures. The fields box is the wider one. Missing-field rows are a share of the checked listings.
- **Desired:** Amazon Specs: Amazon attribute completeness, missing Amazon fields, per-listing table.
- **User value:** Amazon gaps are actionable.
- **Acceptance:** No brand-site percentage appears on Amazon Specs.
- **Evidence:** Approved by Brian Magazu on 29 Oct 2026. Pull request 91, commits b5c44d0 and 482b92d. Published on main at eb1d9a4.
- **Open decision:** None.

**D-08 CURRENT** · Launch

**Status source:** Explicit meeting

- **Current:** Brand-Site Specs shows found fender.com pages and leads with how many are missing machine-readable specs. additionalProperty stays in the evidence, not the headline. No Amazon percentage is on this tab. The hero cards and the explainer share one top band. fender.com page found sits beside those heroes with N of M checked SKUs (644 of 1,036 on 3 Nov 2026) and an evidence table: found rows link to the fender.com page, and not-found rows show the Findability result as the reason. The AI Readiness bubble opens that table. Not-found reasons are plain-language groups chosen from one dropdown (Reason: All reasons, with counts), mapped from the fender.com product check's stored codes; the pages it tried are never shown as text. A not-found row's Findability result opens that listing's row on the Findability tab. The AI Readiness tooltips use plain client language.
- **Desired:** Brand-Site Specs: found brand pages; lead with count and percentage missing machine-readable specs; name missing specs (e.g. scale length). Keep additionalProperty in evidence, not headlines. Do not send an Amazon percentage to this tab.
- **User value:** Brand-site work is obvious.
- **Acceptance:** Headline uses brand-site denominator only.
- **Evidence:** Approved by Brian Magazu on 29 Oct 2026. Pull request 91, commits b5c44d0 and 482b92d. Published on main at eb1d9a4. Page found was added by worker 20.8, pull request 112 (main f048e45), and wired from the bubble by worker 20.2, pull request 114 (main 403b307). On 3 Nov 2026 the spec check re-read 36 SKUs that Findability matched, so found rose from 608 to 644. Worker 21.3, pull request 119 (main 796ebd2), approved by Brian Magazu on 4 Nov 2026.
- **Open decision:** None.

**D-02 CURRENT** · Launch

**Status source:** Explicit

- **Current:** Once a week, we recheck whether each product has its own page on the brand's website. Fender: running since 23 Nov 2026. Ledlenser rechecks about every 18 hours within its Spec Readiness check.
- **Desired:** Weekly low-cost recheck; action lists for no-page / discontinued / unsellable bundle; explain why unmatched. No approved 80% goal.
- **User value:** Official pages improve over time.
- **Acceptance:** Schedule + explanations live; no false goal %.
- **Evidence:** Fender's weekly Findability recheck has run since 23 Nov 2026; Ledlenser rechecks about every 18 hours within its Spec Readiness check. PR 313 (Watson, main 36533d7), merged by Brian Magazu on 1 Dec 2026 with a chevron on each count: four to-do lists on AI Readiness → Findability, each opening its listings in the usual table. Counts on 30 Nov 2026, Fender / Ledlenser: no page 97 / 75; page exists but doesn't list this SKU 78 / 18; discontinued 0 / 5; bundles with no brand-site page 178 / 5. Each unmatched listing is on exactly one list. A Not Matched listing's Explanation gives a plain reason with the pages tried. Additive views `canvas_spec_findability_reasons` (public and ledlenser) are live, applied 30 Nov 2026 by Brian Watson. `npm test` 1,371 pass in the PR. Wording from Brian Magazu, 30 Nov and 1 Dec 2026.
- **Open decision:** None.

**D-03 CURRENT** · Launch

**Status source:** Explicit

- **Current:** AI Readiness vs Machine Readability naming.
- **Desired:** Superseded in direction by D-07/D-08 split. Residual: final tab labels Brian has not renamed.
- **User value:** Tabs explain themselves.
- **Acceptance:** Final labels approved.
- **Evidence:** Worker 25.2, pull request 165 (main 5477ac6), approved by Brian Magazu on 11 Nov 2026: the satellites read Findability, Brand-Site Specs, and Amazon A+ Matrix, each matching its tab, for Fender and Ledlenser; satellite-click passes.
- **Open decision:** None. Decided by Brian Magazu on 9 Nov 2026: the X-18 rename list is final; no AI Readiness heading is renamed.

**D-04 CURRENT** · Launch

**Status source:** Explicit

- **Current:** Amazon Specs missing-field rows show N of M and a percent of the checked listings, and the bar matches that share. If the checked total is missing, or the count is larger than that total, the row keeps the count and the share reads Not available\*, with an empty bar. The completeness hero shows the average percent and the share of filled Amazon attribute fields over expected fields. The checked-listing count is in the tooltip. The hero and Top missing Amazon fields sit on one row, the pie sits beside the figures, and the fields box is the wider one. Amazon Specs shows Last checked under its heroes before any box is opened: the newest stored check time among checked listings, in UTC, or Last checked Not available\*.
- **Desired:** Always show denominators (“89 of 989 (9%)”, never “89 pages” readable as 89%). Show last-checked.
- **User value:** Counts are not mistaken for rates.
- **Acceptance:** Every count has an of-total and % where meaningful.
- **Evidence:** Brian Magazu approved the preview on 2 Nov 2026. Pull request 94, commits 2bda570 and 42475c9, published on main at 984739b. Worker 21.3 added Last checked, pull request 119 (main 796ebd2), approved by Brian Magazu on 4 Nov 2026. D-04 is CURRENT.
- **Open decision:** None.

**D-05 REFINE** · Launch

**Status source:** Explicit

- **Current:** Specs Complete, Amazon attribute completeness and the Amazon Specs tab count each Amazon listing against the required field list for its product type in the shared table public.amazon_required_fields (Brian Magazu's 17 Nov lists: 17 guitar fields, 22 flashlight fields). The spec checks read every listed field from the Amazon page. A listing whose product type has no list (for example ELECTRIC_LIGHT, or every Durvet listing) is not judged, and a figure with no judged listing reads Not available*. A figure that leaves listings out carries the asterisk, and its tooltip says how many and why. No list is kept in code. additionalProperty stays in evidence.
- **Desired:** Score components now approved in SC-01; additionalProperty stays in evidence. Cross-category required-spec lists still need Brian.
- **User value:** Foundation score stays honest by category.
- **Acceptance:** For launch (decision 221): Specs Complete and Amazon attribute completeness count each listing against Brian Magazu's approved 17 Nov lists (17 guitar fields, 22 flashlight fields) from the shared table, not the 13 fixed fields. A client with no approved list for its product type (Durvet) reads Not available* on that line. After launch, Amazon's product-type definitions fill the same table once seller-API access arrives (Marc Savy).
- **Evidence:** Worker 25.2, pull request 165 (main 5477ac6), approved 11 Nov 2026: Amazon Specs reads "Required fields: guitar and instrument list (13 fields, placeholder)" for Fender and "lighting list" for Ledlenser, with every field in its tooltip. Stays REFINE: the lists are not approved, and Brian Magazu ruled on 11 Nov 2026 that no "placeholder" label ships at launch (decision 51). The rule must serve future clients, not only these two. Worker 28.3, PR 212 (main 23c652e), approved 17 Nov 2026 (decision 100): lists approved and the placeholder label removed; the two lumens fields count as one; ELECTRIC_LIGHT and ELECTRIC_LANTERN have no list, so those Ledlenser listings read Not available* on the Required fields line. Stays REFINE until the headline Specs Complete and Amazon attribute completeness count against the lists from one shared database table (decision 107, Watson). 30 Nov 2026: stays REFINE, blocked on Amazon SP-API access (Marc owns the application; it is with Amazon). Method approved by Brian Magazu on 30 Nov 2026: the required fields are the customer-facing attributes Amazon requires or recommends for the listing's product type, read from Amazon's Product Type Definitions (getDefinitionsProductType, about 60 types across both clients) into the shared amazon_required_fields table. No SP-API credential or table reads those definitions yet; the data check is in PR 304's body. 8 Dec 2026 (decision 221): launch on the 17 Nov lists. `fender_spec_readiness_audit` v17 and `ledlenser_spec_readiness_audit` v12 (rollback files v16 / v11, `docs/toolbelt-wrenches/README.md`) store every listed field per listing; dry runs filled 118 of 136 field slots on 8 guitars and 121 of 176 on 8 flashlights; first live Fender rows 8 Dec 17:04 UTC. The dashboard reads the lists from the table only (hard-coded lists and the top-10 fallback removed) and computes the totals in the app, so the canvas_metrics view is unchanged. Proposed CURRENT once the scheduled passes have read every listing (Fender about 10 listings an hour, Ledlenser about 25 every 3 hours).
- **Open decision:** None. Decided by Brian Magazu on 8 Dec 2026 (decision 221): launch on his 17 Nov lists; a product type with no list reads Not available*; Amazon's product-type definitions fill the same table after launch.

**D-06 CURRENT** · Launch

**Status source:** Explicit

- **Current:** Amazon A+ Matrix opens on the content shares. The sales effect of missing A+ content is an analyst estimate (line 7 of the dollar estimates, approved in decision 112).
- **Desired:** Measure A+ as content shares. The A+ dollar figure (line 7 of the dollar estimates) was approved in decision 112; its lift assumptions follow the benchmark register.
- **User value:** Content gap the brand controls becomes visible.
- **Acceptance:** A+ leaves “Not measured yet” only until measured.
- **Evidence:** Figure-first layout approved by Brian Magazu on 29 Oct 2026. Pull request 90, commits 7eecc0c and 295bcc0. Published on main at 86a5d91. Closed on the content shares by Brian Magazu on 10 Nov 2026 (decisions 35 and 45).
- **Open decision:** None. Decided by Brian Magazu on 9 and 10 Nov 2026: measure A+ as content shares. Decision 112 (17 Nov 2026) then approved line 7 (A+ content) of the dollar estimates; its lift assumptions (how much more a listing sells with A+) must be defensible and are tracked in the benchmark register.

**D-09 CURRENT** · Launch

**Status source:** Explicit

- **Current:** The Unchecked table leads with Reason after ASIN and Listing. The reason is the first stored flag: blocked, timeout, parse failure, or unsupported. Otherwise it is the stored explanation, or Reason not recorded. Official page, HTTP status, Checked, Outcome, Variant SKU, Confidence, and How it was matched are off that table only. Category, Product kind, Explanation, and Dealer bundle stay. The definition says the listing was not checked and should be opened for that reason, and that a blank result is not a missing page. The count is whatever the read returns. It is not generally zero.
- **Desired:** Allow the check cycle time to finish. After that time, Unchecked should generally be zero. A listing that is still unchecked has a reason worth exploring. The Unchecked definition says the listing was not checked and should be opened for that reason. It does not say the current pass is still running. The Unchecked table leads with the stored reason: blocked, timeout, parse failure, unsupported, or the stored explanation. If nothing is stored, the cell says Reason not recorded. Columns that only repeat that the row was not checked are left off this table. The other outcome tables keep their columns.
- **User value:** A remaining unchecked listing is an exception to investigate.
- **Acceptance:** Once the cycle has had its time, Unchecked is generally zero. Each remaining row names a stored reason, or Reason not recorded. The Unchecked table does not fill several columns with not-checked wording.
- **Evidence:** Live, and short of the zero count. Brian Magazu approved worker 19.1 on 3 Nov 2026. Pull request 97, commits b124a27 and 4fa1258, main 716e910. PR 312 (Watson, open): a stored reason for every still-unchecked Findability listing; on 30 Nov 2026 the new rule counted 0 of 1,098 (Fender) and 0 of 196 (Ledlenser) unchecked. Its additive reasons migration 20261130160000_findability_unchecked_reasons.sql was applied to production 30 Nov 2026 by Brian Watson (PR 312 comment); the collector skip log is not live yet. Ledlenser recheck, 3 Dec 2026: from 2 Dec ledlenserusa.com showed a bot check on the second search page in a browser session, and 26 Ledlenser listings were Blocked (4 on 2 Dec, then 4, 3, 12, 0, 4, 3 and 4 in the 3 Dec runs). Brian Watson's agent saved `ledlenser_spec_readiness_audit` v7 to v9 (each search in its own session, site page loads paced, bot-check backoff and retry, and a trail note when product variants cannot be read) and rechecked the 26: 0 Blocked, 0 Unchecked (2 ambiguous, 24 not found). The same check showed ledlenserusa.com answering every `/products/<handle>.js` variant lookup with HTTP 429 since about 2 Dec, so 59 listings whose official page was found on or after 1 Dec now read Not found. Those listings were not really checked, and the collector needs a fix before Unchecked can be trusted at zero. Cause found 7 Dec 2026: ledlenserusa.com rate-limits the Toolbelt browser after bursts (HTTP 429 with no Retry-After, on `.js` and product pages alike; single requests from a fresh session get 200), and v9 sent up to 8 variant lookups per search. Brian Watson's agent saved v10 the same day: SKUs are read from the search page's own product data (no extra request), barcodes from `.js` or product-page JSON-LD, and a listing whose results could not all be read is filed Blocked with that reason, never Not found (rollback `docs/toolbelt-wrenches/ledlenser_spec_readiness_audit.v9.js`). A targeted recheck of all 164 Not-found Ledlenser listings, cursor untouched, moved the 191-listing population from 27 found / 164 Not found / 0 Blocked to 83 found (69 exact, 14 family) / 83 Not found / 9 Ambiguous / 16 Blocked. Each of the 16 Unchecked rows stores its reason (for example "Product variants unread for 1 of 1 search results (HTTP 429/ld:429)"). The Blocked tooltip now reads "blocked the last attempt (a bot check or a rate limit)". CURRENT 7 Dec 2026 (Brian Magazu approved in DM once his conditions were met): PR 360 merged; Ledlenser recheck v10 files unread listings as Blocked with the stored reason (rate limit), never Not found; Fender 0 unchecked; every Ledlenser Unchecked row shows its reason. Same rule on Fender, 7 Dec 2026 (Watson approved): `fender_findability_recheck` v6 (kept in v7 and v8) logs a candidate whose variant feed could not be read (status not 200/404) as `variants_unread(<status>)`, not `not_a_product_page`, and files the listing Blocked with that reason if nothing matched; after an HTTP 429 it stops reading fender.com for the rest of the batch. `fender_spec_readiness_audit` v16 stores `not_found: variants_unread` instead of a SKU-mismatch code. Neither adds requests. Dry runs, two live Findability runs (18:18 and 19:17, 12 listings) and one Spec run (20:03, 10 listings) gave the same results as before: every feed answered 200 or 404, 0 Blocked, 0 variants unread, no copy-write errors. Fender totals unchanged: Findability 642 family, 84 exact, 164 ambiguous, 179 Not found, 0 Blocked; Spec 726 found of 1,069. `ledlenser_spec_readiness_audit` v11 opens the matched product page in a fresh browser session: all 53 accepted pages showing "JSON-LD not read" had stored the bot-check title "Just a moment...", and a dry run on 3 of them read all 3. Rollback files: `docs/toolbelt-wrenches/README.md`.
- **Open decision:** None.

**D-10 CURRENT** · Launch

**Status source:** Explicit

- **Current:** A 10-character Findability ASIN, letters and digits, opens https://www.amazon.com/dp/{asin} in a new tab. Any other value stays plain text. Variant SKU stays the brand variant code and is not a link. The Unchecked table has no Variant SKU column. This is true on every Findability outcome table.
- **Desired:** A 10-character Findability ASIN opens that listing on Amazon at https://www.amazon.com/dp/{asin}. A value that is not a 10-character ASIN stays text.
- **User value:** The operator can open the Amazon listing behind the row.
- **Acceptance:** Each 10-character ASIN in the Findability table is a link to that Amazon page.
- **Evidence:** Live. Brian Magazu approved worker 19.2 on 3 Nov 2026. Pull request 102, commit 8d2518c, main f37a856.
- **Open decision:** None.

**D-11 CURRENT** · Launch

**Status source:** Explicit

- **Current:** Findability opens with the Exact official product page count selected and that listings table on screen. Choosing another outcome replaces that table. One outcome table is visible at a time. An empty Exact outcome stays selected.
- **Desired:** When Findability opens, the Exact official product page table is open. Choosing another outcome shows that outcome's table.
- **User value:** The lead outcome's listings are on screen without a first click.
- **Acceptance:** The first view of Findability includes the Exact official product page listings.
- **Evidence:** Live. Brian Magazu approved worker 19.3 on 3 Nov 2026. Pull request 103, commit 2f163be, main 32f8a47.
- **Open decision:** None.

**D-12 CURRENT** · Launch

**Status source:** Explicit (Brian Magazu, 17 Nov 2026, decision 110)

- **Current:** Amazon Specs has a Potentially Miscategorized finding table (Listing, Level, Filed as, Likely right type, Why with evidence links; search, N of M rows, Download CSV) with the count "N likely, M possible of T listings". The plan carries one item, Refile potentially miscategorized listings.
- **Desired:** Amazon Specs names each Potentially Miscategorized listing, one Amazon files under the wrong product type or category, from the client's catalog first, then the listing title, then the listing's catalog peers, so the client knows which listings to refile. A miscategorized listing counts against the field list for the type it is filed under, as Amazon judges it.
- **User value:** Wrong filing hides products from the right AI and shopping searches; fixing it is a cheap win, and specs figures stop blaming the brand for fields that do not apply.
- **Acceptance:** Each flagged listing shows its current type, the likely right type, why, and Likely or Possible; flagged listings stay judged on the list for the type they are filed under. A listing filed as a different type than most listings in its catalog category (5 or more listings) is flagged at least Possible, naming the peer evidence. Same feature for every client with a rule file.
- **Evidence:** Brian Magazu saw an accessory listed in the electric guitar category, missing guitar fields. Workers 33.3, 33.8, 33.10 and 33.15, PR 304 (main 86dbbaa), approved 30 Nov 2026: Amazon Specs flags Potentially Miscategorized listings at two levels (Fender 13 likely, 18 possible of 1,098; Ledlenser 13 likely, 11 possible of 196), each with level, current type, likely right type, why, and evidence links. Flagged listings stay judged on the list for the type they are filed under (Brian's reversal of 30 Nov: a miscategorized product should count against the wrong field list). The catalog-peer signal (a type more than half of a catalog category's 5 or more listings use; the rules file takes precedence) adds peer evidence to 15 Fender and 2 Ledlenser flags and no new flags on today's data; unit tests show it flags an outlier. The plan item Refile potentially miscategorized listings ranks Fender #18 and Ledlenser #7 in the central order (Action Items, Roadmap Days 31 to 60; Priorities shows it for Ledlenser, #7); it can be set aside or marked done. Additive migration 20261130120000_listing_catalog_category_view.sql (two read views, 670 Fender and 134 Ledlenser rows) applied to production on 30 Nov 2026 by the PM33 agent after Brian approved it. Amazon-category grouping as a further Possible source is LATER (see the LATER register). Unit tests: scripts/amazon-specs-category-mismatch.test.ts.
- **Open decision:** None.
