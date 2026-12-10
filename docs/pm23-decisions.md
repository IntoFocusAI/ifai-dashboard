# Brian Magazu's decisions for the PM23 build (9 Nov 2026)

These are the rules for the views built under PM23. The FDD wins where it
already says something; these fill the gaps. They go into the FDD at the
closeout of each view. Open items are marked OPEN and are not built.

## Cross-dashboard (foundation)

1. Tables (new FDD row X-33). Every data table sorts on every column, has a
   filter or search, and downloads what is shown as CSV, with the filter,
   the sort, and the as-of time.
2. Export (X-10). CSV only for launch, built on the server from the same
   query as the screen, with the population sentence. Excel and a PDF of
   the view are LATER.
3. Type (X-27). Geist for all text: 400 for body, 600 for headlines and
   hero figures, never heavier than 600. Geist Mono only for eyebrows,
   labels, sources, and table numbers. Sizes stay on the dashboard scale
   of X-31 (10px floor, 12 to 13px sentences).
4. Partial figures (X-25). An asterisk when a filter narrows the figure,
   it covers part of its population, an input read failed, or its data is
   older than twice its normal check schedule. The tooltip names what is
   missing, the coverage, the source, the last check, and the effect.
   Normal check schedules (Brian, 9 Nov 2026, for now): AI Search every 2 to
   3 days (the Sun, Tue, Thu runs); Buy Box and Keepa daily; MAP prices
   daily; spec and Findability checks weekly.
5. Renames (X-18, D-03). One name per figure:
   - "Unbranded SOV" becomes "Unbranded Discovery".
   - "Splintered bundles" becomes "Splintered Listings" everywhere
     (splintered listings may apply to more than bundles for other clients).
   - The Catalog Health tab "MAP" becomes "MAP Leakage".
   - "Brand Consideration" becomes "Branded Consideration".
   - The roadmap is "Roadmap", and its tab is "30-60-90 Days" (where the
     user looks to understand activity over the coming quarter).
   - "Acoustics · Yamaha" style radar labels read "Yamaha leads Acoustics".
   Nothing else is renamed.
6. Satellite click (X-02). A satellite opens its tab.
7. Same figure, same number. Summary Briefing, the Roadmap, and Action
   Items use the map's population for AI figures (the published run plus
   its matching API run). The AI Search and Competitive Radar tabs follow
   the date pill.
23. Bubble pulse (X-24) is LATER.
25. Foundation review. Done: Brian approved the foundation alone and it
    merged first (PR 148, 9 Nov 2026). Views build on it.

## Brand book (docs/brand/IntoFocus_AI_Brand_Book_V2.pdf)

26. Colors. Page #070B14, cards #0B1220, hover #141E33. One accent, ice
    blue #A7D8F0. Text #F8FAFC, #AEB8C7, #8B95A7. Borders #64748B. The
    light theme uses the book's light colors.
27. Status colors. Oxblood #CC5B63 bad, Champagne #D4B66F okay, Pine
    #6AB792 good, each with a mark (x, dash, check) and a word. Status
    colors only on data; never on buttons, links, or tabs. Pies and charts
    use ice blue for the measured slice and gray for the rest, at most two
    blue series. Status words: Poor, Fair, Good wherever a figure has no
    word of its own; the FDD's own words stay where they exist (for example
    On track, Tied, Behind on Category Battlecards).
28. Map effects. A flat map in brand style: rings, no glows, halos, or
    moving dots.
29. Voice. Client copy has no contractions, emojis, or em dashes, and none
    of: premium, luxury, best-in-class, delve, seamless, unlock,
    game-changer. Buttons are verb plus object.
30. The brand book is a standard below the FDD. A conflict goes to Brian.

## Summary

8. Score targets (H-07). 70 for AI Consensus, AI Foundation, and AI
   Commerce, shown as "41 vs target 70". H-07 stays REFINE until AI
   Actuation exists.

## Catalog Health

9. Seller model (R-02). The seller-type label is final for launch.
10. MAP exposure (R-09). Build violations N of M, price gap, estimated
    monthly units (SmartScout), and discounted retail value (gap times
    units), labeled analyst estimate, never "lost revenue". Duration waits
    for Brian Watson's MAP history.
11. Upload (R-16) is LATER.
12. Per-client seller list (R-19) waits for the first real Partner-led
    client, with X-16.

## AI Search Visibility

13. Fact checks (A-05). Every engine choice, All included, counts the
    rotating catalog questions, and leads with "N of M catalog products
    checked". Only ChatGPT, Gemini, and Perplexity ask the rotating
    questions; the tooltip says which engines a figure covers.
14. Prompt history (A-08). Approved: one additive read for the prompt edit
    history, applied by the FenderTest agent. Ledlenser's prompt list stays
    read-only.

## AI Readiness

15. Required specs (D-05). Fender uses the guitar and instrument list;
    Ledlenser uses the lighting fields Brian Watson loaded. Both stay marked
    placeholder, and Amazon Specs names the list it used.
16. A+ content (D-06). OPEN. Sales data exists (SmartScout revenue per
    listing). What is missing is the lift: how much more a listing sells
    with A+ than without, which is an assumption, not data. PM23
    recommended: close D-06 on the content shares and move the A+ dollar
    figure to LATER. Fender: 345 listings with A+, 574 without.

## Competitive Radar

17. Story pack (C-01). OPEN. PM23's reading: a deck an IntoFocus seller
    or the client's sponsor takes into a meeting, built from live data, in
    the brand book's dark sales-deck style, about six slides: where the
    brand stands against top rivals; where it loses (categories, engines,
    rivals); why (Buy Box, MAP, splintered listings, official pages,
    specs); two or three captured AI answers with platform and date; the
    sites AI cites most; the 30-60-90 plan. PM22's version only repeated
    the Briefing on a page. Questions for Brian: is the audience a prospect
    or a client sponsor, and is it needed for launch? PM23 recommended
    building it last, after the Roadmap rules.

## Action Items and Roadmap

18. Client-editable assumptions (N-03) are LATER.
20. The Roadmap stays, with one tab, "30-60-90 Days". A Progress tab is
    LATER.
21. How the plan is built (S-02), and what Action Items recommends beyond
    the five findings. OPEN. Brian asked for recommendations drawn from
    intelligence that is not a hero figure (for example, cited community
    sites and publications) and for questions to set those rules. Fender,
    Nov 8, of 201 shopping answers with sources: Guitar World 96 (48%),
    Guitar Player 48 (24%), fender.com 44 (22%), MusicRadar 31, Guitar
    Center 30, Reddit 27 (13%). Ledlenser, Nov 6: 1Lumen 10%, CleverHiker
    9%, GearJunkie and REI 8%, Olight (competitor) 6%. Questions sent at
    12:00 PM ET, each with PM23's recommendation:
    a. Site types: brand-owned, retailer, publication or review, community
       or forum, video, competitor brand, reference, other. Kept as data
       (an additive table, needs approval); unlisted sites read Unclassified.
    b. Consistently: cited in at least 10% of shopping answers with sources,
       in at least 2 of the last 3 published runs.
    c. Action per type (Brian approves wording): publication, PR and review
       outreach into buying guides; community, a plan to keep the brand's
       presence accurate; retailer, listings match brand facts; video,
       creator outreach; competitor site, comparison content on the brand
       site; reference, correct the entry; brand-owned cited rarely,
       official-page work.
    d. Other signals as actions, where the client has the figure: rival-led
       categories, weakest engine, fact-check contradictions, products with
       no official page, missing specs, out-of-stock listings.
    e. Wording: the stored fact, then the action, no promised result; the
       evidence opens the cited links.
    f. Ranking: the ecommerce fixes keep their order; source and competitor
       actions follow, by share of answers affected.
    g. Phases: Days 1 to 30 listing fixes; 31 to 60 catalog and site
       content; 61 to 90 outreach programs.
    h. Refresh with each published run; an action leaves when its trigger
       drops below the threshold or it is Done or Set aside.
    i. AI Actuation: a Done PR or community action with name, evidence
       link, and date counts toward SC-03 in principle, built after launch.
    j. Each source action names the categories where that site is cited most.
22. Owner sentence (S-04): "IntoFocus's recommended plan for {brand}".

## Minimal

