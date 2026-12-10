# 5. Cross-dashboard requirements

## 5.1 Navigation, views, and drill-down

**X-01 CURRENT** · Launch

**Status source:** Explicit

- **Current:** One click opens spokes, tabs, and hide/show inside a panel.
- **Desired:** Keep. Chevrons mean more content or sort direction.
- **User value:** Operators never hunt for the next layer.
- **Acceptance:** Every spoke and tab opens in one click on desktop.
- **Evidence:** Verified Oct 20 desktop. Oct 21 browser pass In review (local HMR hang).
- **Open decision:** None.

**X-21 CURRENT** · Launch

**Status source:** Explicit meeting

- **Current:** The header has a Minimal / Balanced switch. Balanced is the default and is unchanged. Minimal hides the map and opens on six “+” slots, three small and three larger. The picker offers 53 figures grouped by area, including one per category and an Other group for figures no tab shows yet, and each opens its tab. Slots show the published run, as the map does. Deep dive and the Ask IntoFocus prompt are not built.
- **Desired:** Three views share data, period, and evidence: Minimal (empty + placeholders), Balanced (primary), Deep dive (Durvet-style; depth LATER).
- **User value:** Sales, executives, and deep readers use one truth at different density.
- **Acceptance:** View switch does not change numbers for the same period.
- **Evidence:** Approved by Brian Magazu on 3 Nov 2026. Worker 20.2, pull request 111 (main 2d68687) and pull request 114 (main 403b307). REFINE until Deep dive and the Ask IntoFocus prompt (N-09) exist. On 9 Nov 2026 Brian Magazu moved Deep dive and the Ask IntoFocus prompt (N-09) to LATER, so X-21 is CURRENT.
- **Open decision:** None.

**X-22 CLOSED (replaced by ST-01)** · Launch

**Status source:** Explicit meeting

- **Current:** Replaced by ST-01 (decisions 224 and 226): the hover cards no longer show on Balanced. The approved largest-line pick carries into ST-01 as the spoke dollar's fallback; the per-spoke action pick carries into the stories with the clash rule.
- **Desired:** On Balanced, remove those widgets. Hover/focus a main bubble fills three slots: largest performance gap, largest defensible opportunity, highest-priority action — large figure, short label, target, compact chart. Red never alone.
- **User value:** The hub answers without opening every bubble.
- **Acceptance:** Slots use live data, denominator, freshness, and evidence trail.
- **Evidence:** Live on production main d9911c9, approved 26 Oct 2026 (workers 9.4 and 10.3). Worker 20.3 (pull request 110) added a target, N of M, a last-checked date, an evidence link, and a one-line rule to each slot. Brian Magazu did not approve the picks on 3 Nov 2026. PR 110 closed 17 Nov 2026; the panels are rebuilt after the parity build (X-35) to decision 109: a status mark beside the figure instead of a word line, no repeated numbers, no "Opens" line, run time in a panel tooltip, and no vertical scroll on a small laptop screen. 19 Nov 2026, Brian Magazu's pre-meeting tweaks (decisions 125 to 127): the cards are four rows (role, figure with the status mark, label, one context line) and the column no longer scrolls at 1280x720 (worker 30.1, PR 255, main c16848f); the Findability cards take the satellite's share bands and read "Listings not matched / matched to an exact official page" (worker 30.2, PR 256, main 89124b7); only the four data bubbles open cards, and the map does not slide for Summary, Action Items or Roadmap (workers 30.3 and 30.4, PR 257, main 0f94cae); AI Search cards take the unbranded and branded bubble bands, Radar cards keep their own figure (workers 30.8 and 30.9, PR 260, main 02f58e5); AI and Radar cards count "answers", not listings (worker 30.10, PR 261, main 2439607). 30 Nov 2026, Brian Magazu approved the picks, the monthly middle figure on screen with its range in the panel tooltip, and own cards for a bubble with no dollar item. Workers 33.4 and 33.13, PR 306 (main cfa9253): the top action is the bubble's best-ranked item in the central ranking; the opportunity is the bubble's largest monthly analyst-estimate middle figure, labeled "analyst estimate" (asterisk where it applies; range in the panel tooltip on the title); the gap is the worst status, then reach on the common base, shown as N of M. A bubble with no dollar item keeps its own opportunity card (Competitive Radar, both clients). Checked signed in on both clients, four bubbles, at 1280x720 and 1920x1080: no scroll in the card column, no sideways scroll; unit tests scripts/hub-slot-picks.test.ts. The run time is in the panel tooltip. Decisions recorded in docs/pm23-decisions.md. 9 Dec 2026: closed when PR 427 merged (decisions 226 and 232). History above is kept.
- **Open decision:** The X-22 code and tests are deleted in a follow-up PR; the row is kept as history.

**X-23 CURRENT** · Launch

**Status source:** Explicit meeting

- **Current:** The six main bubbles and the satellites do not show explanatory hover text. Names and visible results stand alone. Panels keep custom definition tooltips.
- **Desired:** Remove explanatory hover text from the six main bubbles. Names and visible results stand alone. Inside panels, keep custom definition tooltips.
- **User value:** The map is scannable.
- **Acceptance:** No native title tooltips on dotted definitions; custom .ifai-term pattern only.
- **Evidence:** Approved 26 Oct 2026, PR 46, commits ee4d228 and 456af66. Worker 9.3. Workers 16.1 through 16.4 extended this to every satellite on 28 Oct 2026, pull request 76, main 677f077.
- **Open decision:** None.

**X-32 CURRENT** · Launch

**Status source:** Explicit (Brian Magazu, 3 and 4 Nov 2026)

- **Current:** Hovering or focusing a main bubble opens its signal slots in the same frame, and the map no longer re-renders on every pointer move. The dashboard uses the computer's own cursor; the custom reticle is off. A tab click right after a panel opens always lands. The pointer glow, blur, bubble glow, and halos use lighter equivalents with the same look, the panel slides in 0.45 seconds, and the reduced-motion setting stills the glow and the slide.
- **Desired:** The map answers hover and clicks without lag on a typical laptop, and the cursor never trails, freezes, flickers, or shows twice. Keep the look.
- **User value:** The dashboard feels fast in a client meeting.
- **Acceptance:** Slots open within one frame of hover. No cursor lag. The first tab click after a panel opens lands. Lighter effects keep the look.
- **Evidence:** Approved by Brian Magazu on 4 Nov 2026. Worker 21.1: pull request 127 (main d6f502f) cut map renders during a pointer sweep from 533 to 46 and fixed nine cursor glitches and the dropped tab clicks; pull request 132 (main 08663ef) switched to the native cursor after a live laptop still lagged; pull request 135 (main e0f91e3) lightened the map effects and cut raster time by about two thirds. The always-running map animations (halos, motes, line glow) are the largest remaining load. Approved by Brian Magazu on 9 Nov 2026. Worker 23.1, pull request 148 (main c8561cb): the map is flat in brand style; hover to slots 34 ms before and 33 ms after, paint 1137 ms to 646 ms, GPU 8351 ms to 3807 ms (medians at 1280x720).
- **Open decision:** None. Decided by Brian Magazu on 9 Nov 2026, following the brand book: the map goes flat, with rings and no glows, halos, gradients, blur, or moving dots. Hover speed stays as it is.

**X-24 LATER** · Post-core

**Status source:** Explicit meeting

- **Current:** No pulse when a bubble changed since last view.
- **Desired:** A bubble subtly pulses when it changed since that user last viewed it.
- **User value:** Return visits show what moved.
- **Acceptance:** Pulse is per viewer; not a demo animation loop.
- **Evidence:** Not live.
- **Open decision:** None. Moved to LATER on 9 Nov 2026 by Brian Magazu: a per-viewer pulse needs login (X-15).

**X-02 CURRENT** · Launch

**Status source:** Inferred

