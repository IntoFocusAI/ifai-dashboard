# Dollar framework: proposal for Brian

Worker 38.3 (PM38), 9 Dec 2026. Decision 111, FDD ST-09 and ST-10. **Nothing here is built.** No code, benchmark, FDD or database change ships with this doc. It proposes one way to put a dollar figure on every insight and action, and how real client results replace the research over time.

No new figure appears here. Every value comes from the benchmark register (`docs/benchmark-register.md`), an approved proposal (`docs/dollar-estimates-proposal.md`, `docs/estimate-proposals-2026-11-23.md`) or Brian's decisions (`docs/pm23-decisions.md`). Where none exists the doc says **needs research**. The AI demand gap is referenced from `docs/ai-demand-gap-proposal.md` (revision in progress by another worker) and not restated.

## 1. Answer first

1. **One figure, one shape, everywhere:** the monthly mid, then "a month · analyst estimate"; the range in the tooltip (decision 149); a click opens the Calculation trail (decisions 170, 179). If the high is more than 10 times the low, show the range only and keep it off hero cards (as decision 232 did for Radar).
2. **Two kinds, never added together:** "to win" (sales lost now that a fix brings back) and "at risk" (value exposed but not yet lost, such as MAP or a rival gaining). Totals add only "to win" lines, under the approved overlap rules 1 to 8. "At risk" figures are never totaled.
3. **Every figure has a pool tag:** the line it belongs to (out of stock, Buy Box, AI share and so on). A total adds each pool once. Slices of a pool (pages, outreach, engines, Roadmap items) rank actions and are never added.
4. **Rollout:** (a) now, the pattern on every surface with an approved line, and line 6 released now that D-12 exists; (b) AI-side slices for the remaining Priorities items, using approved rules 6 and 12; (c) "at risk" formulas after research; (d) the AI demand gap once Brian approves it as a formula; (e) ST-10 recalibration from the first confirmed fixes.
5. **Recalibration:** each Done fix keeps the estimate it carried (already saved, decision 194), gets a confirmed date and an observed result read against untouched listings or questions. When enough results exist, a measured value replaces the benchmark's mid in the register, after Brian approves.

## 2. Inventory

**Dollar today:** Approved = an approved formula is live or approved to ship. Proposed = written up, not approved. None (by design) = no dollar should show. None (to add) = a gap this framework fills.
**Kind:** To win = sales lost now that a fix brings back. At risk = value exposed, not yet lost sales. Rollup = a sum of other lines.
**Formula families:**
- **F1 Lost days.** Sales per day x days lost x share lost.
- **F2 Lift.** Listing sales x lift from a content fix, combined under the 30% cap.
- **F3 Price gap.** Gap below a price floor x units.
- **F4 AI share.** Lines 8 and 9 (sales base x AI-shaped share x gap to target x conversion), or the demand-based AI demand gap (proposed).
- **F5 Slice.** A share of an F4 figure. Ranks an action and is never added.
- **F6 Rollup.** A sum under overlap rules 1 to 8.

**Data now:** Yes = collected today for both clients. Partial = some of it is collected, or it rests on a public placeholder (marked *). No = not collected.

### Summary