19. Ask IntoFocus (N-09) and Deep dive are LATER. X-21 closes.

## Auditor

24. Every Auditor runs on GPT-5.6 Sol High. Until an OpenAI option is
    connected in Claude Code, Auditors run on Fable (Brian, 9 Nov 2026).
    See docs/auditor-brief.md.

## How the work runs (Brian, 9 Nov 2026, evening)

31. PM24. PM23 paused after worker 23.1, when the build moved from Cursor
    to Claude Code. The Project Manager is now PM24 and the remaining
    workers are 24.2 to 24.7 (briefs in docs/pm24-worker-briefs.md). Work
    already merged keeps its PM23 and 23.1 labels. These decisions keep
    their numbers and this file keeps its name.
32. Batch mode. Several view workers run at once. Brian gets one combined
    review per batch. The docs close out once per batch, with one
    header-label pull request per closeout. Detail: "Batch mode" in
    docs/pm-handoff.md.
33. Worker branches. Each worker pushes only to its own branch,
    `worker/<number>-<short-name>` (for example `worker/24.4-ai-search`),
    and opens one pull request to main.
34. PM24 test. The first batch is two views, 24.4 AI Search and 24.3
    Catalog Health. It runs with no audit. Decision 24 applies again when
    Brian says so.
35. Brian's answers (9 Nov 2026, evening):
    - Item 21 (Roadmap and Action Items rules a to j): approved for now,
      as written, to see how they play out in use. Worker 24.7 may build
      on them. Expect changes after his review.
    - Item 17 (C-01 story pack): the audience is both a prospect and a
      client sponsor. The idea: once a potential client's data is in the
      dashboard, pull its key findings into a sales-pitch view, with
      formatting guidance from Presentation-Assistant on Toolbelt. Earlier
      attempts were poor. It is not needed before launch.
    - Item 16 (D-06 A+ dollar figure): no A+ dollar figure for now. D-06
      closes on the content shares. The lift assumptions (how much more a
      listing sells with A+) must be worked out later and be defensible:
      they are essential to the value of combining ecommerce and AEO
      insight. Tracked with the parked dollar formulas.
    - Workers stay on the PM's model for now.
    - When a database change needs his approval, explain it in plain
      language.
    - He may miss a request in a long message, or answer out of order.
      Keep a short list of what is still waiting on him and remind him
      after a while, each with a terse, plain-language explanation.

## PM24 test batch (Brian, 10 Nov 2026)

36. Ledlenser AI Search questions use the roles stored with its own
    question set (ledlenser.ai_prompts.analytical_intent). Its map bubble
    moved from 12.3% to 1.4% on the 7 Nov run.
37. AI Search data is stale after 6 days (AI_SEARCH_STALE_AFTER_DAYS in
    lib/ai-search/stale.ts). Approved by no objection.
38. MAP discounted retail value is Amazon's price gap times Amazon's unit
    estimates. Approved by no objection.
39. Netlify's secrets scan is off in netlify.toml. The read-only function
    public.ai_prompt_edits_list was applied to production with his
    approval (migration 20261109233000_ai_prompt_edits_list.sql, PR 151).
    PRs 151 and 152 approved and merged.
40. PM24-2, option A: the Competitive Radar map bubble reads the same rows
    as the Category Battlecards tab (the date-pill window) with the tab's
    category-lead function, so the two cannot disagree. Fender now reads
    "Taylor leads Acoustics". This bubble only; every other bubble stays on
    the published run plus its matching API run. PR 158.
41. The Radar bubble's longer load (about 32 s for Fender on the preview,
    16 s for Ledlenser, showing "Loading run" until then) is accepted for
    now. Speeding up the AI Search reads is a follow-up.
42. PM24-3 correction: the Product Fact Checks lead is one row: catalog
    figure, accuracy, then the question, its sentence and the
    contradictions badge. No lower box. PR 158.
43. Workers run in parallel when they do not edit the same files.
    Failing e2e tests: one cleanup worker clears them (option B, 24.9).

## PM25 (Brian, 10 Nov 2026)

44. Decision 21 (Roadmap and Action Items rules a to j) stands as written
    for worker 24.7.
45. D-06 is CURRENT, closed on the content shares. No A+ dollar figure for
    now.
46. X-15, X-16, and R-19 stay in launch scope but are held until the rest
    of the launch build is complete; they add steps that slow development.
47. lint:brand: the components/sdk flags are not fixed. Those pages are not
    linked from any route.
48. AI Search read performance: waiting on Brian Watson's diagnosis. A
    read-only log review by a worker (option 2) only if he asks for it.
49. Go ahead on the parallel batch 24.5 AI Readiness, 24.2 Summary, and
    24.6 Competitive Radar.
50. X-31: nothing on the client dashboard is smaller than 11px (was 10px).
51. No "placeholder" label ships at launch. The required-spec lists (D-05)
    need a rule that works for 20 or more future clients; Brian decides it
    later. R-19 versus the R-18 placeholder seller list and the C-01 deck
    are also open; the deck needs values we can defend.
52. Catalog Health's AI Commerce card shows "vs target 70", as Summary does.
53. Ledlenser's "Work_lights" reads "Work lights" everywhere, the map
    bubble included.
54. PRs 165, 166, and 167 approved and merged on 11 Nov 2026. The
    Competitor Wins hero keeps the status color and word (approved as
    built). Follow-ups: Engine Comparison puts engine names on the bar
    rows; MAP Leakage puts the per-retailer list to the right of the
    Discounted retail value card.
55. 21a site types: an AI job classifies each cited site from its page and
    stores type and confidence; staff overrides win; confidence under 0.7
    goes to a staff-only Needs review list; "other" reads Unclassified; no
    staff override screen before launch. Table applied to production 11 Nov
    (PR 174, migration site_types); Toolbelt job "Site type classifier
    (IntoFocus dashboard, decision 21a)" runs daily, up to 100 sites,
    skipping subdomains whose main domain is classified.
56. 21c own product pages: urgent when any brand-controlled factor (brand-
    site page found, completeness when found, machine-readable specs, Amazon
    attribute completeness, A+) is red or yellow; low priority in Days 61 to
    90 when all are green but the brand site is cited in under 30% of
    shopping answers; none when all green and cited 30% or more.
