# 13. Strategy Roadmap requirements

**S-01 CURRENT** · Launch

**Status source:** Explicit

- **Current:** The first Strategy Roadmap tab shows the five current findings. The example 30-60-90 cards are gone. The rolling 90-day plan is S-02 and stays TARGET. The two empty tabs are removed, so the roadmap has one tab.
- **Desired:** If retained, content must come from current findings.
- **User value:** Roadmap is not a second fiction.
- **Acceptance:** No example-bubble demo posing as plan.
- **Evidence:** Approved by Brian Magazu on 29 Oct 2026. Pull request 86, commit ed72d84. Published on main at d91bffa. Worker 21.5, pull request 122 (main 9e83004), approved by Brian Magazu on 4 Nov 2026.
- **Open decision:** None.

**S-02 CURRENT** · Launch

**Status source:** Explicit

- **Current:** The 30-60-90 Days tab shows IntoFocus's recommended plan: the five current findings, then dated actions in Days 1 to 30, 31 to 60, and 61 to 90 built from decision 21 (worker 25.6). The plan rolls: phases re-date from today on every refresh. It adds the 21c own-page rule and the 21d always-a-focus items (weakest engine, five weakest questions, moving sites) counted over the last 30 days, with priority and Watch tiers (decisions 56, 57, 65 to 67).
- **Desired:** If retained: dated phases that roll forward from finding ids; open-details explains in place (ADD-19). Brian Magazu, 4 Nov 2026: the roadmap should lay out an intelligent plan of activity that influences the opportunities the dashboard presents.
- **User value:** The plan stays current.
- **Acceptance:** Details do not jump to an unrelated bubble.
- **Evidence:** The example cards were removed with S-01 on 29 Oct 2026, pull request 86, commit ed72d84, published on main at d91bffa. Worker 25.6, pull requests 170 and 171 (main 4d82415), approved 11 Nov 2026: the dated plan from decision 21. Workers 25.16 and 25.19, pull request 176 (main ca9f5fc), approved 11 Nov 2026: rolling plan, 21c and 21d for Fender and Ledlenser. Worker 31.3/32.5, PR 268 (main 2ef2c07), 23 Nov 2026: Priorities (first 10, no reason heading), TODAY'S READ, deck slide 9 (first 5), the map cards and commandItems[0] read one plan; verified on the signed-in preview at 3a74d20 for Fender and Ledlenser. PR 288 (main 7266b15, 30 Nov 2026): ranked lists wait until every read settles behind one LoadingMark (decision 144).
- **Open decision:** None.

**S-03 CURRENT** · Launch

**Status source:** Explicit

- **Current:** The Roadmap has two tabs, 30-60-90 Days and Progress. Progress shows won back to date and still open (a month, analyst estimate), a won-back chart from 3 Dec 2026, and the Done items by 30-60-90 window with the date done and the estimate each carried, opening its trail. The map bubble reads Roadmap with a static 30-60-90 (decision 61).
- **Desired:** Recommendation to preserve: omit Strategy Roadmap for launch because Action Items carries the work and Summary carries targets. If retained, replace current tabs with Next 90 Days and Progress. Do not invent tier workflows.
- **User value:** Launch chrome stays honest.
- **Acceptance:** Brian chooses omit vs Next 90 Days / Progress.
- **Evidence:** Empty tabs verified Oct 20. Removed 4 Nov 2026 (worker 21.5, pull request 122). Brian Magazu's direction the same day is to rebuild the roadmap as a plan of activity (S-02). Worker 25.6, pull request 171, approved 11 Nov 2026: one tab, 30-60-90 Days. 1 Dec 2026: ST-09 (story-layer.md) gives a Progress tab its won-back and open figures. 3 Dec 2026: Brian Magazu's aim for Progress: show the work completed and tie it to a chart of changed outcomes and of estimated losses and gains (for example, "we estimated $X for this to-do; it is done"). Approved groundwork (decision 194): each Done record saves the analyst estimate the item carried at that moment (Worker 35.3; additive migration, applied only after review). Worker 37.7, PR 423, 8 Dec 2026: Progress tab; signed-in screenshots for Fender and Ledlenser at 1440 and 1280x720 in docs/screenshots/s03-progress/ ($0 won back on both; still open, Phase 1 ÷ 12 under the overlap rules, $142K Fender and $7.33K Ledlenser); npm test 1569/1569. Approved by Brian Magazu on 8 Dec 2026 with the overlap-rule change. Every Done that shows a dollar now saves its estimate (Worker 37.8, PR 424; the MAP listings table follows after Watson's PR 410). 9 Dec 2026, PR 427: Progress's Still open figure carries its asterisk through the shared monthFigure() and stillOpenFigureTip(), and the same figure on the Summary story shares it (decision 232).
- **Open decision:** None. Brian Magazu picked Progress on 8 Dec 2026, built by Worker 37.7 (PR 423). Still open and won back follow the approved overlap rules (method in docs/benchmark-register.md).

**S-04 CURRENT** · If roadmap retained

**Status source:** Addendum ADD-12

- **Current:** The tab reads "IntoFocus's recommended plan for {brand}".
- **Desired:** Say whether the plan is IntoFocus’s, the client’s, or shared; name positions it tries to win.
- **User value:** Accountability is clear.
- **Acceptance:** Owner sentence on the plan.
- **Evidence:** Worker 25.6, pull request 171, approved 11 Nov 2026, for Fender and Ledlenser.
- **Open decision:** None. Decided by Brian Magazu on 9 Nov 2026: the owner sentence reads IntoFocus's recommended plan for the brand.

**S-05 CURRENT** · Launch

**Status source:** Explicit (Brian Magazu, 17 Nov 2026, decision 110)

- **Current:** 30-60-90 Days assigns phases by type: listing fixes to days 1 to 30, catalog and site content to days 31 to 60, outreach programs to days 61 to 90. Each column holds at most half the items. Every item has a Set aside button (and Done), and Download CSV exports the visible plan.
- **Desired:** Phases are balanced by effort, dependency and impact, so each column holds a sensible share of work for any client, this month or a year from now. Each item can be set aside (the same set-aside as Action Items, N-08), and the plan exports as CSV.
- **User value:** A plan the client can actually staff, share and edit down.
- **Acceptance:** For Fender and Ledlenser, no column holds more than half the items when there are 6 or more; set-aside items leave the plan and can be restored; the CSV lists every visible item with its phase, owner, finding and evidence link.
- **Evidence:** Brian Magazu's review of Ledlenser's Roadmap, 17 Nov 2026. Worker 32.5, PR 268 (main 2ef2c07), 23 Nov 2026: half cap met (decision 133). Fender 9 / 9 / 9, Ledlenser 6 / 6 / 4 on the signed-in preview at 3a74d20. Worker 33.2, PR 302 (main dfbea7a), 30 Nov 2026: each Roadmap item can be set aside with reason, note and name; it leaves the plan and the lead count, the columns re-rank under the half cap (Fender 9 / 9 / 9 to 9 / 9 / 8, Ledlenser 5 / 5 / 5 to 5 / 5 / 4) and Reopen in the history restores it; Download CSV lists every visible item with phase, owner, finding and evidence link (Fender 26 rows, Ledlenser 14 = the items on screen); signed-in e2e roadmap-set-aside 2 of 2. Worker 33.6, PR 307 (main e5328bf): every to-do on Priorities and the Roadmap can be set aside or marked done (queueItemKey, lib/set-aside/keys.ts; before, only Buy Box and MAP ids passed the database check); one record per item shared by both lists. Approved by Brian Magazu on 30 Nov 2026, so the row is CURRENT.
- **Open decision:** None.
