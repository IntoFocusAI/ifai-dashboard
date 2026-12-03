# 11. Competitive Radar requirements

**C-01 CURRENT** · Launch

**Status source:** Explicit

- **Current:** Summary > Briefing > Present as deck opens a deck for the client and date-pill window: 9 slides plus backstage, every figure with its N of M and source tab, printable to PDF.
- **Desired:** Generated deck from study + latest window.
- **User value:** Sales gets a story pack.
- **Acceptance:** Deck cites the same run as the screen.
- **Evidence:** Worker 26.5, pull request 187, approved and merged by Brian Magazu on 12 Nov 2026. Three outline lines are not yet in the deck (below-MAP by retailer, Electric Guitar Kits share, discounted retail value).
- **Open decision:** None.

**C-02 CURRENT** · Launch

**Status source:** Explicit

- **Current:** Competitor wins use unbranded resolved answers for the period in the date pill. The opening sentence uses that same denominator. The map shows the published run and its matching API run.
- **Desired:** Competitor wins use unbranded resolved answers for the selected period. Branded consideration stays its own Fender-lead column.
- **User value:** Losses are real shopping losses.
- **Acceptance:** Win rates use unbranded resolved answers.
- **Evidence:** Desktop-verified and approved 22 Oct 2026 on preview PR 45, commits 931cc3f and 8248f5b, Worker 8.5. Last 30 days: competitors led 38 of 94 beside Fender/Squier leads 56 of 94. Map: Unbranded 13 of 21, Branded 22 of 23. Worker 25.3, pull request 167 (main 186f13f), approved 11 Nov 2026: Competitor Wins hero is the standard percentage, N of M, status mark, and pie on the Engines row; brand names share the bar rows; Radar tables fit at 1280 px; server CSV for four Radar tables; Ledlenser mention check fixed.
- **Open decision:** None.

**C-03 CURRENT** · Launch

**Status source:** Explicit

- **Current:** Category Battlecards opens on a row of pies: categories on track (N of M), Unbranded Discovery, and Branded Consideration. A small pie per category shows Fender/Squier against the top rival and other brands, with On track, Tied, or Behind. On track means Fender/Squier leads more resolved unbranded answers than any single other brand. Engine and who-leads chips filter the pies and the table in place, and engine-filtered evidence carries an asterisk. The Competitive Radar map bubble reads the same rows (the date-pill window) with the same category-lead function, so the bubble and the tab cannot disagree; Fender reads “Taylor leads Acoustics”. This bubble is the one exception to the rule that the map shows the published run plus its matching API run (decision 40). It shows Loading run until that read finishes, about 32 s for Fender and 16 s for Ledlenser on the preview (decision 41, accepted for now).
- **Desired:** Filter chips; lead = on track visual.
- **User value:** Who is ahead is obvious.
- **Acceptance:** Filters change the battlecards without a reload maze.
- **Evidence:** Approved by Brian Magazu on 3 Nov 2026. Worker 20.5, pull request 108, main 7623bc2. Worker 24.8, pull request 158 (main 77e4c7e), merged 10 Nov 2026: the map bubble reads the Battlecards rows (PM24-2).
- **Open decision:** None. Decided by Brian Magazu on 10 Nov 2026 (decision 40, PM24-2 option A): the Radar map bubble follows the Battlecards window and lead rule, not the published run. Do not move it back to the published run. Decision 41: its longer load is accepted until the AI Search reads are faster.

**C-04 CURRENT** · Launch

**Status source:** Explicit

- **Current:** Each competitor-led answer opens with one sentence from the stored answer and cited pages: who was named most, whether Fender/Squier was mentioned, and how many cited pages are Fender pages. Cited pages and the stored answer open on demand.
- **Desired:** “Why not \[brand\]?” from stored answers/citations only.
- **User value:** A loss becomes an action.
- **Acceptance:** No invented cause text.
- **Evidence:** Approved 26 Oct 2026, PR 46. Worker 9.1 commit 5a2b030, rewritten by worker 10.2 commit b322800. No invented cause text.
- **Open decision:** None.

**C-05 LATER** · After launch

**Status source:** Meeting (was DECISION stay-in-battery)

- **Current:** Launch analysis inside question battery.
- **Desired:** Launch stays inside the approved question battery. Competitor-specific comparison is LATER, high priority.
- **User value:** Launch does not promise charts it cannot feed.
- **Acceptance:** No competitor-specific comparison module in launch.
- **Evidence:** Battery path CURRENT for rates; comparison LATER. 1 Dec 2026: ST-06 (story-layer.md) is the first slice of this comparison. 3 Dec 2026: direction approved (decision 193): a Head to head tab in Competitive Radar with a rival picker, who AI names first in matchup questions by engine, the reasons the answers give, and N of M; the map is unchanged; more matchup questions later, costed by Ryan Moore. Spec: Worker 35.2.
- **Open decision:** None.

**C-06 LATER** · After launch

**Status source:** Explicit

- **Current:** No avatars/podium.
- **Desired:** Do not build avatars or Olympic podium for launch.
- **User value:** Metaphor waits until numbers are trusted.
- **Acceptance:** Absent in launch.
- **Evidence:** Verified absent.
- **Open decision:** None.