57. 21d always a focus: weakest engine ("{Brand} is named in N of M answers
    on {engine}, the lowest of the engines checked.", Days 31 to 60), the 5
    weakest questions, and the cited sites rising or falling fastest over 3
    runs. Guardrails: a gap of 10 points or more, and at least 30 answers.
58. The plan rolls: always a current 90 days, re-dated each refresh, with a
    client-chosen focus that can shift between segments.
59. Map bubbles: hero figure plus a 1 to 2 word label; status words only on
    the tabs (option B). Rail figures stay as they are.
60. Competitor Wins color is the inverse of the unbranded rule: red above
    70%, amber 35% to 70%, green below 35%, on the satellite and the tab.
61. The Roadmap bubble is static for every client: title Roadmap, then
    30-60-90 in the muted label grey.
62. Retail stale asterisk uses Watson's recheck intervals (11 Nov), counted
    per row: Buy Box, Amazon MAP, Splintered Listings 1 day; Walmart 1 day
    (Ledlenser 2); Musician's Friend 3 days; SmartScout units, Amazon specs,
    A+ 7 days. Stale is twice the interval. Findability counts rows checked
    in the last 14 days.
63. Refer to Brian Watson as "Watson" and Brian Magazu as "Brian" in all
    messages, docs, and briefs.
64. PRs 169, 170, 171, 172, and 174 approved and merged on 11 Nov 2026.
65. 21d figures count answers over the last 30 days ending on the published
    run, never one run. The 30-answer floor applies to the window. Defaults:
    "10 citations" means 10 answers citing the site; both 30-day windows
    need 30 answers with sources; an engine is named only when two or more
    pass the floor.
66. Two tiers: the weakest engine and weakest questions always show once
    they pass the floor. A gap of 10 points or more is a priority (Days 31
    to 60); under 10 is a Watch line ranked last (Days 61 to 90).
67. Moving sites: sites with 3% or more of shopping answers and 10 or more
    citations; flagged on a 10% relative change against the previous 30
    days. Brand-owned and Unclassified sites are left out.
68. Freshness on every view: each canvas view should expose a per-row check
    time for every source it uses, built into the tenant-split redesign.
    Asked of Watson 11 Nov, with three gaps: catalog.extracted_at on
    canvas_retail_listings, keepa_daily.day, and the anon read of
    canvas_listing_channel_price.
69. Topic focus is set by IntoFocus staff per client (roadmapFocusCategory
    in lib/client/active-client.ts); no client control.
70. Out of Stock wording: "N of M out-of-stock listings have no sales
    estimate yet, so they are left out of the total." Parked with the
    dollar formulas: whether listings SmartScout reports as zero sales
    should count as $0 rather than awaiting inputs.
71. AI Actuation (SC-03, after launch): IntoFocus staff confirm the client
    has an active, scheduled strategy for its most-cited sites; the moving
    sites list feeds it.
72. PRs 176, 177, and 178 approved and merged on 11 Nov 2026. PM25 hands off
    to PM26 after this closeout.
73. Watson, 11 Nov: canvas_listing_channel_price is empty for both clients
    (built for Sweetwater and Reverb, never checked); Walmart and Musician's
    Friend prices come from canvas_retail_listings, which stays correct.
    Open for Brian: retire the "Other retailers" read. Watson's freshness
    proposal for X-16: every canvas view exposes <source>_checked_at
    columns (keepa_, catalog_, featured_offer_, wmt_, mf_, smartscout_,
    spec_, content_, findability_), present from the start in each new
    client schema. Accepted by Brian on 11 Nov 2026. Retiring "Other
    retailers" is left for PM26 to raise.

74. D-05 required specs: interim rule is the top 10 fields by fill rate per
    category (PR 180). Replaced by Amazon field lists per product type,
    built from competitor listings (30% rule) and reviewed by Brian before
    they count (PR 186). Identifiers are not required fields. A weekly
    scrape of the clients' own listings (about $3.25 a month) is approved
    so every field can be judged; brightness and max lumens count as one.
75. C-01 deck outline approved (11 Nov); the deck merged 12 Nov (PR 187).
76. Go-ahead for workers 26.1 to 26.4 (11 Nov).
77. SC-03 Actuation: manual factors need an IntoFocus owner and a 90-day
    expiry; Slack reminders at 30, 14 and 3 days; a staff due-soon list;
    points drop at expiry. Plan factors at most 40%, measured execution at
    least 60%; no double counting with Foundation or Commerce. "Owned
    answers" (brand pages cited in unbranded discovery) is an execution
    factor.
78. Clients never see "Awaiting confirmation"; a lapsed factor looks like
    one never in place.
79. Action Items, prompt and Findability CSVs approved (PR 185).
80. "N of M rows" shows on every table at all times.
81. A-07: no model-column hover text.
82. Retire the empty "Other retailers" screen read; keep its table until
    the R-15 plan (Watson) decides. Not built yet.
83. Every AI figure follows the date pill (default 30 days), the map
    included. Replaces decision 7 and the standing rule that the map shows
    the published run. Figures waiting on the window must still load
    fast: a pre-computed read (worker 26.13) is approved.
84. Separation: shared data holds only public facts; every per-client
    list, count and export filters to that client (X-16 Acceptance).
    Staff Sites to review list approved (A-11), with its two database
    functions.
85. Sites to review: client users never see the menu item; a forwarded
    link shows "This page is for IntoFocus staff".
86. Citation Ecosystem filters (worker 26.15): engine chips beside the
    presets, presets set the chips, any mix reads "Custom", labels say
    "(search)" or "(API)"; one question control "All shopping |
    Unbranded shopping | Branded shopping | Product fact checks | All
    answers". The owned-pages-in-unbranded figure stays where it is.
87. No tooltips on main map bubbles (12 Nov).
88. Old draft PRs 1, 26, 27, 35, 37, 39, 40, 44 closed (12 Nov).
89. One dashboard for every client (13 Nov). Every feature on Fender's
    dashboard also appears on Ledlenser's and any later client's. The only
    allowed differences are additive, such as columns for the retailers a
    client cares about. A feature missing for one client is a defect.
90. PR 195 decisions (13 Nov): Branded shopping means the branded headline
    questions only; the catalog products count takes no question-set
    asterisk; filters reset on reload for now; API engine chips stay while
    web search on API runs is tried (resolve before launch); a catalog
    count of 0 of M shows Not available*, computed from the data, never
    hard-coded, so a real API result shows when one exists. The Run Summary trend breaks only on
    shopping-question changes, like the asterisk; fact-check swaps are
    routine and do not break it.
91. PR 197 (16 Nov): AI Readiness "Amazon attribute completeness" uses
    the X-03 bands 98/95 like Catalog Governance "Specs complete"; map
    bubble and satellite figures carry the StatusMark glyph without the
    word; a tied radar card reads "Tied in <category>". The map header's
    "Data as of" tooltip becomes one plain line per data source.
92. Fact checks (16 Nov): Brian prefers rotating (randomized) fact checks,
    as Fender's catalog rotation does, over fixed fact-check questions, for
    every client. The question set is Brian's decision; Watson approves any
    database change it needs.
93. Category Battlecards (16 Nov): a category card shows only when its
    question group holds unbranded discovery questions, decided from the
    data for every client. "Brand" (Ledlenser) and "Squier" (Fender) drop
    off; their questions still count in branded consideration. The "Data
    as of" tooltip shows out-of-date sources in red with the x mark.
94. Summary -> Performance (16 Nov): the division table and its CSV are
    removed for every client (Splintered Listings by division is dropped,
    not moved). The weakest score card opens its breakdown by default.
    Scores by product category: not now. A collapsible line chart of the
    scores over time sits just below the score cards, with a toggle per
    score and the target of 70; scores are saved weekly per client.
    Brian approved the additive table and function for the weekly save.
95. "Data as of" tooltip lines (16 Nov): AI answers (search engines), AI
    answers (API engines), Amazon Buy Box and offers, Keepa sales history,
    Walmart, Musician's Friend (where a client has it), Amazon specs and A+,
    SmartScout sales estimates, and the client's website pages. Each line
    dates from its own collector.
96. SC-03 AI Actuation factors approved for launch (16 Nov; may be tuned
    later): P1 community response program 20% and P2 publication and
    reviewer outreach program 20% (planned); E1 owned answers 30%
    (measured), E2 community responses posted 15% and E3 placements earned
    15% (logged, staff-verified links and dates). E4 dropped: fact-check
    accuracy is already in Foundation. Brian approved the additive table
    for Actuation records. Build what does not need staff sign-in now.
97. SC-03 launch (16 Nov): Actuation counts 0 at launch; the scores-over-
    time chart marks the day scoring added Actuation ("Scoring now includes
    AI Actuation"). E1 counts only engines that returned at least one
    citation in the window, decided from the data, so API engines join
    when web search returns citations. E1 target waits on a check of the
    best competitors' own-site citation rates.
98. E1 target (16 Nov): 15%, capped at 30 points; revisit after a quarter.
    Benchmark (search engines, unbranded answers, Oct 17 to Nov 16): Fender
    own site 4.5%, best competitor Yamaha 7.1% overall and 13.6% in
    Acoustics; Ledlenser 2.2%, Olight 12.3% overall, Fenix 22.2% in
    Flashlights. Tooltip: "Owned answers. The share of AI answers to
    shopping questions that do not name a brand which cite at least one
    page on <Brand>'s own sites. Each answer counts once, however many
    <Brand> pages it cites. Only AI engines that cite sources are counted.
    Target: 15%, about what the strongest competitor brands reach in their
    best product category."
99. Prompts at launch (16 Nov): every client gets the same view-only
    Prompts list (search, N of M, CSV); no client can edit questions.
    Prompt building ("Build prompts", Watson's prompt-builder) is reached
    only through IntoFocus staff logins. Supersedes the 9 Nov A-08 split
    between Fender (editable) and Ledlenser (read-only).
100. D-05 field lists approved as recommended (16 Nov): competitor product
    types judged by title are accepted; white_brightness and
    light_output_maximum count as one field; beam distance stays off (under
    30%); variation fields (style_name, size) stay off; ELECTRIC_LIGHT and
    ELECTRIC_LANTERN get no list yet, so those listings read Not available*
    for specs complete. The "placeholder" label comes off the approved
    lists. PR 204 (SC-03 phase 1) merged.
101. SC-03 launch details (16 Nov): Actuation counts E1 (measured) from day
    one; P1, P2, E2 and E3 count 0 until staff record them. Expiry
    reminders at 30, 14 and 3 days post to Slack #operations (private).
102. X-18 casing and headings (16 Nov): the canonical figure names
    (Unbranded Discovery, Branded Consideration, MAP Leakage, Splintered
    Listings, Specs Complete, Buy Box Withheld) use exact title case
    everywhere: tiles, tables, CSV headers, tooltips, deck. Other text is
    sentence case. Headings: Portfolio at a glance; "What is changing what
    AI assistants recommend for <Brand>?"; Enterprise estimate: main
    drivers; Beginner category: gap to top rival; Strongest category for
    <Brand>; Cited links by type of site; Site and type. Catalog Governance
    keeps its name.
103. SC-03 reminders (16 to 17 Nov): E2 and E3 get lapse reminders when the
    newest verified item is 30, 14 and 3 days from leaving the score. They
    post to Slack #operations with no named owner; Brian and Watson own them
    for now. P1 and P2 reminders name the recorded IntoFocus owner. The job
    reuses the score_snapshot_writer login. Brian approved the additive
    sent-log migration (applied 17 Nov by PM28).
104. Copy fixes (17 Nov): the trend table drops its series column under
    Overall and calls it "AI engine" under By engine; Findability "Bundle"
    column with a plain tooltip; Confidence values are short (Same SKU, Same
    barcode, Same options, No ID match), and longer text lives only in
    tooltips, never in a table cell; a one-line Findability explanation sits
    under the tab pills. How-found meanings confirmed by Watson.
105. Client parity (17 Nov): every client gets the same views from one
    template; client differences come only from a settings record and the
    client's data, and a missing input reads Not available*, never another
    client's answer. Settings live in a repo file now and move to a database
    table with data separation. The decision 46 hold on X-15 and X-16 is
    lifted (Watson is building logins). Briefing, Opportunity and Revenue
    Estimates are generated from settings and data, with an optional short
    client note. Estimates not yet prepared read Not available* with
    "Analyst estimate not prepared yet for <Brand>" (an exception to the
    no-all-Not-available rule, for estimates only). Seller types are built
    when a signed client needs one. Database: shared tables with a client
    column (Watson and Brian agree).
106. Radar categories (17 Nov): category figures come from the categories
    of each client's own loaded questions (ideally tagged by Watson's
    question builder), not a fixed "beginner" category. A brand with no
    beginner questions shows no beginner figure.
107. D-05 headline (17 Nov): the approved field lists move into one database
    table shared by all clients (entries may name alternate Amazon field
    ids); the spec check records every field on each list; the headline
    Specs Complete and Amazon attribute completeness count against the
    lists, and product types without a list read Not available*. Watson owns
    it; D-05 stays REFINE until it lands.
108. Wording ownership (17 Nov): Brian owns all on-screen wording, including
    the PR 110 hover panels; Watson does not decide wording.
109. Map hover panels (17 Nov): PR 110 is closed; the panels are rebuilt
    after the parity build from the shared template. Each panel: one big
    figure with a status mark beside it (x Poor, dash Fair, check Good) and
    no status-word line; a short label; one sentence that does not repeat
    the figure; the small chart without key lines that repeat numbers.
    No "Opens <tab>" line; the panel click is enough. No run-time line; the
    date pill sets the period and the exact run time sits in a tooltip on
    the panel (decision 87 bans tooltips on main bubbles only). Numbers use
    thousands separators. The panels must fit a small laptop screen without
    a vertical scroll.
110. Notes of 17 Nov (Brian): the Briefing's first hero is AI Consensus
    Score; its lead section explains from real data how AI refers the brand
    and what the brand controls; Portfolio at a glance and its Buy Box card
    go (H-09). Roadmap gets export, set-aside, and phases balanced by effort
    and impact rather than by type (S-05). A check for listings filed under
    the wrong Amazon product type or category (D-12). One no-wasted-space
    layout rule for every tab at small laptop size (X-36, the layout pass,
    every tab with a gap). Brian wants Enterprise Potential and Opportunity
    on real inputs soon; the dollar-formula hold stays until he lifts it.
111. Dollar formulas unparked (17 Nov): a best-effort brand revenue estimate
    for as much recommended activity as possible. Be bold, not qualified:
    estimate from the most credible data where data is missing, cite
    sources, use ranges and say so. Catalog revenue beyond Amazon can be
    gathered at onboarding. Each formula opens to its inputs and is
    approved by Brian before it ships; weak ones can be cut later. D-12 is
    a launch item. Roadmap set-aside works like Action Items' (N-08).
112. Dollar estimates proposal approved as recommended (17 Nov, PR 224, all
    13 recommendations): retail sales per year; brand-level headlines; R-06
    priced on measured no-Buy-Box days; MAP beside the total; lift tables as
    starting assumptions; AI lines at 8% mid (2% to 20%) shown plainly;
    page, Actuation and Roadmap dollars are shares, never added; formulas
    replace the hand-entered Phase 1 and Enterprise figures; totals may mix
    revenue sources with the split in the trail; public revenue stands in
    as a labeled placeholder; mid with range, labeled analyst estimate; the
    miscategorized line waits for D-12. Upside must cover the whole catalog:
    listings without SmartScout sales are estimated (Keepa monthly-sold or
    sales rank; later the Amazon Solution Provider Portal), and until then
    Ledlenser may show its real figure with the n of m asterisk.
113. Parity details (17 Nov): differences that follow a client's settings
    are allowed and additive, not parity gaps: seller model (brand-led vs
    partner-led), retailers (e.g. a Musician's Friend column only where the
    settings list it), and industry columns keyed to a settings field, never
    to a client name. Code that names the client uses the settings or a brand
    helper (brandName()), never a hard-coded client. SmartScout listings with
    no reported sales count as "measured, no sales" ($0, covered).
114. Handoff State cap (17 Nov): 40 lines, up from 25. Link to plan docs
    instead of repeating them; each queue item names where to start and,
    if blocked, why and on whom.
115. Benchmarks (18 Nov, PR 234): use the most recent credible estimate,
    documented and cited. Brand-loss share high 45%; Amazon share of US
    e-commerce 35.7% (online share low 6.1%); AI share 3% / 8% / 20%;
    miscategorized lift 5 / 15 / 25% as Brian's own assumption.
    docs/benchmark-register.md ("the benchmark register") is canonical.
116. Enterprise Potential (18 Nov): ships on a labeled public-revenue
    placeholder (Fender $1B, Ledlenser $75M) and, from PR 246, includes the
    AI Search part (lines 8 and 9, light v1). Lines 10, 11, the source split
    and Roadmap dollars wait for full E5.
117. Briefing and estimate cards (18 Nov): AI Consensus Score, then Monthly
    potential lost brand revenue (Phase 1 / 12), then findings worst first;
    Brian may later name "always include" cards after Monthly. Ranges sit
    under the mid in N-of-M type. Scores read "45 /100" with "Target 70".
    Minimal view scores move to /100 with the X-22 hover rebuild.
118. Opportunity table keeps the "On measured sales" / "On estimated sales"
    columns. Where SmartScout reports zero but Amazon shows "bought in past
    month", Amazon's figure wins.
119. Action Items (18 Nov): an "Add A+ content to {n} listings." row; Buy
    Box in three rows (Review pricing / Check other causes / Watch earlier
    this year); "Amazon's reference price" is the one term, deck included;
    lower price elsewhere shown for every withheld listing. Two Actuation
    Confirm items (worth 20 points each) rank in the top 10.
120. Fact checks (18 Nov): unreviewed contradictions show as one normal-
    priority review task ("Review {n} AI answers that may contradict your
    product facts.") in Priorities, Action Items and the Roadmap; kept out
    of the deck until IntoFocus confirms them.
121. Brand-led sellers (18 Nov): any brand_led client's own seller ids
    (settings brand_seller_ids) count as the brand everywhere. River City
    Tools holds Ledlenser's exclusive US distribution and counts as
    Ledlenser's own store.
122. MAP (18 Nov): retailer lines read "{below} of {carried} listings
    below MAP". A "no MAP" client setting hides MAP views (queue item 3).
    Price erosion against list price is R-20 LATER. Collectors search every
    listing each pass; Watson is adding drop-off after 2 no-match passes
    and searching bundles (or not stamping them checked).
123. Roadmap breadth (18 Nov): build every recommendation in
    docs/roadmap-gap-audit.md over time; not all need to show in Action
    Items or 30-60-90 at once; lower-priority items can sit in later
    periods but stay in consideration.
124. Process (18 Nov): up to 5 workers at once. Database approvals stay as
    in AGENTS.md: Watson may make any database change; Brian approves
    additive changes only (PR 238 no longer changes this). Always give
    Brian bubble > tab paths.

## PM33 (Brian, 30 Nov 2026)

148. Dollar lift (30 Nov, PR 300): the 3 action items with the largest
    monthly estimate always sit in the Priorities top 10. The first 10 keep
    their normal order; each lifted item displaces the lowest-ranked item
    there that is not lifted.
149. Estimate display (30 Nov, PR 300): the middle figure shows on screen,
    labeled analyst estimate; the range goes in the figure's tooltip.
150. Half page (30 Nov, PR 310): a listing whose only brand-site match is a
    product-line page counts as half covered in the exact official pages
    estimate (family_page_credit 50%).
151. Ledlenser sales base (30 Nov, PR 310): $11M a year, a US share of its
    global figure (the middle of $7.5M to $15M). It keeps the asterisk. A
    global Ledlenser client may come later; the base is a settings change.
152. Fender sales base (30 Nov, PR 310): stays $1B. The tracked catalog is
    about a quarter of FMIC; the note is in the benchmark register. The
    $250M option is declined for now (LATER).
153. MAP list (30 Nov, PR 301): the stored MAP list is assumed current.
154. R-15 wording (30 Nov, PR 301): Next Step by selling model ("Lower
    Amazon to $1,399", "Ask {seller} to match $1,399", "Ask 3 sellers to
    match $1,399", "Ask the Amazon seller to match $1,399"). An Enforce MAP
    step when a same-product match is below the stored MAP; the brand's own
    store never gets it.
155. R-15 sellers (30 Nov, PR 301): no judgement of whether a seller is
    authorized; the unauthorized-seller asterisk is not built.
156. D-12 rule (30 Nov, PR 304): the client's catalog first, then the
    listing title, else no call. A wrong category is always Likely; a wrong
    product type is Likely or Possible by the cases in PR 304's rule table.
157. D-12 reversal (30 Nov, PR 304): a flagged listing stays judged on the
    field list for the type it is filed under, as Amazon judges it.
158. D-12 name and plan item (30 Nov, PR 304): the finding is named
    "Potentially Miscategorized"; one plan item, "Refile potentially
    miscategorized listings", built like the other listing fixes.
159. D-12 catalog peers (30 Nov, PR 304): "most" means more than half
    (5 or more listings in the catalog category). The rules file takes
    precedence over the peer comparison.
160. X-22 picks (30 Nov, PR 306): top action = the bubble's best item in the
    central ranking; opportunity = its largest monthly analyst-estimate
    middle figure (range in the panel tooltip); gap = worst status, then
    reach on the common base. A bubble with no dollar item keeps its own
    opportunity card.
161. A-02 wording (30 Nov): a missing model reads "Not available*" (decision
    of 16 Nov, PR 195); runs below target are marked Partial. PR 305 closed
    unmerged.
162. Set aside and done (30 Nov, PRs 302, 307): every to-do on Priorities
    and the Roadmap can be set aside or marked done, one shared record.
163. Map controls (30 Nov, PRs 308, 309): the zoom controls and the Guided
    tour button show only on the main map, not with a panel open.
164. ASIN links (30 Nov, Worker 33.16, in progress): every ASIN links to its
    Amazon page.
165. Watson's answers (30 Nov): D-09 blocked checks count as Unchecked; the
    bundles list is renamed "Bundles with no brand-site page"; sold out is
    not discontinued; the add list reads "Page exists but doesn't list this
    SKU"; R-09 leads with days below MAP in the last 30.
166. D-05 method (30 Nov): required fields are the customer-facing
    attributes Amazon requires or recommends for the listing's product
    type. Blocked on Amazon SP-API access (Marc owns the application).
167. X-16 approved (1 Dec 2026): PR 303, four isolation tests pass.
168. PR 311 merged (1 Dec 2026) after Brian's staff and single-client checks.
169. D-02 merged by Brian (1 Dec 2026) with chevrons on the four Findability lists (PR 313).
170. X-11 (1 Dec 2026): every headline dollar opens its trail, including the map cards.
171. Map hover cards hold until loaded (1 Dec 2026).
172. X-35 approved to start after PR 314 merges (1 Dec 2026).
173. A-04, A-06 and R-11 stay held, to be discussed with PM34 before any build (1 Dec 2026).
174. Priorities load speed is PM34's first build item (1 Dec 2026).
175. A-04 (1 Dec 2026): the canonical address moves from the inline grey line into the citation link's tooltip (Worker 34.2).
176. A-06 (1 Dec 2026): CURRENT with no build. Ranked share bars replace the pies; the IntoFocus-only checkboxes are dropped. Which sites count as owned comes from client settings.
177. R-11 (1 Dec 2026): CURRENT, on condition that every retailer price check saves and links the page it read. Tracked as new row R-21 (TARGET, Launch, Watson).
178. D-12 repeatable miscategorization method (1 Dec 2026): approved in principle (shelf check plus stored title read; docs/proposals/d12-repeatable-miscategorization.md, PR 326). The shelf check ships added to today's rule-file flags (no flag dropped or downgraded). The title read runs through Toolbelt as an agent job, with spend managed by Marc and Ryan (Apexti); Watson builds the listing read view, the stored-answer table and the fill job after his launch work. Rule files retire only when a pilot matches or beats them. A title read with no shelf is Possible; single-shelf wording "the product type or the Amazon category is off"; shelf counts are never pooled across clients.
179. Estimate trail wording (1 Dec 2026): heading "Calculation"; derived-input label "Calculated" (PR 328).
180. Loading rule (1 Dec 2026): every pending figure shows the shared animated ring; the word "Loading" appears only with the ring; "still loading" is never used. Enforced by scripts/pending-figure-rule.test.ts (PR 331).
181. Ring sizes and satellite resizing while loading: left as they are for now (1 Dec 2026).
182. Priorities speed (1 Dec 2026): PR 327 merged (Fender about 42-46 s to about 26 s on production); PR 329 (AI read limit 4 to 8) closed unmerged after measurement (no Fender gain). Next: Watson proposes storing the Priorities order when an AI run publishes; duplicate AI run reads removed after PR 314.
183. X-26 (1 Dec 2026): the version label shows to IntoFocus staff only (PR 325).
184. Light and dark mode (1 Dec 2026): light mode fixed across every view (PR 324, scan scripts/light-mode-scan.mjs); the theme choice is remembered app-wide (PR 332); dark-mode contrast fixes in PR 333 (merged 2 Dec 2026, main cd34e47; dark failures 148 Fender and 146 Ledlenser to 0, light still 0).
185. ST-10 (3 Dec 2026): the row stays unless a later decision cuts it. Its priority is not set; the confirmation rules per fix type are still open.
186. R-19 (3 Dec 2026): moves to LATER, After launch. It starts when the first Partner-led client signs. Launch scope reads 91 of 100.
187. N-07 (3 Dec 2026): released from the held list. Brian Watson owns the whole feature: "Need help?" on each action, the request to #operations through a Slack webhook, and an email to the account expert as fallback (Brian Magazu for now).
188. D-09 (3 Dec 2026): PR 312 merged; D-09 stays REFINE. Propose CURRENT after a Ledlenser recheck clears the 23 blocked listings. A bot check that keeps blocking is a collector fix.
189. X-20 (3 Dec 2026): CURRENT. Brian Watson to extend the documentation-version test to the TDD.
190. PR 295 (3 Dec 2026): approved as Brian Magazu said on 30 Nov: additive database changes need no approval; changes that alter or delete need Brian Watson's approval.
191. Security page, PR 337 (3 Dec 2026): wording approved; remove the "Not decided yet" section. The page lists only what is in place. Single sign-on, audit export and data-processing agreement questions go to Brian Magazu as sales questions.
192. ST-04 (3 Dec 2026, PR 339): at least 10 answers per group (show the data, let the viewer judge); a shopper phrase per category in client settings; the brand word names the sub-brands counted (Fender/Squier); no figures in the headline itself; monthly dollars on cards, made obvious or explained in a tooltip; shares read "55% of 1,727 answers"; shown first at the top of Summary > Briefing, below the hero cards (may change after Brian sees it).
193. C-05 (3 Dec 2026): direction approved. A Head to head tab in Competitive Radar: pick a rival, see who AI names first in matchup questions by engine, with the reasons and N of M. The map is unchanged. More matchup questions later, costed by Ryan Moore. Spec by Worker 35.2.
194. Done estimate (3 Dec 2026): approved. Each Done record saves the analyst estimate the item carried at that moment, as an additive database change (Worker 35.3). Groundwork for S-03 Progress, ST-09 and ST-10.
195. Brian Watson's pull requests (3 Dec 2026): Watson merges his own pull requests when he is ready. He owns them unless he asks for Brian Magazu's opinion or approval.
196. Stores beyond Amazon, X-30 (3 Dec 2026): each store is its own LATER row: X-37 Shopify (likely first), X-38 Google Shopping, X-39 TikTok Shop; others when the team asks. First approach for team feedback: Catalog Health covers all stores with a store switch and a "Where you're sold" tab, no new map bubble. Scope is the store side, the way Amazon is measured, including missed sales; Michaelene Cadiz asked about anything more. Paid data services are acceptable; for Google and TikTok, start by finding which services to buy. Who builds Shopify (Marc Savy's plan) is not yet decided.
197. ST-04 margin (3 Dec 2026, PR 339): the 10-answer minimum is the only threshold. The worker's extra rule that a gap must be 10 points or more is dropped; a group counts as lost or won by the Behind and On track marks already on screen. Brian may revisit after seeing it. His standing aim: show the data as it is, never "sample size too small".
198. Stores beyond Amazon, PR 342 (3 Dec 2026): approved. Shopify stored orders keep amounts, dates and products only, no customer details.
199. Google Shopping and TikTok Shop data services (3 Dec 2026): go for a research worker (Worker 35.4) to survey paid data services for X-38 and X-39, with coverage and costs.
200. C-05 head to head (3 Dec 2026, PR 343): fourth tab after Engine Comparison; share of answers with a clear leader, with no clear leader shown beside it; On track, Tied and Behind marks; ship with today's named-first count, explained in a tooltip; picker lists rivals with a matchup question plus rivals named first in 10 or more no-brand answers; added matchups count toward Branded Consideration with the question-set change marked. Open: the map bubble's hero, added questions and run size, and Milwaukee. On Milwaukee, Brian Magazu: no one at IntoFocus should approve a rival; a rival a question or answer names should appear without anyone adding it.
201. C-05 follow-ups (3 Dec 2026): keep today's Competitive Radar map-bubble hero. After the tab ships, a separate step reads stored answer text and records the brand each answer actually picks and every brand it names (no collector change; Watson informed). The head-to-head rule takes the rival from the question text, not a settings list. Added matchup questions are on hold until the question set is aligned with each client's catalog. Brian Magazu: avoid hand-typed lists, with very few exceptions.
202. 3 Dec 2026: merge PR 343 (C-05 spec; build held until the "wins" fix) and PR 346 (store data survey). Apply the Done-estimate table (PR 344) to production; done 3 Dec, version 20261203200837. No backfill: count from the apply day; there are no real Done items yet, only test ones. Ask Marc Savy (not Ryan) which DataForSEO and SerpApi accounts and plans we hold (Slack DM sent 3 Dec), then a sample test under $5. Brian Magazu: do not bring back items he already approved.
203. 3 Dec 2026, from Worker 35.5's audit (PR 348): two new Launch rows. A-12: rivals and wins come from what answers name and recommend, every brand named whether it leads or not, not a hand-typed list. A-13: engine errors are never stored or counted as answers, with a guard and a daily alert. Launch scope becomes 91 of 102. TikTok Shop: Fender is sold there by retailers; Ledlenser is not. Marc Savy replied on data accounts; PM36 picks it up with the sample test.
204. 3 Dec 2026: Brian Magazu approves the audit's rule for "recommends" (docs/data-foundations-audit.md, "The rule for "recommends"", 8 points) as the definition A-12 classifies by. Brian hand-checks 20 answers against it (PM36 check sheet). No live clients yet, so A-12 and A-13 fixes go ASAP with no interim hiding or note on win figures. A-13 offered to Watson (Slack draft 3 Dec).
205. 3 Dec 2026: Brian Magazu: when he has already approved the content of a pull request, the PM merges it once checks pass without asking for "merge N".
206. 3 Dec 2026: Brian Magazu reverses the 9 Nov A-08 rule that Ledlenser's prompt list stays read-only. Every client's question list is staff-editable through the same Prompts editor and Battery Builder (X-35). A-08 goes CURRENT → TARGET. Watson takes it (#operations, 3 Dec 16:35), with a first Ledlenser battery.
207. 3 Dec 2026: Brian Magazu: when he asks for a Slack message to be sent, the PM sends it (not a draft) and gives the link. Channels shared with other companies (#ext-intofocus) refuse agent posts, so those stay drafts and the PM says so up front.
208. 3 Dec 2026: from Brian Magazu's 20-answer check (16 of 20 agree with the model, 1 disagree, 3 spec questions he would exclude): a ninth "recommends" rule. With no pick under rules 1-8, a brand named at least twice as often as the next is the recommended brand. Added to docs/data-foundations-audit.md.
209. 3 Dec 2026: Brian Magazu: before launch, nothing about any client is kept by hand; every client input is entered and edited in IntoFocus admin screens and stored in the database. New Launch row X-40, the last gate before go-live. A-08 acceptance adds question types set in the Builder, shown in the Prompts bubble, and editable (wording and type) by an IntoFocus admin; Brian could not edit existing prompts on 3 Dec. Head-to-head questions state a shopper's need instead of forcing a pick (sent to Watson).
210. 7 Dec 2026: Brian Magazu approves the X-40 wording: facts only a person can know (authorized sellers, MAP, brand family, questions and their types) are entered by staff in admin screens; anything runs and checks can measure (rivals, winners, mention share, cited sites) comes only from the data; staff may only merge brand-name spellings.
211. 7 Dec 2026: Brian Magazu renames the product IntoFocus AI Commerce Control (was AI Consensus Control).
212. 7 Dec 2026: R-21 to CURRENT, approved by Brian Magazu once the PM checked Watson's 7 Dec evidence against Acceptance (Fender Walmart 0 of 42, Ledlenser Walmart 0 of 30, Musician's Friend 0 of 2 checks without a page; Musician's Friend sample small until its 8 Dec queue). Marketing pages keep "AEO Consensus Control" until Brian names it.
213. 7 Dec 2026: Brian Magazu on the A-12 plan (PR 378): win rate = wins over all answered shopping answers of the counted types; mention figure = "named in N of M answers"; Sonnet 5.5 vs Haiku 5.5 on the regression set, Haiku if within 2 points; Watson saves the step in Toolbelt. Written into A-12 Acceptance so later PMs carry it. The scoring document (docs/how-we-score-ai-answers.md) stays a draft for his wording.
214. 7 Dec 2026: Brian Magazu: marketing tagline "An expert owns the loop" (fits the "experts in the loop" rule). Marketing pages rename to AI Commerce Control and call the core product a Dashboard (PR 379). The pages still say "Org-ready agentic teams", against company messaging; a full copy rewrite from the master files is proposed.
215. 7 Dec 2026: Brian Magazu: Marc Savy makes the final call on costs; Ryan Moore (Apexti) helps him work them out. A-12 measured through Toolbelt (Watson): Sonnet about $650 a month plus about $630 backfill (48 of 48 correct), Haiku about $210 a month (45 of 48); asked of Marc in #operations 7 Dec. Watson: no collector uses SerpApi.
216. 7 Dec 2026: Brian Magazu adds Launch row A-14 (from Marc Savy): unsure A-12 readings still count with the model's best call and go to an expert review list with a daily Slack note; the expert's call overrides; reviewed answers join the regression set; proposed rules apply only after Brian approves. Watson asked to store reader certainty now and to measure "Haiku plus review" against Sonnet before Marc picks the model.
217. 7 Dec 2026: Brian Magazu agrees the A-12/A-14 flow: Haiku reads every counted answer, Sonnet re-reads Haiku's unsure ones, Brian reviews a weekly sample of about 20 plus still-unsure answers that would flip a client's win (Monday check sheet by Slack DM until the A-14 admin list exists). Stack (Toolbelt vs Anthropic Batch API) waits for Watson's write-up; Brian decides. PR 389 merged (X-36 shared hero rule, no visible change); Brian approved the compact panel header and hero band direction from the Battlecards mockup (Worker 36.10).
218. 7 Dec 2026: Brian Magazu on the PR 383 rule-9 choices: rule 9 never applies to rule-7 answers (no product to buy); when only one brand is named it is the pick unless the answer is negative about it (no "at least twice" floor for a sole brand). PM checked the reader instructions against rules 1-8: they match; additions are store names not counted as brands, model lines pointing to their brand, sister brands (Squier, Epiphone) kept separate, and the certainty criteria. Weekly review sample is drawn only from Unbranded Discovery questions (no fact, shopping-guidance or branded questions).
219. 8 Dec 2026: Brian Magazu: Jackson, EVH, Gretsch and Charvel stay rivals for Fender wins for now; Fender's brand family is Fender + Squier. R-21 holds: Musician's Friend 0 of 135 checks without a page on 8 Dec. Watson: rule-9 refinements live (reader v4; 131 of 144 right, 20.8% unsure), brand family applied, Monday check sheet scheduled (empty until the backfill runs); backfill waits on the stack call.
220. 8 Dec 2026: Brian Magazu: run the A-12 reader on Anthropic's Batch API directly if Watson's write-up shows at most half of Toolbelt's measured cost (about $355 a month plus about $355 backfill) and a build of a few days at most; otherwise run the backfill in Toolbelt. Marc owns the Anthropic account billing. Sent to Watson 8 Dec.
221. 8 Dec 2026: Brian Magazu: X-40 closes for launch on Fender and Ledlenser, with every "comes from data" item passing (rivals and wins from A-12) and a data parity check across clients; new-client setup without engineering moves to LATER row X-41, due before a paying third client. Durvet, a free test via a consultant, is the supervised setup test. D-05 launches on his 17 Nov lists (17 guitar, 22 flashlight fields); clients without a list read Not available*; Amazon definitions after launch. X-35 already released by Brian.
222. 8 Dec 2026: Brian Magazu: the weekly score snapshot bug (since 23 Nov) must be fixed before launch: new Launch row SC-05 (Watson). Ledlenser API-engine fact checks and SmartScout unit coverage sent to Watson.
223. 8 Dec 2026: Brian Magazu: Findability colours strict. Exact official page green at 95% and above, amber 85-95%, red below 85% (replaces decision 125's 25/60). Not found and ambiguous: green up to 2%, amber 2-5%, red above 5%. Not checked: green 0%, amber up to 2%, red above 2%. Family page uncoloured. Built in layout round 3.
224. 8 Dec 2026: Brian Magazu: ST-01 direction. The insight story lives in the space the left-side cards use today, on the Balanced map. At load it tells the summary story; hovering the Catalog Health, AI Readiness, AI Search Visibility or Competitive Radar spoke swaps it to that spoke's story. Stories must not repeat each other and must use little space and text. Marc Savy's This week mockup (a third, alternative UI) is a source of design elements only; its tab layout is not adopted and the map stays. Brian wants dollar values tied to everything possible; new rules for defensible values come to him for approval (decision 111).
225. 8 Dec 2026: Brian Magazu: PR 400 approved and merged. Phones are out of scope for now; smaller PC screens matter. The Competitor Wins sentence stays in the hero band at all widths.
226. 8 Dec 2026: Brian Magazu: the story column (ST-01) replaces the existing left-side cards (X-22 hover cards) entirely; nothing of the old cards is kept. Spec: docs/st01-story-spec.md (PR 421).
227. 8 Dec 2026: Brian Magazu, on the ST-01 spec: label "This week"; trends follow the date pill; start folded below 1366 px, aiming for map and open column to fit at 1280 by 720 with no scroll; Summary shows the ledger now (won back to date and still open, won back $0 until real fixes are measured); 1 action, with 3 compact rows tested in the build; hover returns to Summary on leave; slim expert row on every story. Formula P1 Spoke total (sum of a spoke's approved lines under the approved overlap rules) approved, and the five headline patterns approved.
228. 8 Dec 2026: Brian Magazu: Engine Comparison separates live web engines from model memory (API) engines: hero figures for both, or at least tooltips explaining live web versus model memory. Watson confirmed API engines run with web search off. Old Perplexity errors (collection failures, fixed by 30 Nov) age out of the 30-day window by about 28 Dec; no re-run.
229. 8 Dec 2026: Brian Magazu: the two AI dollar lines (AI share, AI pages) stay out of still open and won back; they move with the weekly AI answers, not with a Done. When ST-10 is picked up, add a ledger line "AI share change since tracking began" (noted on ST-10). A-12 switch approved (Branded Consideration 96% to 62% is real: the 7 head-to-head questions drive it); review sheet cap raised to 30; C-05 released and started (Worker 37.9).
230. 8-9 Dec 2026: Brian Magazu, PR 426 review (X-36 round 3b): Catalog Health explainers closed by default; Amazon Specs top tidied and its table first; header gap fixed; Engine Comparison hero cards get pies and show N of M only in tooltips, on that tab only, with the percentages linking to their filtered Run Details rows; buy-box explainer Draft B; the Findability recheck row collapsed; status words on 3 more cards.
231. 8-9 Dec 2026: Brian Magazu, C-05 Head to head (PR 432): the draft wording approved; the picker shows 8 chips plus "More rivals"; C-05 TARGET; the tab counts read answers only; rule-9 picks show "No deciding sentence: picked by how often each brand is named (N answers)."; a deciding sentence shows only if it names its side.
232. 9 Dec 2026: Brian Magazu, ST-01 (PR 427): "AI recommends" or "recommended" replaces "named first"; headlines use the primary brand word; the expert row is Brian Magazu for now; the Progress hero carries the still-open asterisk; the Competitive Radar story shows no dollar card while the outreach range ($138K to $2.76M) is too wide; the eyebrow carries no date window; X-22 code is deleted in a follow-up PR.
233. 9 Dec 2026: Brian Magazu, Google Shopping (PR 351): below MAP counts only new-condition US sellers; Fender's MAP list is treated as current; assume no Merchant Center access from Fender; no one-time expert match job (catalogs change), so matching must be automatic; prospects get automatic partial matches shown as N of M, and clients get exact matches through Merchant Center.
234. 9 Dec 2026: Brian Magazu, dollars: the AI demand gap direction is approved (PR 434; still a proposal, not yet approved as a formula); Option 1: fresh 2026 inputs and a 12-month projection shown beside today's figure, never added; client GA4 is the preferred input; onboarding asks for sales by channel (PR 433); more revision rounds with later PMs are welcome; pricing by client revenue belongs to another department.
235. 9 Dec 2026: Brian Magazu, data access: an IntoFocus-owned DataForSEO account, called directly rather than waiting on Apexti, with the login stored as a network secret on the org cloud environment.
236. 9 Dec 2026: Brian Magazu, dollar display pattern: the one display pattern and the "to win" vs "at risk" split are approved; he wants to see it in action.
237. 9 Dec 2026: Brian Magazu, line 6 (miscategorized): released for listings flagged Likely only; the hold ("until D-12 exists") has lifted because D-12 is CURRENT.
238. 9 Dec 2026: Brian Magazu, ST-10 approvals: when a benchmark reaches 20 measured fixes, a worker opens a PR changing the benchmark register showing the old and new mid and the 20 results; the PM sends Brian a Slack DM with the link; Brian approves in the PR; nothing changes without that.
239. 9 Dec 2026: Brian Magazu, pooling across clients: approved, internal only, aggregated by industry (for example Musical Instruments) and overall, never in any client's view; if IntoFocus ever shares an aggregate, a floor applies first (at least 5 clients per group, no figure traceable to one client).
240. 9 Dec 2026: Brian Magazu, bold estimates: approved to try a base figure (measured) plus an "AI-forward" figure (IntoFocus's stated assumptions, shown beside, never added) and an on-screen certainty meter (High = client data, Medium = published measurement, Low = industry benchmark, IntoFocus view = our assumption); lead at risk shows as a scenario; the Amazon assistant line shows with a Low grade; engine weighting approved for the base; Worker 38.8 is drafting these.
241. 9 Dec 2026: Brian Magazu, A-12: every AI wins tab counts read answers only, shown N of M (approved 9 Dec; built in PR 450).
242. 9 Dec 2026: Brian Magazu, This Week card: the This Week column goes to 320 px; every figure must come from the app's own reads (one source of truth); MAP at risk stays off the This Week card until it has an approved formula measured as risk to the brand.
243. 9 Dec 2026: Brian Magazu, MAP ranking: in the one central ranking, the below-MAP item ranks At risk instead of Critical for brands that sell mainly through partners (Fender); for brands that sell direct it stays Critical (option A; built by Worker 38.14).
244. 9 Dec 2026: Brian Magazu, MAP list: always assume the MAP list we hold is current. Below-MAP findings are shown even when the brand's own site sells at the same price; a client can ignore a sale, and a mismatch prompts them to send an updated list. This replaces PM38's suggestion to hold Fender below-MAP.
245. 9 Dec 2026: Brian Magazu, Google Shopping (X-38): ship the automatic matcher as N of M, accepted matches only, after one narrow variant-word rule and a recheck on a fresh seeded sample (Worker 38.13). Unseen-sample precision was 39 of 45 (87%).
246. 9 Dec 2026: Brian Magazu, line 6: miscategorized listings sit under AI Readiness (the flag lives on Amazon Specs); the Priorities text names the Likely listings the dollar covers.
247. 9 Dec 2026: Brian Magazu, map: far satellite bubbles brought in to parity on AI Search Visibility and AI Readiness (PR 452), approved on the preview.
248. 9 Dec 2026: Brian Magazu, Competitor Wins: fix the CSV and table row mismatch (Worker 38.16).
249. 9 Dec 2026: Brian Magazu, AI-forward: AI answers decide 20% of category online purchases within 24 months (15% low, 30% high), labeled IntoFocus view, beside the base and never added; it replaces the 12-month projection on screen; certainty grade is the weakest input that moves the figure by more than a quarter of its mid.
250. 9 Dec 2026: Brian Magazu, ranking: rebuild the central ranking around dollars after the 9 Dec Loom walkthrough, not before. PM38's proposal: order "to win" items by monthly dollar mid (or the range's low end), items with no dollar after them by reach, the Critical/At risk tag shown but no longer deciding order, "at risk" items in their own band. Today 6 of Fender's 9 Priorities items carry no severity tag (out of stock among them), so out of stock, Fender's largest approved Catalog Health line, ranks #5. Brian mostly agrees and is still thinking. First step for a later worker: show old vs new top 10 for both clients, no code (about $20).
251. 9 Dec 2026: Brian Magazu, data access: PMs and workers read production through the Supabase connector (project "IntoFocusAI Portal", id qftczrlksczfimnzfiov), SELECT only, never writes or schema changes; Toolbelt (FenderTest MCP) is the backup. Reason: Toolbelt failed from about 3 pm ET on 9 Dec (Pipedream major outage since 4 Dec may be the cause); the connector is one hop and costs nothing extra. Watson asked to switch the connector to read-only mode or provide a read-only role. Also: the This Week Buy Box line shows only for brands whose own Amazon store is the seller; the Guided Tour refresh waits until after the 9 Dec Loom.
252. 9 Dec 2026: Brian Magazu and Brian Watson, database access: PM agents keep write access on the Supabase connector and apply additive changes (new table, column, view, function) themselves, each as a migration file in the repo plus the connector's migration tool, after pulling the latest main; the PR records when it was applied and by whom. Anything that alters or deletes existing data still goes to Watson. No direct data edits. Replaces decision 251's SELECT-only limit for PMs. Backups: daily today; Marc Savy approved point-in-time backups (7 days $100 a month or 14 days $200 a month, one charge for the production database); FDD X-42 (LATER) explores cheaper alternatives. X-38's stored-matches table is PM38's to build under these rules (Watson). The This Week column keeps following the Engines switch (Brian).
253. 9 Dec 2026: Brian Magazu: point-in-time backups for production at 14 days ($200 a month, one charge for the production database; Marc Savy approved) for now, "safe rather than sorry"; X-42 (cheaper alternatives) is reviewed within about a week. The Action Items "Phase 1 lift" label stays for the 9 Dec Loom (Brian explains it in words: Amazon sales won back by fixing the listing problems measured today, analyst estimate); rename it and add its tooltip and calculation-trail link when Google Shopping and/or Shopify join the marketplace analysis, since many brands dislike Amazon-only figures.
254. 10 Dec 2026: Brian Magazu, change alerts (docs/change-alerts-spec.md): build approved with PM38's recommendations: figures allowed in change headlines only; hidden from clients for the first 24 h with a Slack note to the expert within the hour; the spec's thresholds; the change card replaces the Summary focal card for 7 days; a 7-day Slack-only trial. Also 10 Dec: Buy Box line capped at 80% of each listing's 12-month sales and counted after 24 h withheld; Still open equals the measured total ÷ 12 (adds AI lines 8 and 9), replacing decision 229 (PR 481).
255. 10 Dec 2026: Brian Magazu, This Week: option A for AI Readiness (Amazon spec fields filled), AI Search Visibility (share of cited links to guides and blogs) and Competitive Radar (top rival's share), built by Worker 38.38; Radar shows no dollar strip until its base is fixed and its headline is shortened. Rule adopted, built with change alerts part 2: each story holds candidate cards (A, B, a change card) and the card with the most news wins (biggest confirmed change, then largest move against last week, then largest dollar at stake); with no news, A shows; the headline and analysis lines narrate the chosen card. Slack alerts: confirmed changes, growth of $5K a month or more, one daily digest; collector outages under 3 hours stay silent. Watson applies the three change-alert files from the repo. Fender scope: Fable consult running on salvaging Fender as a one-scope showcase.
256. 10 Dec 2026: Brian Magazu: (a) every client starts with rational categories before onboarding (public sources, every question and listing mapped, refined with the client's catalog; docs/go-live-inputs.md); (b) This Week keeps the last-hovered data story until the user hovers Summary, Roadmap or Action Items or presses Escape (replaces "return to Summary on leave"); analysis lines are optional and drop by priority so the column always fits; (c) two bases for dollars: Amazon listing fixes on measured Amazon sales, AI lines and their slices on estimated all-channel US sales of the in-scope catalog (proposal docs/two-base-proposal.md, formulas need approval); Google Shopping and Shopify fixes later get their own measured bases with client permission; (d) grow Fender's catalog to fit the questions (Watson sizes and categorizes from the dealer catalog first).
257. 10 Dec 2026: Brian Magazu, two-base proposal (PR 487, docs/two-base-proposal.md): approved: Amazon's share of US category sales as the starting benchmark (guitars, basses and amps 6/10/15%; portable lighting 15/25/35%), shown as a range while wider than 10x; "in scope" = categories measured on Amazon (acoustics join when Watson adds listings); the category estimate prices the AI lines and public revenue figures stay on the ladder's top rung until onboarding; a former executive's estimate is a cross-check in the trail, not the base. The build must use the dashboard's own AI rates. Marc asked (Slack, 10 Dec) to buy a published channel-share source (Music Trades Retail Top 200 or similar, per vertical). Build left to PM39.
258. 10 Dec 2026: Brian Magazu: Fender's catalog grows to acoustic guitars, basses and amps (Watson stage 2: new listings and Keepa back-fill, a reviewed listing-category table from the dealer catalog, a question-category map); the 15 Gretsch and Jackson listings leave Fender's catalog. Watson's sizing (SmartScout, US Amazon, Fender + Squier) is about $7.9M a month: electric $2.6M, acoustic $1.6M, amps $1.3M, basses $0.4M, other $2.0M; at a ~10% Amazon channel share that implies about $950M across channels, consistent with the public ~$1B. The day new listings land, the dashboard carries a dated note (counts, estimates and alert baselines jump).