| View (FDD) | Insight or action | Dollar today | Kind | Formula | Main input | Data now | Confidence |
|---|---|---|---|---|---|---|---|
| Opportunity (H-07, H-05) | Near-term upside (Phase 1) | Approved (decision 112) | Rollup | F6: lines 1, 2, 4, 5, 7, bullets | Listing sales | Yes (SmartScout, Keepa, rank curve) | Medium |
| Opportunity (H-07) | Measured total | Approved | Rollup | F6: Phase 1 + AI lines less retailer share | Phase 1, lines 8 and 9 | Partial* | Medium |
| Opportunity (H-07) | Enterprise Potential | Approved on a labeled placeholder (decision 116) | Rollup | F6 x brand sales base | `brand_revenue:*` | Partial* (onboarding replaces it) | Low |
| Briefing (H-03) | Monthly potential (Phase 1 / 12) | Approved (decision 117) | Rollup | F6 | Phase 1 | Yes | Medium |
| Story column (ST-01) | Spoke totals (Catalog Health, AI Readiness, AI Search) | Approved (decision 227) | Rollup | F6 by spoke | Approved lines | Yes / Partial* | Medium / Low |
| Story column (ST-01) | Competitive Radar story | None (decision 232: range too wide) | At risk | F5 | Outreach slice | Yes | Low |
| Ledger (ST-09, S-03) | Still open | Approved (S-03, decision 227) | Rollup | F6 of Phase 1 lines not Done | Phase 1 | Yes | Medium |
| Ledger (ST-09, S-03) | Won back to date | Approved, estimate carried (decision 194) | Rollup | F6 of Done snapshots | `done_estimate_snapshots` | Yes, from 3 Dec 2026; observed results No | Medium |
| Ledger (ST-10) | AI share change since tracking began | Proposed (decision 229, not built) | To win or at risk, by sign | F4 week to week | Weekly AI answers | Partial (needs a few weeks of history) | Low |
| Scores (SC-01 to SC-04) | Foundation, Commerce, Actuation, AI Consensus | None (by design) | n/a | n/a: the dollars sit on each component's line | n/a | n/a | n/a |

### Catalog Health