- **Current:** Satellite click behavior varies.
- **Desired:** Suggested default: open the related tab. Keep type readable.
- **User value:** Smaller bubbles stay useful on a laptop.
- **Acceptance:** Documented choice before launch polish.
- **Evidence:** In review. Approved by Brian Magazu on 9 Nov 2026. Worker 23.1, pull request 148 (main c8561cb): every satellite opens its tab in one click for Fender and Ledlenser (e2e/satellite-click.spec.ts).
- **Open decision:** None. Decided by Brian Magazu on 9 Nov 2026: a satellite opens its tab in one click.

## 5.2 Visual hierarchy, tables, definitions

**X-03 CURRENT** · Launch

**Status source:** Explicit

- **Current:** Run Summary and Competitive Radar lead with the figure. Run Summary opens on Unbranded Discovery and Branded Consideration, with the collapsible trend below. Run Details leads with Unbranded Discovery and Branded Consideration, each a colored percentage beside a disc. Product Fact Checks leads with Accuracy, a colored percentage and a disc, in the same height as the explainer beside them. Citation Ecosystem leads with the Fender-owned link share. Category Battlecards opens with those two rates and a graph of which categories another brand leads. Competitor Wins opens with competitors led N of M and a graph of which brands took those answers. Engine Comparison opens with those two rates and a graph of unbranded discovery by engine, weakest Fender lead first. Retail Overview opens with three share pies: Buy Box withheld of current readings, MAP leakage of listings with a stored MAP price, and splintered bundles of the bundles in this read. Findability opens with a hero percentage, ratio, and disc for each official-page outcome, led by exact official product pages. Summary Briefing opens with five findings, each as N of M and a percentage: Buy Box withheld, MAP leakage, splintered bundles, exact official product pages, and unbranded discovery. Suppressed Listings leads with the Buy Box withheld share. MAP leads with the MAP leakage share, and the average price gap sits under that pie. Catalog Governance on that tab leads with Splintered listings, the unnested-bundle share, beside Specs complete, the share of checked listings with every Amazon spec field filled. 98% and up is green, 95% up to 98% is yellow, and under 95% is red. Splintered listings is open. Its chevron closes that table. The Specs complete chevron opens the listings that are missing a spec field and closes the other table. Filters are the top three missing fields, plus One field, Two fields, and Most of the spec. A third-party offer shows the Amazon seller id. AI Readiness opens with four heroes, each a percentage, an N of M ratio, and a pie: fender.com page found, Amazon attribute completeness, fender.com completeness when a page is found, and found pages missing additionalProperty. Page found is red under 85%, yellow from 85% through 95%, and green above 95%. Completeness when a page is found is red under 95%, yellow from 95% through 98%, and green above 98%. The missing-fields chart opens from a chevron beside its title. A found row with a stored fender.com URL links Yes to that page. Catalog Health has an Out of Stock tab (R-17). It opens on the cost callout and the listing table, not on a share hero. Action Items is exempt by design: Urgent Interventions opens on the fix list in priority order, and Revenue Estimates and Summary Opportunity open on their figures, then how the estimates were reached. On the map, each main bubble and each satellite leads with one hero figure and a short label. The Summary bubble shows the logo and the title only. Out of Stock opens on the summed estimated lost sales, with the daily cost callout beside that figure. The Estimate pill tooltip carries the population and the rate rule. Amazon A+ Matrix opens on its content shares. The Strategy Roadmap first tab opens on the five current findings. Worker 18.3, pull request 90, commits 7eecc0c and 295bcc0, published on main at 86a5d91.
- **Desired:** Lead with the number; reduce qualifying prose on main data views.
- **User value:** Position is obvious before the preface.
- **Acceptance:** First screenful of each tab shows the figure before the essay.
- **Evidence:** Workers 11.1 through 11.3 were approved on 27 Oct 2026 and published on main at 874c9cb. Workers 11.5 (8f41e90, PR 56), 11.6 (d84ba6a, PR 57), and 11.7 (41468dd and 810ccd8, PR 55) were approved the same day and published on main at 345a755 (PR 58). Workers 12.1 through 12.8 were approved the same day on pull request 67 (fe4c0c4) and published on main at dd32396. Retail Overview, Findability, Summary Briefing, Suppressed Listings, MAP, and Catalog Governance now lead with the figure. Workers 13.1 through 14.4 were approved on 28 Oct 2026 on pull request 71, commit 8e70ae5, and published on main at 3b333ae. Worker 15.2 was approved on 28 Oct 2026 on pull request 72, commits 588be5b, 8a71fa3, and 48814d1, and published on main at 7af49b0. AI Readiness now leads with the figure. Documentation version 15.3 records the Out of Stock tab from commit 95ed0de. X-03 stays REFINE. Catalog Health has an Out of Stock tab (R-17). It opens on the cost callout and the listing table, not on a share hero. Action Items, the roadmap, Machine Readability, Amazon A+ Matrix, and Out of Stock still do not lead with the figure. Workers 16.1 through 16.4 were approved on 28 Oct 2026 on pull request 76 and published on main at 677f077. The map bubbles lead with one hero figure. The client dashboard does not present the catalog SKU count. X-03 stays REFINE. Worker 21.5, pull request 122 (main 9e83004), approved by Brian Magazu on 4 Nov 2026: the figure-first audit (e2e/figure-first-audit.spec.ts) passes on every tab at 1280x720, with Urgent Interventions, Revenue Estimates, and Opportunity as stated exemptions. Worker 21.6 put the Run Summary rates above its trend (pull request 120). X-03 is CURRENT.
- **Open decision:** None.

**X-04 CURRENT** · Launch

**Status source:** Explicit

- **Current:** Each main tab has a primary visual before long copy. Urgent Interventions, Revenue Estimates, and Summary Opportunity are exempt: they lead with the fix list or with the estimates and how they were reached.
- **Desired:** Graphs first on main data views. Fix lists and estimate views spend the space on what to fix and how the estimates were reached.
- **User value:** Executives read position visually.
- **Acceptance:** Each main tab has a primary visual before long copy.
- **Evidence:** Audit at 1280x720 by worker 21.5, pull request 122 (main 9e83004), approved by Brian Magazu on 4 Nov 2026. Brian rejected the hero card and the estimate bar chart on Action Items the same day.
- **Open decision:** None.

**X-05 CURRENT** · Launch

**Status source:** Explicit

- **Current:** Inactive tabs are outline pills. The selected tab stays the filled pill.
- **Desired:** Tabs must look clickable.
- **User value:** People see that more than one view exists.
- **Acceptance:** Inactive tabs are visibly interactive.
- **Evidence:** Approved by Brian Magazu on 29 Oct 2026. Pull request 81, commit b25aeb8. Published on main at 85e076b.
- **Open decision:** None.

**X-27 CURRENT** · Launch

**Status source:** Addendum ADD-11 / meeting

- **Current:** Font families and sizes vary.
- **Desired:** Set one type scale and one font family across the dashboard.
- **User value:** The brand feels intentional.
- **Acceptance:** No mixed display stacks on client surfaces.
- **Evidence:** Verified in source/CSS variance Oct 20. Approved by Brian Magazu on 9 Nov 2026. Worker 23.1, pull request 148 (main c8561cb): all dashboard text is Geist (400 body, 600 headings) with Geist Mono for labels and table numbers; Playfair and the system monospace are gone from shared CSS. REFINE until the view stylesheets that still use weights of 700 or more, and prompts-editor.css, follow. Worker 24.3 (PR 152, main ca22e8a) and worker 24.4 (PR 151, main f1df1f5): Catalog Health and AI Search follow the type rules; other views to follow. PM26 close-out (12 Nov 2026): Workers 26.1, 26.2 and 26.3 (pull requests 180 to 182, merged 11 Nov 2026) found no font weight over 600 in any view stylesheet or the prompts editor.
- **Open decision:** None. Decided by Brian Magazu on 9 Nov 2026, following the IntoFocus AI Brand Book V2 (docs/brand in the repo): Geist for all text, 400 for body and 600 for headlines and hero figures, never heavier than 600. Geist Mono only for eyebrows, labels, sources, and table numbers. Sizes stay on the X-31 dashboard scale.

**X-31 CURRENT** · Launch

**Status source:** Explicit

**Current**

Nothing on the client dashboard is smaller than 10px. The version label is 10px. Labels and table chrome may sit at 10px. Sentences use the nearby body size. Hero numbers stay large.

**Desired**

Nothing on the client dashboard is smaller than 11px (Brian Magazu, 11 Nov 2026, decision 50). Labels, uppercase marks, and table chrome may sit at 11px. A sentence uses the body size already used nearby, 12px or 13px. Hero numbers stay the large metric size. One type scale. After the change, the raised type causes no overlaps, wraps, or collisions.

**User value**

Operators can read every figure and note, and nothing collides.

**Acceptance**

No client-dashboard text is under 11px, map and rail bubbles included, as rendered at 1280x720. Sentence-length notes use body size. Raised type causes no overlaps, wraps, or collisions. Marketing pages and the portal are outside this scale.

**Evidence**

Approved by Brian Magazu on 29 Oct 2026. Pull request 88, commit 921c81e. Published on main at d91bffa. Workers 25.8, 25.9, 25.13, 25.14, pull request 172 (main 8781129), approved 11 Nov 2026: sub-11px text 1,158 to 0 on the pages at 1280x720; map bubbles show the hero figure and a short label only (decision 59); e2e/type-floor.spec.ts guards it for both clients.

**Open decision**

None.

**X-33 CURRENT** · Launch

**Status source:** Explicit (Brian Magazu, 9 Nov 2026)

**Current**

Some table columns sort. Tables have no search, and nothing exports.

**Desired**

Every data table sorts on every column, has a filter or search, and downloads what is shown as CSV, with the filter, the sort, and the as-of time.

**User value**

Operators find and take the rows they need without leaving the dashboard.

**Acceptance**

Every client data table sorts on every column, searches or filters, and downloads its shown rows as CSV with filter, sort, and as-of time. Row counts read N of M.

**Evidence**

Approved by Brian Magazu on 9 Nov 2026. Worker 23.1, pull request 148 (main c8561cb): every ResizableTable has Search this table, an N of M rows count, a no-match row, and Download CSV. REFINE until five tables with their own sort handler and the tables outside ResizableTable follow. Worker 24.3 (PR 152, main ca22e8a) and worker 24.4 (PR 151, main f1df1f5): the Catalog Health and AI Search views now follow the table rules; other views to follow. PM26 close-out (12 Nov 2026): Workers 26.1 to 26.3 (pull requests 180 to 182) and 26.7 (pull request 185, merged 12 Nov 2026): every client table in every view sorts on every column, searches, and reads N of M rows at all times (decision 80).

**Open decision**

None.

**X-34 CURRENT** · Launch

**Status source:** Explicit (Brian Magazu, 9 Nov 2026), IntoFocus AI Brand Book V2

**Current**

Colors, status colors, and map effects predate the brand book: sky blue and indigo accents, red, amber, and green status colors, and a glowing map.

**Desired**

The client dashboard follows the brand book. Page \#070B14, cards \#0B1220, hover \#141E33, one ice-blue accent \#A7D8F0, text \#F8FAFC, \#AEB8C7, and \#8B95A7, borders \#64748B. Status colors Oxblood \#CC5B63 (bad), Champagne \#D4B66F (okay), and Pine \#6AB792 (good), each with a mark and a word, only on data. Charts use ice blue for the measured slice and gray for the rest. The map is flat. The brand book is a standard below this document; a conflict goes to Brian Magazu.

**User value**

The dashboard looks like IntoFocus, and status reads the same everywhere.

**Acceptance**

Client surfaces use only brand book colors. Every status color carries a mark and a word. No glows, gradients, or moving dots on the map.

**Evidence**

Approved by Brian Magazu on 9 Nov 2026. Worker 23.1, pull request 148 (main c8561cb): the brand palette in dark and light themes, one ice-blue accent, Oxblood, Champagne, and Pine with a mark and a word (StatusMark), status colors off buttons, links, tabs, the version badge, and channel chips, and a flat map. REFINE until view pies and charts use the chart tokens and every status figure uses StatusMark. Worker 24.3 (PR 152, main ca22e8a) and worker 24.4 (PR 151, main f1df1f5): Catalog Health and AI Search follow the chart and status rules; other views to follow. Worker 27.13 (PR 208, main 97e006e), approved 17 Nov 2026: every status figure on every tab, the minimal view and the deck carries a mark and a word for Fender and Ledlenser; `npm run lint:status` and `e2e/status-marks.spec.ts` enforce brand colors and marks.

**Open decision**

None. Status words are Poor, Fair, and Good where a figure has no word of its own; the FDD's own words stay where they exist.

**X-35 CURRENT** · Launch

**Status source:** Explicit (Brian Magazu, 17 Nov 2026, decisions 105 and 106)

- **Current:** Every client gets the same views from one template. Adding a client takes a settings file and a logo, with no code change. An automated test loads a third client with no data (Durvet) next to Fender and Ledlenser: no client shows another client's name, site, products or category wording. The layouts match except where a section has nothing to show yet: before a brand's first AI run each AI tab shows "No published AI run", and the briefing deck skips slides with no data (exception accepted by Brian Magazu, 8 Dec 2026).
- **Desired:** Every client gets the same views from one template. Client differences come only from a client settings record (repo file now, database table with X-16) and the client's own data. No client inherits another client's sites, fields, wording or categories. A missing input shows the same layout with Not available*.
- **User value:** A new client's dashboard is ready in hours, and every client sees the same product.
- **Acceptance:** Adding a client takes a settings record and a logo, with no code change. An automated test loads a third client with no data (Durvet, a prospect; test only) and fails if any guitar or flashlight wording, site or data appears, or if any view's layout differs from the other clients'.
- **Evidence:** Audit by worker 28.8 (PR 217, main 5cb722d). PR 311 (Watson, merged 1 Dec 2026): the browser gets only the settings of clients the signed-in viewer may open (none signed out). PR 314 (Watson, merged 3 Dec 2026): keeps each client's text and fixture data out of the browser build. 8 Dec 2026 (Watson, branch watson/x35-third-client): adding a client is now a settings file and a logo with no code edit (the server's file lists are written from the folders before dev, build and test, scripts/gen-client-files.mjs; unit test scripts/third-client.test.ts drops the made-up fishing-rod client "Northline Rods" into the folder and checks it registers). The third-client test (e2e/client-parity.spec.ts) runs again after X-16 with a signed-in browser, and two no-data bugs it found are fixed: Action Items, the Roadmap and the deck stayed loading forever for a client with no published AI run, and the deck crashed with no slide. Run of 8 Dec against production: no guitar, flashlight or other client's name, site or data on any screen of Fender, Ledlenser or the fishing client (pass). Layout: Fender and Ledlenser differ in 7 places, all sections that draw only when there are rows (fact-check contradictions, miscategorized listings); the no-data fishing client differs in 98 more, where a tab shows its "No published AI run" notice instead of empty tables and the deck leaves out slides with no reading (docs/client-parity-gaps.md). Approved CURRENT by Brian Magazu on 8 Dec 2026, accepting the exception that a section with no data shows "No published AI run" and the deck skips slides with no data, and asking for Durvet in place of the fictional fishing-rod brand (https://intofocusai.slack.com/archives/D0BTDQQDVJB/p1796746338624019?thread_ts=1796058518.277909&cid=D0BTDQQDVJB). Same day (Watson, PR 406): the test client is now Durvet (e2e/fixtures/clients/durvet.json: durvet.com, animal-health product type and vertical, no MAP, no data, test fixtures and internal docs only), and the leak checks look for livestock, cattle, dewormer and veterinary wording on Fender and Ledlenser. Repeat run against production: 0 foreign hits for all three clients; 7 layout differences between Fender and Ledlenser and 98 more for Durvet, all the accepted no-data exception, the same as the first run.
- **Open decision:** None.