| View (FDD) | Insight or action | Dollar today | Kind | Formula | Main input | Data now | Confidence |
|---|---|---|---|---|---|---|---|
| Out of Stock (R-17) | Restock or correct out-of-stock listings | Approved, line 1 | To win | F1, `brand_loss_share` | Measured out-of-stock days, listing sales | Yes (Keepa, SmartScout) | High |
| Buy Box (R-04, R-06) | Withheld, priced above reference price | Approved, line 2 | To win | F1, `buy_box_lost_share` | Sales per day with Buy Box, days | Yes | Medium |
| Buy Box (R-06) | Withheld, other or unknown cause | Approved, line 2 | To win | F1 | Same | Yes | Medium |
| Buy Box (R-06) | Lost the Buy Box earlier this year (Watch row) | None (to add) | At risk | F1 x chance it recurs | Keepa Buy Box history | Partial (history yes, recurrence rate **needs research**, our own Keepa history can measure it) | Low |
| Price match (R-15) | Outside store at Amazon's reference price | None (by design): evidence for line 2 | n/a | n/a | n/a | n/a | n/a |
| MAP (R-09, R-12) | Amazon offers below MAP | Approved, line 3, beside the total | At risk | F3, `map_volume_kept` | Gap, units | Yes | Medium |
| Retailers (R-10, R-21) | Other retailers below MAP (Walmart, Musician's Friend, Google Shopping) | None (to add) | At risk | F3 | Retailer prices, units | Partial (prices yes; units per retailer **needs research**) | Low |
| Splintered (R-13) | Nest each bundle under the parent listing | Approved, line 4 | To win | F2, `splintered_lift` | Listing sales | Yes | Low |
| Price erosion (R-20, LATER) | Sellers undercutting list price | None (to add) | At risk | F3 against list price | Amazon price, list price | Partial | Low |
| Stores beyond Amazon (X-37 to X-39, LATER) | Shopify, Google Shopping, TikTok Shop | None (to add) | To win | F1 and F2 per store | Store orders | No | n/a |

### AI Readiness

| View (FDD) | Insight or action | Dollar today | Kind | Formula | Main input | Data now | Confidence |
|---|---|---|---|---|---|---|---|
| Findability (D-02) | Publish an exact official page per product | Approved slice (item 2, range only) | To win | F5 of lines 8 and 9, `brand_pages_source_share`, `family_page_credit` | All-channel sales base | Partial* | Low |
| Amazon Specs (D-07) | Fill missing Amazon spec fields | Approved, line 5 | To win | F2, spec lift bands | Completeness per listing | Yes | Low |
| Amazon Specs | Fill all five Amazon bullets | Approved (30 Nov 2026) | To win | F2, `bullet_lift_per_missing` | Bullet count | Yes | Low |
| Amazon Specs (D-12) | Refile miscategorized listings | Approved benchmark, **held** (line 6) | To win | F2, `miscategorized_lift` | Flagged listings, sales | Yes (D-12 is CURRENT) | Low |
| A+ (D-06) | Add A+ content | Approved, line 7 | To win | F2, `aplus_lift` | A+ present per listing | Yes | Medium |
| Brand-Site Specs (D-08) | Publish machine-readable specs | Proposed, recommended not to ship (item 3) | To win | F5 | Found pages | Yes; effect **needs research** (best study shows none) | Very low |
| Unchecked (D-09) | Listings not checked | None (by design): shown as the asterisk | n/a | n/a | n/a | n/a | n/a |

### AI Search Visibility

| View (FDD) | Insight or action | Dollar today | Kind | Formula | Main input | Data now | Confidence |
|---|---|---|---|---|---|---|---|
| Run Summary | Unbranded Discovery gap (line 8) | Approved | To win | F4, `ai_unbranded_share` | Brand sales base, AI answers | Partial* | Low |
| Run Summary | Branded Consideration gap (line 9) | Approved | To win | F4, `ai_branded_share` | Same | Partial* | Low |
| Run Summary | AI demand gap (per category) | Proposed (PR 434; direction approved, decision 234) | To win | F4, demand-based | Category searches, AI picks, price | Partial (DataForSEO yes; client GA4 No) | Low |
| Citation Ecosystem (A-06, A-10) | Outreach to a publication | Approved slice (item 5, range only) | To win | F5 of lines 8 and 9 | Rival-led citations | Yes | Low |
| Citation Ecosystem | Source actions: community, video, reference, rival-brand sites | None (to add) | To win | F5 (shares in proposal line 11 table) | Rival-led citations | Yes | Low |
| Citation Ecosystem | Source actions: retailer sites | None (by design): rule 7 prices them in the listing lines | n/a | n/a | n/a | n/a | n/a |
| Engine Comparison | Weakest engine, weakest question (focus items) | None (to add); rule approved as proposal line 12 | To win | F5: lines 8 and 9 x share of rival-led answers | AI answers | Yes | Low |
| Fact Checks (A-05) | Review answers that contradict product facts | None (by design for now) | At risk | Returns or lost sales from wrong specs: **needs research** (proposal section 5 retired return costs) | Flagged answers | Yes | n/a |
| Run health (A-01, A-09, A-13) | Failed engines, error calls | None (by design) | n/a | n/a | n/a | n/a | n/a |

### Competitive Radar

| View (FDD) | Insight or action | Dollar today | Kind | Formula | Main input | Data now | Confidence |
|---|---|---|---|---|---|---|---|
| Competitor wins (C-02, A-12) | A rival leads unbranded answers | None (to add) | At risk | F5: line 8 x that rival's share of rival-led answers | A-12 picks | Yes | Low |
| Head to head (C-05) | A rival wins matchup questions | None (to add) | At risk | F5 of line 9, or the demand gap on matchup questions | Matchup answers | Partial | Low |
| Rival signals (`signal:rival:*`) | Content to answer a rival | None (to add) | To win | F5 as above | A-12 picks | Yes | Low |
| Why not {brand} (C-04) | Stored reasons a rival won | None (by design): evidence | n/a | n/a | n/a | n/a | n/a |

### Action Items and Roadmap

| View (FDD) | Insight or action | Dollar today | Kind | Formula | Main input | Data now | Confidence |
|---|---|---|---|---|---|---|---|
| Priorities (N-05) | Each item | Carries its line or slice above (one line per row) | As its line | As its line | As its line | As its line | As its line |
| Priorities (SC-03) | Actuation confirm items (P1 community, P2 publications) | None (to add); proposal line 11 approved as a rule | To win | F5 of lines 8 and 9 | Actuation records, citations | Yes | Low |
| Priorities | Own-page factors (rewording the brand's pages) | None (to add) | To win | F5 of the exact-pages slice | Findability | Partial* | Low |
| Done records (N-08) | Done or Set aside | Approved: the estimate carried is saved (decision 194) | n/a | Snapshot | `done_estimate_snapshots` | Yes | As its line |
| Roadmap (S-02, S-05) | Items and phase totals | Approved rule (proposal line 12): an item carries its finding's dollar; a phase adds its items under the overlap rules | As its line | F6 | Lines above | Yes | As its lines |
| Roadmap (S-03) | Progress | Approved (decision 227) | Rollup | F6 | Ledger | Yes | Medium |

### Count

45 insight or action types listed (the Priorities "Each item" row is not counted; it only carries the others). **23 carry an approved dollar** (live, approved to ship, or held: line 6). **3 are proposed** (AI demand gap, brand-site specs, AI share ledger line). **11 have none and should get one** (marked "to add"). **8 have none by design** (scores, evidence, data health, the Radar story by decision 232, fact checks until research exists).

**Flag for Brian:** D-06's FDD text still says "no A+ dollar figure for now" (9 to 10 Nov). Decision 112 approved line 7 and the A+ row carries it today. The FDD text needs an update; the status line is unchanged.

## 3. One display pattern

**Where the figure sits.** On every surface that shows an insight or action (story column, Priorities row, Roadmap card, tab hero, map card), the figure sits beside the N of M it is computed from, never in place of it. One figure per row. A tab hero shows its spoke total or its largest line (the existing X-22 pick).

**How it reads.**

| Case | On screen | Tooltip |
|---|---|---|
| To win | **$25.1K a month** · analyst estimate | "Range $X to $Y a month. Sales the brand could add by fixing this. Click for the calculation." |
| At risk | **$4.2K a month at risk** · analyst estimate | "Range ... Value exposed if this continues; not sales lost today." |
| Wide range (high more than 10 times low) | **$1.2K to $18K a month** · analyst estimate | The mid and why the range is wide |
| Slice of a larger line | Same as its kind, range only | "Part of the AI Search gap; never added to it." |
| Inputs missing | Not available* | "Analyst estimate not prepared yet for {Brand}" (H-09) |

(The dollar amounts in this table are layout placeholders, not figures.)

- **Month** everywhere a row or card shows a dollar (decisions 149, 192). Year only in Opportunity and in the trail.
- **Label:** "analyst estimate" on every figure. Observed results read "observed after the fix" (ST-09), never "analyst estimate".
- **Ranges:** the mid on screen and the range in the tooltip (decision 149). The 10-times rule is new and needs Brian's approval (decision 1 below). Low and high totals add the lows and the highs (rule 8).

**The drill.** A click on any figure opens the Calculation trail (decision 179) with five parts, as the code already builds them: what it means; the listings or answers counted, N of M, and how many are measured, estimated or Not available*; each input with source and date; the formula in one sentence; each benchmark with low, mid, high and its citation from the register. Two additions: the trail names the figure's **pool** and **kind** ("To win, out-of-stock pool"), and, once ST-10 exists, a "Results so far" section (section 4).

**Keeping upside and downside apart.**
- Each figure carries a kind: to win, at risk or rollup.
- Totals (Phase 1, measured total, spoke totals, still open, won back, Enterprise) add only "to win" lines.
- "At risk" figures are never totaled, not even with each other: a rival gaining and the AI share falling are often the same event. Each stands alone, with its N of M.
- MAP stays "beside" (rule 2) and becomes the first "at risk" figure; its wording stays "retail value below MAP", never lost revenue (R-09).
- No screen places a "to win" and an "at risk" figure in one sum, one bar or one chart stack.

**No double counting.** The approved overlap rules 1 to 8 and the proposed rules 9 to 11 (AI demand gap) stay. This framework adds one mechanism: every figure has a **pool tag**.
- A pool is one approved line: out of stock, Buy Box, MAP, splintered, content (specs, A+, bullets, miscategorized share one capped pool, rule 3), AI unbranded, AI branded.
- A **line** is a pool's full figure. A **slice** is a share of a pool, tagged with its parent. A **rollup** adds lines.
- A rollup adds each pool at most once and never adds a slice. A set of slices of one pool can never exceed the pool (proposal line 12).
- Priorities ranks by each row's own figure (decision 148), but never shows a sum of rows.
- Won back counts each pool once per fix, the newest Done (decision 194 method, S-03).

## 4. Recalibration (ST-10)

**What is recorded per action.** The Done record and its estimate snapshot exist today (N-08, decision 194, with `benchmark_version`). ST-10 adds, per Done fix:

| Fix type | Confirmed when (proposed; open decision on ST-10) | Result read | Sales read | Benchmark it recalibrates | Compared with |
|---|---|---|---|---|---|
| Out of stock | In stock 14 days running | In-stock days | Sales per in-stock day before and after | `brand_loss_share` (needs the brand's sales across its listings) | Untouched listings, same category |
| Buy Box | Authorized seller holds the Buy Box 14 days running (ST-10's example) | Buy Box share, sales rank | Sales per day while withheld and after | `buy_box_lost_share` | Same |
| MAP | Price at or above MAP 14 days running | Price, units | Units before and after | `map_volume_kept` | Same |
| Splintered | Bundle nested under the parent | Parent and child status | Sales before and after | `splintered_lift` | Same |
| Amazon specs | Completeness reaches the field list | Completeness | Sales 60 days before and after | spec lift bands | Same |
| Bullets | Five bullets present | Bullet count | Same | `bullet_lift_per_missing` | Same |
| A+ | A+ present | A+ present | Same | `aplus_lift` | Same |
| Miscategorized | Filed under the likely right type | Product type | Same | `miscategorized_lift` (register: "to be replaced by IntoFocus before-and-after results") | Same |
| Exact official page | Findability reads Exact | Cited brand pages, recommended rate | Brand-site sales (onboarding) | `brand_site_first_year_capture` | Questions no fix touched |
| Outreach placement | Placement verified (E3) | Citations of that site, recommended rate | AI-referred sales (client GA4) | Citation share as influence (proposal line 11) | Same |
| AI lines | n/a (weekly, decision 229) | Recommended rate | AI-referred sales (client GA4) | `ai_unbranded_share`, `ai_branded_share`, `ai_recommendation_conversion` | n/a |
| Any estimated listing | n/a | n/a | Brand-reported sales | `keepa_monthly_sold_multiplier` (still awaiting Brian in the register) | n/a |

Reading stages follow ST-10: fix check at 0 to 2 weeks; recommended rate at 2 to 4 weeks; sales from about 30 days; full result at 60 to 90 days. Nothing shows before 2 weeks.

**Where sales come from.** SP-API or brand-reported sales give a measured result. SmartScout is modelled, and Keepa rank goes through our rank curve, so a result read from them is labeled "observed after the fix (estimated sales)". Today both clients have only modelled sales, so recalibration of sales-based benchmarks waits on onboarding question 4 or SP-API access.

**How a measured result replaces a benchmark.**
1. Each confirmed fix yields an observed lift or share: (change in the fixed listings) minus (change in the untouched comparison).
2. Results are added to the register as an "IntoFocus measured" source on that benchmark, with N fixes, clients and dates. The register test keeps code and register equal, as today.
3. Recommended rule: when N reaches 20 confirmed fixes at full result (a proposed threshold; Brian sets it), the measured median replaces the **mid**. The low and high become the measured 25th and 75th percentiles once N reaches 40 (also proposed); until then they stay as published. Every replacement is proposed to Brian and ships only after he approves (decision 111).
4. A new `benchmark_version` is cut. Live figures move to it. Saved snapshots keep the version they carried and are never rewritten.

**Cadence.**
- Daily: confirmation checks (ST-10).
- Weekly: results move through their reading stages.
- Monthly: an IntoFocus expert reviews new results per benchmark.
- Quarterly, or when a benchmark crosses its N threshold: a register change is proposed to Brian.

**When a measured result disagrees.**
- **On the action.** The trail's "Results so far" shows the estimate carried at Done, the observed result at its stage and the untouched comparison side by side, in plain words: "Estimated $X a month when marked Done. Observed after the fix (day 45): $Y a month. Untouched listings moved Z% over the same days." Neither is hidden.
- **Outside the range.** If the observed result is below the carried low or above the high, the trail says so in one line, and the result goes into that benchmark's monthly review. One result never changes a benchmark.
- **No measurable change.** It reads "No change measured yet", with the comparison. It is never shown as a negative dollar to the client.
- **In the ledger.** Won back uses the observed result once the stage allows (ST-09). If that is lower than the estimate carried, ST-09 already treats the change as a correction with a stored reason ("observed result replaced the estimate"). Brian decides whether that is allowed (decision 7).
- **Too early.** "Too early: first read on {date}" (ST-10 Acceptance).

## 5. Decisions for Brian

| # | Decision | Recommendation | Alternative |
|---|---|---|---|
| 1 | One display pattern everywhere: monthly mid, "a month · analyst estimate", range in the tooltip, click for the Calculation; range only and no hero card when high is more than 10 times low | Approve. Extends decisions 149 and 232 into one rule | Always show the range on screen, no mid |
| 2 | Two kinds, "to win" and "at risk"; totals add only "to win"; "at risk" never totaled | Approve. MAP becomes the first "at risk" figure with no wording change | An "at risk" total under the same overlap rules |
| 3 | Pool tag on every figure: a rollup adds each pool once and never a slice | Approve. It writes down what rules 2, 3, 6 and 7 already do | Keep the rules as prose only |
| 4 | Release line 6 (miscategorized): D-12 exists, so approval 13's hold has lifted | Release for listings flagged Likely only, at the approved 5% / 15% / 25% | Keep held until our own before-and-after results exist |
| 5 | Slices for the remaining AI-side items: source actions by site type, weakest engine or question, rival signals, Actuation confirm items, own-page rewording; range only | Approve. Uses approved rules 6 and 12; no new benchmark | Keep slices only on exact pages and publications, as today |
| 6 | Research for the "at risk" formulas: Buy Box recurrence, other retailers below MAP, a rival gaining, price erosion | Commission one research worker, Buy Box recurrence first (our own Keepa history can measure it) | Leave "at risk" as MAP only until launch closes |
| 7 | Won back when the observed result is lower than the estimate carried | Replace with the observed result as a correction with a stored reason; show both in the trail | Keep won back at the carried estimate and show observed beside it |
| 8 | Confirmation rules per fix type (ST-10's open decision) | Approve the table in section 4 | Set rules one fix type at a time as each reaches 20 Done |
| 9 | Replacement rule: measured median replaces the mid at N = 20 full results; percentiles replace low and high at N = 40 | Approve as a starting point; Brian approves each replacement | Blend measured and published in proportion to N, with no switch point |
| 10 | Pool results across clients for benchmarks | Pool for the register, unnamed (each client's own results show only on its own dashboard) | Per client only; slower, but no cross-client inference |
| 11 | No dollar by design: scores, evidence rows, data health, fact checks until research exists | Approve | Commission research on a fact-check cost (wrong specs, returns) |
| 12 | Rollout order (section 1, line 4) | Approve | Put the AI demand gap first if Brian approves it as a formula sooner |

### Brian Magazu's answers, 9 Dec 2026

- **Display pattern and "to win" vs "at risk" split (rows 1 and 2):** approved. He wants to see it in action.
- **Line 6 (miscategorized, Likely listings only) (row 4):** released. The hold was "until D-12 exists"; D-12 is CURRENT.
- **ST-10 approvals (rows 8 and 9):** when a benchmark reaches 20 measured fixes, a worker opens a PR changing the benchmark register, showing the old and new mid and the 20 results. The PM sends Brian a Slack DM with the link, and Brian approves in the PR. Nothing changes without that. Approved.
- **Pooling across clients (row 10):** approved, internal only, aggregated by industry (for example Musical Instruments) and overall, never in any client's view. If IntoFocus ever shares an aggregate, a floor applies first: at least 5 clients per group, and no figure traceable to one client.
- **Bold estimates:** approved to try a base figure (measured) plus an "AI-forward" figure (IntoFocus's stated assumptions, shown beside the base and never added to it) and an on-screen certainty meter (High = client data, Medium = published measurement, Low = industry benchmark, IntoFocus view = our assumption). Lead at risk shows as a scenario; the Amazon assistant line shows with a Low grade. Engine weighting is approved for the base. Worker 38.8 is drafting these.
- **Other questions in the table remain open.**