**X-40 TARGET** · Launch

**Status source:** Explicit (Brian Magazu, 3 Dec 2026, decision 209; wording 7 Dec, decision 210)

- **Current:** Some client inputs are kept by hand in code or files: Ledlenser's question types sit in a repo file, Fender's are guessed from guitar words, the rival list is hand-typed in three copies and decides which brands can be recorded as winners (11 of 60 real rival picks fell outside it), Builder presets are guitar-only, and each client has its own collector copies (docs/data-foundations-audit.md, section 2).
- **Desired:** Facts only a person can know (authorized sellers, MAP, brand family, questions and their types) are entered by staff in admin screens and stored per client, the same way for every client. Anything runs and checks can measure (rivals, winners, mention share, cited sites) comes only from the data, with no hand-typed list deciding it. Staff may only merge brand-name spellings.
- **User value:** A new client is set up in the product, and what the dashboard reports about rivals and wins is what AI actually said, not what we expected.
- **Acceptance:** The last gate before go-live, for the launch clients Fender and Ledlenser (decision 221). A list of every client input, each marked "entered by staff" or "comes from data", with its admin screen or data source. No "comes from data" item has a hand-typed list behind it (rivals and wins come from A-12). A data parity check shows, for every data feed, that each client has data from the same engines and sources, or a stated reason (decision 221; found 8 Dec: Ledlenser had no API-engine fact checks). Setting up a new client without engineering moves to X-41.
- **Evidence:** Builds on X-35 (one template), X-16 (settings in the database), A-08 (editable questions) and A-12 (rivals from answers). 8 Dec 2026 (Brian Watson, PR watson/x40-go-live-inputs): the go-live input list is docs/go-live-inputs.md, 51 inputs for Fender, Ledlenser and a made-up third client (Northline Rods), each marked entered by staff, comes from data or product rule, with where it lives and its admin screen or data source. 9 pass and 42 fail. Most failures share three causes: the client settings record is a repo file, collectors are copied per client, and rivals and wins still come from a hand-typed competitor list until A-12 switches. Fixed in the same PR: a staff Brand family page (/dashboard/brand-family, user menu) edits command.client_brand_family for any client through three staff-only functions (migration 20261208153309, additive, applied to production 8 Dec by the X-40 worker for Watson; test supabase/tests/client_brand_family_edit.test.sql with a made-up client); staff pages fall back to the default client instead of "fender"; the AI history collector pin is read from client settings, not a schema-name branch. Gaps A to H (settings table and screen, one collector per job, authorized sellers, MAP, fact-check facts, questions from the store, required spec fields, data-source flags) and six open questions (five for Brian Magazu, one for Brian Watson) are listed in the document. 8 Dec 2026 (Brian Watson, PR 409): data parity check built. public.data_parity_check() lists, for 17 feeds, each engine or source and each client, the latest row, the rows in 30 days, passed and a reason; reasons are kept by staff in command.data_parity_reasons (migration 20261208165746, additive, applied to production 8 Dec; test supabase/tests/data_parity_check.test.sql). First result: 90 rows, 85 pass, 5 fail, all Ledlenser AI fact checks on the five API engines (Fender 78 each in 30 days, Ledlenser none ever); 3 Ledlenser retailer rows pass on a stated reason (Musician's Friend, Guitar Center and Reverb are music-gear retailers). Cause: the API-engine collector asks only fixed questions, and Ledlenser's fact checks are all rotating catalog checks. Fixed in Ledlenser collector d6c36609 v5 (asks 9 of the battery's catalog checks per run on each API lane, about 89 credits a run); one real pass stored 45 of 45, and the check now shows 0 fails. Details in docs/go-live-inputs.md, section Data parity check. 8 Dec 2026 (Brian Watson, PR watson/a12-switch): the condition "rivals and wins come from A-12, no hand-typed list" is met for every read run (both clients, 9 Nov onward): wins, win rates, rival rankings and rival lists on the dashboard count the brand each answer recommends, and rivals are any brand the answers name. Not yet met in full: runs not fully read (and runs before 9 Nov) fall back to the stored brand named most, which the collectors still write from the hand-typed list; Citation Ecosystem still uses the list's domains to mark competitor-owned sites. No status change.
- **Open decision:** None.

**X-41 LATER** · After launch

**Status source:** Explicit (Brian Magazu, 8 Dec 2026, decision 221)

- **Current:** Fender and Ledlenser work, but each client's settings are a file in code, about 12 collectors are copied per client, and MAP prices, fact-check facts and authorized sellers have no staff screen (Watson's 8 Dec check: 9 of 51 inputs pass).
- **Desired:** Staff set up and maintain a new client in the product: a client settings screen, one collector per job with the client as an input, and staff screens for MAP prices, fact-check facts and authorized sellers.
- **User value:** A new client is onboarded in hours without engineering.
- **Acceptance:** Done before a paying third client is signed. Durvet (free test via a consultant, 8 Dec) is set up with engineering help and every step that needed an engineer is logged; that log is this row's checklist. A made-up third client then passes X-40's list with no file edit, database script or code change.
- **Evidence:** Not started. Watson's X-40 check, PR 401.
- **Open decision:** None.

**X-42 LATER** · After launch

**Status source:** Explicit (Brian Magazu, 9 Dec 2026, decision 252)

- **Current:** Production has daily backups only. On 9 Dec 2026 Marc Savy approved Supabase point-in-time backups (restore to any minute) at $100 a month for 7 days or $200 a month for 14 days, one charge for the single production database that holds every client, because PM agents now apply additive database changes directly.
- **Desired:** The cheapest way to recover from a bad change or a broken data job within minutes, compared against the point-in-time add-on: for example, a logged snapshot taken before each migration, per-table history or audit tables for the tables agents and collectors write, a nightly export to storage the company already pays for, or keeping only daily backups plus the "undo" step every migration file already carries.
- **User value:** A mistake never costs clients more than minutes of data, at the lowest monthly cost.
- **Acceptance:** A one-page comparison (cost a month, how far back, how long a restore takes, what each misses) for Brian Magazu and Watson, ending in a recommendation; the chosen option is tested once by restoring a copy.
- **Evidence:** Not started. Watson's #operations request and Marc's approval, 9 Dec 2026.
- **Open decision:** None.

**X-43 LATER** · After launch

**Status source:** Explicit (Brian Magazu, 10 Dec 2026)

- **Current:** Profile settings (photo upload and display name) are placeholders that answer "Profile settings are not available in this export." The story column's expert row shows a photo from the client setting `expert_photo` (a file shipped with the app), set by a worker, not by the expert.
- **Desired:** Each signed-in person uploads a photo and sets a display name in Profile settings; the expert row uses the expert's own profile photo.
- **User value:** People see a real face for their IntoFocus expert, kept current by the expert.
- **Acceptance:** A photo and name saved in Profile settings appear in the user menu and, for the account's expert, on the expert row for every client, with no file edit.
- **Evidence:** Not started. Owner when it starts: Watson (file storage and the profile writes).
- **Open decision:** None.

**X-36 TARGET** · Launch

**Status source:** Explicit (Brian Magazu, 17 Nov 2026, decision 110)

- **Current:** Several tabs (Amazon Specs and Amazon A+ Matrix at least) put one or two hero cards on a row with empty space beside them and push notes and tables below, so a small laptop screen needs a long scroll to reach the content.
- **Desired:** One layout rule for every tab: hero cards line up from the top left, notes fill the space beside them, and the main table starts within the first screen at 1280 by 720.
- **User value:** People see what they came for without scrolling past blank space.
- **Acceptance:** At 1280 by 720, on every tab for every client, no hero row leaves more than a third of its width empty, and each tab's main table or chart starts above the fold. Screenshots of every tab for Fender and Ledlenser in the pull request.
- **Evidence:** Brian Magazu's screenshots of Amazon Specs and Amazon A+ Matrix, 17 Nov 2026. Round 1: PR 396 (Worker 36.10). Round 2: PR 400 (Workers 36.11 and 37.1), approved by Brian Magazu 8 Dec 2026: Competitive Radar, signed-in evidence for both clients at 1440, 1100 and 390. Category Battlecards hero band 81 to 84 px at 1440 (was 92 to 119 px). Engine switch and nine Engine chips on one line at 1280 and 1440. Category cards fill the row (was a 186 px gap). Competitor Wins hero band with its sentence (content 10 px higher at 1440; kept at narrower widths, decision 225). Engine Comparison per-engine counts in the bar's custom tooltip. No sideways scroll or clipped text. npm test 1558/1558; Competitive Radar e2e all pass. Screenshots in docs/screenshots/x36-r2/. Round 3 (other tabs) open. Round 3, PR 426, 8 to 9 Dec 2026: equal-height hero cards (HeroBand equalHeights) on Suppressed Listings, Catalog Governance, Out of Stock, Amazon Specs and Amazon A+ Matrix (Fender A+ Matrix hero row 34% to 3.7% empty); AI Search hero cards beside the Engines switch; Findability colours per decision 223; Engine Comparison Live web and Model memory figures (decision 228). Round 3b, approved by Brian Magazu (decision 230): Catalog Health explainers closed by default; Amazon Specs top tidied and its table first (top 1275 to 331 px at 1280); header gap fixed (64 px floor); Engine Comparison hero cards with pies and N of M only in tooltips, percentages linking to filtered Run Details rows; buy-box explainer Draft B; the Findability recheck row collapsed; status words kept on 3 more cards. Screenshots docs/screenshots/x36-r3/; npm test 1616/1616. Still open: MAP Leakage waits on Brian Watson's PR 315; the Competitive Radar tab bar now wraps at 1280 because Head to head was added (hero-row-fill "one header row" check fails on main), fix pending.
- **Open decision:** MAP Leakage layout (waits on PR 315). The Competitive Radar tab bar wraps at 1280 with the fourth tab; fix pending.

**X-07 CURRENT** · Launch

**Status source:** Explicit

- **Current:** Custom tooltips for dotted definitions.
- **Desired:** Keep. Never native title on definition marks.
- **User value:** Jargon is explainable without a glossary page.
- **Acceptance:** MAP and similar terms use data-ifai-tooltip-\* attributes.
- **Evidence:** Verified Oct 20 (Figure 2). PR 197 (main 9905642), approved 16 Nov 2026: map, bubbles and satellites in brand colors with StatusMark glyphs; ice blue only on hover and selection; glow removed.
- **Open decision:** None.

**X-08 CURRENT** · Launch

**Status source:** Explicit

- **Current:** Resizable tables use directional sort chevrons. Suppressed Listings does not show Buy Box or Source, because every withheld row is an Amazon listing read. Tables still fill the panel on a first visit. Short cells stay on one line. A saved column drag still wins.
- **Desired:** Tables use available width, tighter rows, directional chevrons; drop columns that never vary.
- **User value:** More listings fit; sort is obvious.
- **Acceptance:** Sort direction changes row order; unused constant columns removed.
- **Evidence:** Approved by Brian Magazu on 29 Oct 2026. Pull request 89, commit 39a79c0. Published on main at 48875fe. Worker 11.4, commit 8c84c5b, and worker 11.2, commit 83a105c, remain the earlier width and drag work.
- **Open decision:** None.

**X-28 CURRENT** · Launch

**Status source:** Addendum ADD-22

- **Current:** Division rows and MAP listing rows do not look clickable. MAP sort buttons and stored price links stay. Other tables keep their hover.
- **Desired:** Rows that look clickable must open a useful action or stop looking clickable.
- **User value:** Operators are not stranded.
- **Acceptance:** No dead click affordances on Division or MAP rows.
- **Evidence:** Approved by Brian Magazu on 29 Oct 2026. Pull request 85, commit b0c368e. Published on main at d91bffa.
- **Open decision:** None.

## 5.3 Time, exports, evidence, freshness

**X-09 CURRENT** · Launch

**Status source:** Explicit + meeting

- **Current:** AI Search opens on the last 30 days ending on the date of the published run the map shows, counting only published review runs with answered calls. The shared date pill names it, for example Last 30 days · Oct 5 to Nov 3, 2026. Latest run, previous run, a date range, and all time stay in the same pill. An empty window reads No published run in the last 30 days and offers the latest run.
- **Desired:** AI Search defaults to the last 30 days ending on the published run, with the latest run selectable. A shared period across every spoke remains the longer-term target.
- **User value:** Trends are comparable.
- **Acceptance:** Default month does not include failed/empty runs as client results.
- **Evidence:** Approved by Brian Magazu on 4 Nov 2026. Worker 21.6, pull request 120 (main 3828b41). Brian chose a rolling 30 days over a calendar month, anchored on the published run. Worker 24.4, pull request 151 (main f1df1f5): the Ledlenser AI Search window is fixed, and Ledlenser question roles follow ledlenser.ai_prompts.analytical_intent (Brian, 10 Nov 2026).
- **Open decision:** None. Decided by Brian Magazu on 9 Nov 2026: Summary Briefing, the Roadmap, and Action Items use the map's population for AI figures (the published run plus its matching API run), so one figure shows one number. The AI Search and Competitive Radar tabs follow the date pill. Exception (decision 40, 10 Nov 2026): the Competitive Radar map bubble follows the Category Battlecards date-pill window and lead rule (C-03).

**X-10 CURRENT** · Launch

**Status source:** Explicit

- **Current:** No CSV/Excel/PDF on the live canvas.
- **Desired:** Server-side exports from the same published query as the screen.
- **User value:** Operators take evidence to partners.
- **Acceptance:** Export includes filters, sort, as-of, and population sentence.
- **Evidence:** Approved by Brian Magazu on 9 Nov 2026. Worker 23.1, pull request 148 (main c8561cb): Download CSV is built on the server from the same query as the screen, keeps the on-screen order, and starts with Filter, Sort, As of, and the population sentence, for 9 tables: MAP listings, Out of Stock, Suppressed Listings, bundles, catalog spec gaps, spec readiness, page readability, page found, and A+ content. REFINE until the AI Search tables have server loaders that follow the date pill. Worker 24.3, pull request 152 (main ca22e8a) and worker 24.4, pull request 151 (main f1df1f5): Catalog Health and AI Search tables now follow the date pill with server loaders. PM26 close-out (12 Nov 2026): Worker 26.7, pull request 185 (merged 12 Nov 2026): server CSV added for the Action Items fix list, the prompt list and Findability listings, completing the views audited by workers 26.1 to 26.3.
- **Open decision:** None. Decided by Brian Magazu on 9 Nov 2026: CSV only for launch, built on the server from the same query as the screen, with the filter, sort, as-of time, and population sentence. Excel and a PDF of the view are LATER.

**X-11 CURRENT** · Launch

**Status source:** Explicit

- **Current:** A shown Walmart, Musician’s Friend, or extra-channel price opens its stored page, or says Not available\* when no page was stored. Estimate formulas are still closed.
- **Desired:** External findings link to the checked source. Estimates open inputs and formulas.
- **User value:** Nobody trusts a closed number.
- **Acceptance:** Every headline opportunity has a drill-down or is marked Not available\*.
- **Evidence:** Checked-page links desktop-verified 22 Oct 2026 on preview PR 45, commit 931cc3f, Worker 8.6, and approved by Brian Magazu. Formula trails remain blocked by R-06. 1 Dec 2026, approved by Brian Magazu (decisions 170, 171): every Priorities dollar opens its per-month trail (PR 319, Worker 33.18, main e6eefc1; a yearly line opens the line divided by 12, the Buy Box item its 30-day figure, an AI slice its slice a month; Escape closes the trail only). The map Opportunity card opens the same trail, and hover cards hold "Loading" until their inputs are complete, so no card shows an intermediate dollar (PR 320, Workers 33.19 and 33.20, main 46a6914). Verified signed in as the review account on both clients at 1280x720 and 1920x1080: audit inventory of every headline opportunity in PR 319; `npm test` 1,421 pass; extended e2e/headline-drilldowns.spec.ts passes 4 of 4 and fails on the pre-fix code.
- **Open decision:** None.

**X-25 CURRENT** · Launch

**Status source:** Explicit meeting

- **Current:** Partial coverage is easy to misread as complete.
- **Desired:** Partial figure → asterisk + tooltip (missing inputs, coverage, source, last check, effect). Absent inputs → “Not available\*”.
- **User value:** Incomplete data cannot pose as full intelligence.
- **Acceptance:** No silent mix of actual and modeled amounts.
- **Evidence:** Approved by Brian Magazu on 9 Nov 2026. Worker 23.1, pull request 148 (main c8561cb): a shared partial-figure helper and asterisk tooltip naming what is missing, the coverage, the source, the last check, and the effect; a map figure whose read failed reads Not available\* and names the read. REFINE until the stale-data trigger is built on the decided schedules and the views use the helper. Worker 24.4, pull request 151 (main f1df1f5): AI Search applies the stale-data limit of 6 days (AI_SEARCH_STALE_AFTER_DAYS in lib/ai-search/stale.ts). It is not yet on the map bubbles or Minimal. Workers 25.15, 25.18, 25.20, pull request 177 (main fa70cd6), approved 11 Nov 2026: the asterisk counts stale rows against Watson's recheck intervals on retail, Out of Stock, specs, A+, AI Readiness, map bubbles, Minimal, and Briefing; tooltips are one lead line plus the last check and stay inside the screen. Pull request 184, applied to production 11 Nov 2026 (migration 20261111222745): canvas_retail_listings has catalog_checked_at and canvas_listing_sales_loss_v2 has keepa_checked_at, for Fender and Ledlenser (decisions 68 and 73). Stays REFINE until the Splintered Listings and Out of Stock asterisks read them (worker 26.4). PR 194 (main 2347c6a), approved 16 Nov 2026: Splintered Listings and Out of Stock use the per-row check times from PR 184. Open: the Summary division table, to be removed (decision 94). The Summary division table was removed in PR 203 (main 4c6c0a6, decision 94), which closes the last open item.
- **Open decision:** None. Decided by Brian Magazu on 9 Nov 2026: a figure gets an asterisk when a filter narrows it, it covers part of its population, an input read failed, or its data is older than twice its normal check schedule. Normal schedules, for now: AI Search every 2 to 3 days; Buy Box, Keepa, and MAP prices daily; spec and Findability checks weekly.

**X-12 CURRENT** · Launch

**Status source:** Explicit

- **Current:** Findability shows Last checked beside the outcome heroes, before a box is opened. The time is the newest stored check among listings that were checked, in UTC. Unchecked listings do not set that time. When no checked listing has a time, the line reads Last checked Not available\*. Other tabs were not in this closeout.
- **Desired:** Findability shows last-checked even before a recheck schedule exists.
- **User value:** Stale reads are obvious.
- **Acceptance:** Findability shows last-checked even before schedule exists.
- **Evidence:** Brian Magazu approved the preview on 2 Nov 2026. Pull request 95, commit 2be6065, published on main at 424d572.
- **Open decision:** None.

**X-13 CURRENT** · Launch

**Status source:** Explicit

- **Current:** Null is not shown as zero in designed paths. One failed canvas read no longer blanks the map: each read settles on its own, and each figure that depends on a failed read reads Not available\* with the failed source named in its tooltip. A read that takes longer than 20 seconds counts as failed.
- **Desired:** Keep.
- **User value:** Missing is not failure-as-zero.
- **Acceptance:** Null ≠ 0 in client copy.
- **Evidence:** Happy path Verified. Failure path Verified: worker 21.2, pull request 118 (main 5c11d76), approved by Brian Magazu on 4 Nov 2026, with each read forced to fail in unit and browser tests. Workers 21.4 (pull request 121) and 21.3 (pull request 119) covered the retail and AI Readiness figures. The header's Data as of line still reads n/a on a failed freshness read.
- **Open decision:** None.

## 5.4 Desktop, access, security, governance

**X-14 CURRENT** · Launch

**Status source:** Explicit

- **Current:** Desktop web dashboard.
- **Desired:** Desktop remains the launch surface. Mobile LATER (X-06).
- **User value:** Executive meetings use a laptop or monitor.
- **Acceptance:** No mobile launch work.
- **Evidence:** Verified.
- **Open decision:** None.

**X-15 CURRENT** · Launch

**Status source:** Explicit

- **Current:** Login is required on the live dashboard (23 Nov 2026). Signed out, every dashboard link shows the Log in card; Skip Login and the guest Fender link are gone. Three roles: IntoFocus Staff (sees every client and picks one from a dropdown), Org Lead (sees their own brand and adds Org Users) and Org User (sees their own brand only). Downloads also need a login.
- **Desired:** Watson’s access plan: required auth before non-IntoFocus users. Not a deploy blocker for internal pilots.
- **User value:** Client data is not casually open.
- **Acceptance:** Unsigned access disabled for external client tenants.
- **Evidence:** Live on 23 Nov 2026. Roles: PR 263, applied to production 23 Nov by Brian Watson. Login screens, Manage users and invite flow: PR 265 (main a17b271), with the earlier login work from PR 200 and PR 249 folded in. Checked on the live site by signing in as staff, as a Fender Org Lead test login and as a Ledlenser Org User test login: each saw only what its role allows.
- **Open decision:** None.

**X-16 CURRENT** · Launch

**Status source:** Explicit

- **Current:** Fender and Ledlenser are separated in the database (23 Nov 2026). Each login reads only the brand its org is linked to; staff read every brand. Someone not signed in can read none of the 156 client tables and views (61 were open before). A link that names another brand sends the user back to their own. General site-type labels (facts about public websites, no client data) are readable by any signed-in user.
- **Desired:** Tenant partition before the first real client.
- **User value:** Client data stays isolated.
- **Acceptance:** No cross-tenant rows in browser-selectable views. Shared reference data (for example site-type labels) holds only facts about the public site, never anything drawn from another client's answers, listings or prompts. Every per-client list, count and export, staff screens included, filters to that client's own data. An automated test loads each client and checks that no other client's domains, ASINs or prompts appear (added by Brian Magazu, 12 Nov 2026, decision 84).
- **Evidence:** Verified single brand. On 4 Nov 2026 Brian Magazu confirmed Fender and Ledlenser are beta dashboards on real catalogs, not clients yet, so separation waits for the first real client and the dashboards stay open without a login. Hold lifted by Brian Magazu on 17 Nov 2026 (decision 105); Watson is building logins and separation, with shared tables and a client column. Built and live on 23 Nov 2026: client data lockdown PR 264 (main e09c037) and the set-aside history fix PR 267 (main 8389a26), both applied to production 23 Nov by Brian Watson; PR 249 landed through PR 264. Automated database test supabase/tests/client_isolation.test.sql signs in as staff, a Fender Lead, a Fender User, a removed member, a Ledlenser Lead, a user with no brand and a visitor, and checks every client table and view returns only the rows that login may see. The live site was checked as staff, a Fender Org Lead test login and a Ledlenser Org User test login: each saw only its own brand. Approved by Brian Magazu on 30 Nov 2026 on condition that, before the first client link, two tests are added: a browser test that loads each client's main pages, a staff client switch and the exports and finds no other client's domains, ASINs or prompts; and a test that an Org Lead cannot list or invite another org's users. 1 Dec 2026, Brian Magazu approved CURRENT: both tests are in (PR 303, Watson, main 5ed6590). Run 30 Nov 2026 against the production database, four isolation tests pass: a Fender Org User sees only Fender on every page, dashboard spoke and download (Ledlenser refused with 403); a Ledlenser Org User sees only Ledlenser; IntoFocus Staff sweeps Fender, then Ledlenser, then switches back to each; a Fender Org Lead cannot read or insert Ledlenser membership rows, and a forged invite into Ledlenser is refused. The tests also fixed a redirect loop on a refused `?client=` link and Battery Builder fetching Fender's prompt list on Ledlenser. Related: PR 311 (main eb03b52, merged 1 Dec 2026) means the browser receives only the viewer's own client settings (staff all, a client login its own, signed out none). Still open: PR 314 (client names written into page code).
- **Open decision:** None.

**X-17 CURRENT** · Launch

**Status source:** Explicit

- **Current:** No IntoFocus fees in the client portal.
- **Desired:** Keep. Internal commercial notes never appear in evidence drill-downs.
- **User value:** The portal is not a pricing discussion.
- **Acceptance:** No fee, retainer, or fee-multiple fields in client views or exports.
- **Evidence:** Verified absent on opened tabs Oct 20.
- **Open decision:** None.

**X-18 CURRENT** · Launch

**Status source:** Explicit

- **Current:** Some labels still paraphrased or unclear.
- **Desired:** Canonical phrases designated by Brian are not paraphrased by assistants.
- **User value:** The room hears one name.
- **Acceptance:** Rename pass follows Brian’s confirmed list; unclear headings get self-explanatory names.
- **Evidence:** Approved by Brian Magazu on 9 Nov 2026. Worker 23.1, pull request 148 (main c8561cb): the map reads Splintered Listings, the Roadmap bubble and breadcrumb read Roadmap, and its tab reads 30-60-90 Days. REFINE until each view's panels use the decided names. Worker 24.3 (PR 152, main ca22e8a) and worker 24.4 (PR 151, main f1df1f5): Catalog Health and AI Search panel names follow the decided list; other views to follow. Workers 27.13, 28.4, 28.7 (PR 208, main 97e006e), approved 17 Nov 2026 (decisions 102, 104): canonical figure names in exact title case on every tile, table and CSV header, tooltip and the deck, for Fender and Ledlenser; unclear headings renamed.
- **Open decision:** None. Decided by Brian Magazu on 9 Nov 2026: Unbranded SOV becomes Unbranded Discovery; Splintered bundles becomes Splintered Listings everywhere, since splintering may apply to more than bundles for other clients; the MAP tab becomes MAP Leakage; Brand Consideration becomes Branded Consideration; the roadmap is Roadmap and its tab is 30-60-90 Days; a radar label reads like Yamaha leads Acoustics. Nothing else is renamed. Client copy follows the brand book voice: no contractions, emojis, or em dashes; buttons are a verb plus an object.

**X-19 CURRENT** · Launch

**Status source:** Explicit meeting (was DECISION)

- **Current:** Primary client copy says Buy Box. The dotted tooltip begins “Amazon also calls it the Featured Offer.” Internal columns such as featured_offer_state are unchanged.
- **Desired:** Use Buy Box in primary copy. Tooltip: Amazon also calls it the Featured Offer.
- **User value:** Clients are not asked to translate the same button.
- **Acceptance:** No primary client headline says only Featured Offer.
- **Evidence:** Desktop-verified 21 Oct 2026 on local production build commit 1fdbfc0 (PR 43). The glossary keeps a secondary Featured Offer alias. It is not a primary headline.
- **Open decision:** None.

**X-26 CURRENT** · Launch

**Status source:** Explicit meeting

- **Current:** Header title: IntoFocus AI Commerce Control. The version label is 23.1.
- **Desired:** Product title: “IntoFocus AI Commerce Control” plus the documentation version (current label 23.1). The label updates when a pull request merges to main. The version label shows to IntoFocus staff only (decision 183).
- **User value:** Operators know which agent build they are looking at.
- **Acceptance:** The header reads IntoFocus AI Commerce Control; IntoFocus staff see the version label, matching the documentation version; client users and signed-out viewers see no label and no gap.
- **Evidence:** Approved by Brian Magazu on 29 Oct 2026. Pull request 78, commits d2cb887 and 43d7b59. Published on main at 2cb2a5a. The version label was 17.5 on commit de85d24, published on main at 27c0109. The version label was 17.9 on commit 29441ce, published on main at d91bffa, then 18.4 on commit 193ca85 and 18.8 on commit de5be2b. The version label is 20.1 on worker 20.1, pull request 105, commits 4ae1cce and a51c107, approved by Brian Magazu on 3 Nov 2026. The version label is 20.9 on worker 20.1, pull request 116, commit 9cb465f, approved with the batch. The version label is 21.8 on worker 21.2, pull request 136, approved with the batch. The version label is 23.1 on worker 23.1, pull request 150, approved with the closeout on 9 Nov 2026. Workers 34.5 and 34.7, PR 325 (main 506e2f9), merged 1 Dec 2026: the label shows to IntoFocus staff only; the staff check belongs to the signed-in session and resets on sign-in and sign-out (isolation logins show no label and no Build prompts). Renamed to IntoFocus AI Commerce Control, Brian Magazu, 7 Dec 2026 (decision 211).
- **Open decision:** None.

**X-29 CURRENT** · Launch

**Status source:** Explicit meeting

- **Current:** A Security page at /dashboard/security, linked from the user menu, lists what is in place now (no secret keys ship in the browser bundle; IntoFocus internal notes never appear in evidence views), what is planned (separating client data by brand; this line is out of date, because brand separation has been live since 23 Nov 2026, X-16, and the page copy has not been updated yet), and what is not decided (single sign-on, audit export, data-processing agreement wording).
- **Desired:** Publish a client-data security protocol that lists only real constraints and open controls, and never mentions IntoFocus fees or commercial terms. Ryan and Brian Watson review it before launch.
- **User value:** Sales and clients can see the baseline.
- **Acceptance:** Protocol lists only real constraints + open controls.
- **Evidence:** Approved for now by Brian Magazu on 4 Nov 2026; it needs Ryan and Brian Watson's review before launch. Worker 21.7, pull request 124 (main 617ef7b). Two draft lines were left off because checks showed they were not true: Fender data is in the public browser files, and two set-aside views accepted writes from the public key. Brian Watson applied the grant fix on 4 Nov 2026 (pull request 125). CURRENT 7 Dec 2026 (Brian Magazu approved in DM): Ryan Moore reviewed and reworded the page (PR 363, merged into PR 337); Brian Watson reviewed; PR 337 merged. The page lists only controls in place: access control, data isolation and architecture, verification and testing.
- **Open decision:** None. Decided 4 Nov 2026: list only real constraints, mark single sign-on, audit export, and agreement wording as not decided, and say nothing about fees.

**X-20 CURRENT** · Operating

**Status source:** Explicit meeting

- **Current:** Tracker kept in sync with FDD/TDD updates.
- **Desired:** Project Manager agents own the current FDD, TDD, and supporting Sheets. They read them before delegating and update affected sections after verified work. They distinguish proposed, approved, implemented, and verified. Each document keeps a change log with date, change, reason, and task/PR/commit. At the beginning of every affected FDD/TDD update, set a plain-text first line: “Documentation version: \<approved PM/Worker version\>” (example: Documentation version 8.7 for work approved by Project Manager 8 from Worker 8.7). Project Manager N's workers are N.1, N.2, N.3 in delegation order. The documentation version is that worker label. PM7 ended at 7.5. The approved documentation line is 16.4, covering workers 16.1 through 16.4. The prior lines are 15.3, covering the Out of Stock tab (R-17) from commit 95ed0de, 15.2, covering worker 15.2, 14.4, covering workers 13.1 through 14.4, 12.8, covering workers 12.1 through 12.8, 11.7, covering workers 11.5 through 11.7, 11.4, covering workers 11.1 through 11.4, and 10.5, covering workers 9.1 through 10.5. Do not continue 7.x after 7.5, and do not continue another Project Manager's sequence. Increment that visible line on every approved update. Google history remains for recovery; restoring a whole file requires approval. Named Google versions are optional, not required. Flag Git only if documentation must follow code branches.
- **User value:** Documentation stays the source of truth.
- **Acceptance:** Every affected update changes the first-line documentation version and adds a change-log row. The version matches the approved PM/Worker release label when one exists.
- **Evidence:** Documentation version 16.4 records workers 16.1 through 16.4, approved by Brian Magazu on 28 Oct 2026 on pull request 76 and published on main at 677f077. Documentation version 15.3 records the Out of Stock tab (R-17) from commit 95ed0de, at Brian Magazu's request on 28 Oct 2026. There is no worker label on that commit. Documentation version 12.8 records workers 12.1 through 12.8, approved by Brian Magazu on 27 Oct 2026. Documentation version 15.2 records worker 15.2, approved by Brian Magazu on 28 Oct 2026 on pull request 72. Documentation version 14.4 records workers 13.1 through 14.4, approved by Brian Magazu on 28 Oct 2026 on pull request 71. Workers 11.5 through 11.7 remain the prior line. Named Google versions remain optional. Confirmed done in Build by Marc Savy on 2026-10-28. From 9 Nov 2026, Project Manager agents follow How to run the work in docs/pm-handoff.md: one planning message, each view built to its final form in one pull request, an Auditor on GPT-5.6 Sol High before Brian Magazu reviews, then the closeout. Brian's decisions for the PM23 build are in docs/pm23-decisions.md (pull request 147, main 026f3be). 3 Dec 2026: CURRENT (Brian Magazu, decision 189). The FDD and TDD live in the repo since 10 Nov 2026, with the register script, both change logs and the version line (34.15); a unit test holds the header badge to the FDD and TDD version lines. PR 338 brought the TDD back in line with the register; at Brian Magazu's request ([Slack](https://intofocusai.slack.com/archives/C0BVA02U8PK/p1796316339520949?thread_ts=1796311140.700149&cid=C0BVA02U8PK), item 6) scripts/documentation-version.test.ts now also fails when the TDD's Version or Companion field, or the FDD's Version field, differs from the FDD's first-line version.
- **Open decision:** None.

**X-06 LATER** · After launch

**Status source:** Explicit

- **Current:** Desktop web page.
- **Desired:** Fullscreen/native app and mobile deferred.
- **User value:** Launch does not wait on a new shell.
- **Acceptance:** No mobile/native in launch build.
- **Evidence:** Verified absent.
- **Open decision:** None.

**X-30 LATER** · After launch

**Status source:** Meeting (high priority). Split into one row per store by Brian Magazu, 3 Dec 2026 (decision 196).

- **Current:** Catalog Health is Amazon-centered: listings, Buy Box, stock, specs, A+ content and missed sales come from Amazon data (Keepa, SmartScout). Other stores appear only as MAP price checks (R-10 retailer rows, such as Walmart and Musician's Friend).
- **Desired:** Every store a brand sells through is measured the way Amazon is, where the data allows: listed or not, specs filled, rich content (the A+ equivalent), in stock, price against MAP, who sells it, and the sales the brand misses. Each store is its own row: X-37 Shopify (the brand's own store), X-38 Google Shopping, X-39 TikTok Shop. Other stores get a row when the team asks. First approach, to put to the team for feedback: no new map bubble. Catalog Health covers all stores, with a store switch (Amazon, brand store, Google, TikTok) on the tabs where a measure exists, and Not available* where it does not. One new tab, "Where you're sold", lists products against stores: listed, price against MAP, in stock, and who sells it. A new store feeds MAP as one more retailer row (R-10).
- **User value:** The client sees its whole shelf, not only Amazon, and where sales are lost on each store.
- **Acceptance:** Set per store row. Every store figure names its source and last check, with N of M. No client name in code (X-35).
- **Evidence:** Not live. Brian Magazu, 3 Dec 2026: one LATER row per store; Shopify is likely first; the store switch and the "Where you're sold" tab are the first approach. The scope is the store side. Michaelene Cadiz has been asked whether she also means visibility inside each platform's own AI search.
- **Open decision:** Anything Michaelene Cadiz wants beyond the store side. The order of stores after Shopify.

**X-37 LATER** · After launch

**Status source:** Brian Magazu, 3 Dec 2026 (decision 196); Marc Savy's Shopify connector plan, 3 Dec 2026.

- **Current:** The brand's own site is checked page by page (Findability, Brand-Site Specs). No Shopify data is read. Dollar estimates use a public placeholder for the brand's sales (H-09).
- **Desired:** With the client's permission, IntoFocus reads the brand's Shopify store through Shopify's API. Marc Savy's plan: a private, unlisted Shopify app. The account expert sends an install link, and the client approves read-only access to orders, products and inventory. Order history loads once, then stays current through Shopify's change notifications and a nightly check. Uninstalling stops the sync and deletes the access token. Uses: the brand store in Catalog Health (X-30: listed, specs, rich content, in stock, price); the brand's real sales in place of the placeholder for dollar estimates (H-09; formulas approved under decision 111); the sales stage of fix results (ST-10); the split of sales on and off Amazon.
- **User value:** Estimates and results rest on the brand's own sales, and the brand's own store is checked the way Amazon is.
- **Acceptance:** An install gives read-only access and nothing more. One client's store data is never visible to another client; Brian Watson signs off tenant isolation and token storage. Uninstalling stops the sync and deletes the token. Ledlenser's store is the test store. No client name in code (X-35).
- **Evidence:** Not built. Marc Savy, 3 Dec 2026: "Shopify Connector: Build Plan and Schema" (https://claude.ai/artifact/LpK5SThXbxgqDHVjC7MQgT). Brian Magazu, 3 Dec 2026: access needs only the client's permission, so Ledlenser's store should be available for testing; Fender's only if Fender becomes a client.
- **Open decision:** Who builds it (Marc Savy with Claude, or another owner). Whether to start Shopify's app setup and access request now, since Shopify's review time is outside IntoFocus's control. Decided (decision 198): stored orders keep amounts, dates and products only, no customer details.

**X-38 LATER** · After launch

**Status source:** Brian Magazu, 3 Dec 2026 (decision 196).

- **Current:** No Google Shopping data. Google appears only as an AI engine in AI Search.
- **Desired:** For each listing, what Google Shopping shows: whether the product appears, which sellers offer it, at what price against MAP, whether it is in stock, and its rating. Store-side checks like Amazon's where Google exposes them, and missed sales where Brian approves a formula. Sources to compare first: paid shopping-data services, the search-data services already in Toolbelt, and the client's Google Merchant Center with its permission.
- **User value:** The client sees its shelf on Google Shopping, which AI assistants draw on.
- **Acceptance:** Brian approves a source survey with costs (Ryan Moore) and a sample for both clients before any collector is built. Every figure names its source and last check.
- **Evidence:** Not built. Brian Magazu, 3 Dec 2026: start by finding which services to buy; paid services are acceptable, as Keepa and SmartScout already are.
- **Open decision:** Which source. Who builds the collector (Brian Watson or Toolbelt).

**X-39 LATER** · After launch

**Status source:** Brian Magazu, 3 Dec 2026 (decision 196).

- **Current:** No TikTok Shop data.
- **Desired:** For brands that sell on TikTok Shop: listed or not, price against MAP, in stock, who sells it, and store-side checks like Amazon's where TikTok exposes them. Sources to compare first: the brand's TikTok Shop seller account with its permission, and paid third-party services.
- **User value:** Brands that sell on TikTok Shop see that shelf beside Amazon's.
- **Acceptance:** Brian approves a source survey with costs (Ryan Moore) and a sample before any collector is built. The row applies only to clients that sell on TikTok Shop.
- **Evidence:** Not built. Brian Magazu, 3 Dec 2026: start by finding which services to buy. Survey: docs/store-data-services-survey.md (PR 346). Brian's own search, 3 Dec 2026: Fender guitars are on TikTok Shop through retailers (Fender is partner-led and likely does not sell there directly); Ledlenser was not found.
- **Open decision:** Which source. Third-party retailer listings are what Fender's view would measure.
