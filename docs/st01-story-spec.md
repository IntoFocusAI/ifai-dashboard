# ST-01 story column: spec for Brian

Worker 37.5, 8 Dec 2026. A written spec; no product code. For Brian Magazu's approval.

**Source:** decision 224 and Brian's clarification (8 Dec 2026, as given to PM37; the text is not yet in `docs/pm23-decisions.md`). On the Balanced map, the left column becomes a story column. The X-22 hover cards (`lib/fender-canvas/hub-slots.ts`, `lib/fender-canvas/hub-slot-picks.ts`) are **replaced**. At load the column tells the Summary story. Hovering or focusing a spoke (Catalog Health, AI Readiness, AI Search Visibility, Competitive Radar) swaps it to that spoke's story.

**Rules this spec keeps:** no figures in a headline (decision 192); shares read "{N} of {M} answers" (192); every AI figure follows the date pill (83); one figure lives in one story only and never repeats a visible map hero (ST-01 Acceptance); dollar figures are labeled "analyst estimate", shown as a monthly middle figure with the range in the tooltip, and open their trail (111, 170, 171); caveats go in tooltips (AGENTS.md "Let the data speak"); no IntoFocus fees, no delegation tiers, no client-name code (X-35). Any wording in quotes is a **draft**. Brian owns the on-screen words.

---

## 1. The story template

The column is today's `.hub-slots` box: 268 px wide, 572 px tall at 1280x720 (PR 416). Text sizes are today's: 11 px labels, 12 to 13 px body, 15 px title, 30 px card figure. Nothing scrolls. Every story, Summary included, uses the same eight slots in the same order.

| # | Slot | What it holds | Height |
|---|---|---|---|
| 0 | Head row | Story name ("Summary" or the spoke name) and the collapse chevron | 22 px |
| 1 | Eyebrow | Brand word (Fender/Squier), date-pill window, engines. 11 px mono, one line | 15 px |
| 2 | Headline | One or two sentences, no figures. 15 px, weight 600, at most 3 lines | 60 px |
| 3 | Evidence rows | 2 or 3 rows. Each: a plain label, then the figure as "{N} of {M}" with its status mark. 2 lines each | 3 x 34 = 102 px |
| 4 | Dollar card | Today's card shape: "Analyst estimate, a month", the middle figure, a label, one context line. Range in the tooltip; click opens the trail | 100 px |
| 5 | Top action card | Rank, a verb-first action (2 lines), one context line with N of M. Click opens the item | 86 px |
| 6 | Why link | "Why" plus where it goes. One line | 18 px |
| 7 | Expert row | ST-07, compact: initials, name, "your IntoFocus expert", "Ask {name}" | 40 px |
| | Gaps | 8 gaps of 4 px | 32 px |
| | **Total** | | **475 px of 572** |

Spare: 97 px. Build limit: 540 px, keeping 32 px for a label one line longer than planned (the spike had 4 px to spare). A story with 2 evidence rows uses 437 px.

**Always fits (Brian Magazu, 10 Dec 2026).** The one or two muted analysis lines above the card are optional and listed in priority order. In the browser the column is measured, and the lowest-priority lines drop until the whole column, head row through expert row, ends inside the visible window, measured again on every resize. The headline, card, dollar strip, action and expert row never drop.

When the dollar and the action are the same item, slot 4 and slot 5 merge into one card (the action card with its dollar), and the space stays empty. Trend chips (ST-02) sit inline after a figure in slot 3 and take no height. Until ST-02 ships there are no chips.

---

## 2. The five stories

Each story: a headline pattern, its evidence rows, ONE dollar figure, ONE top action, and the Why link. "{figure}" means the value comes from live data. Examples use real figure names; no numbers are invented.

### 2.1 Summary (at load)

The cross-dashboard story: where AI sends shoppers and whether Amazon can sell to them.

- **Headline pattern:** the ST-04 template, over product categories until ST-03 groups exist: "AI sends {category shoppers} to {rival}. {Category2 shoppers} still get {brand}." Fallbacks are ST-04's (no clear rival, every category won, under 10 answers).
- **Evidence:**
  1. Headline's lost category: "{brand} named first in {N} of {M} {category} answers"
  2. Headline's won category: same form
  3. "{brand}'s own store holds the Buy Box: {N} of {M} listings with an active offer", shown only when the `seller_type` setting is exactly `brand_led` (not `brandSellerLed()`, which is true for every type except partner_led; not client-name code). Any other seller type shows no third row and no replacement (Brian Magazu, 9 Dec 2026: a partner-led brand does not care)
- **Eyebrow engines:** the count is engines that answered in the window (not engines with a resolved brand). It follows the Engines switch: "8 AI engines" on All, "{N} search engines" on Without API, "{N} API engines" on API only (draft wording; Brian Magazu, 9 Dec 2026). The tooltip lists the engine names.
- **Dollar:** Measured total, a month (see section 4)
- **Top action:** Action Items #1 in the central order
- **Why:** ST-05's Why page for the headline's lost category. Until ST-05 exists: Summary > Briefing

| Slot | Fender | Ledlenser |
|---|---|---|
| Eyebrow | "Fender and Squier · Last 30 days · {engines}" | "Ledlenser · Last 30 days · {engines}" |
| Headline (draft) | "AI sends {category shoppers} to {rival}. {Category2 shoppers} still get Fender." | "AI sends {category shoppers} to {rival}. {Category2 shoppers} still get Ledlenser." |
| Evidence 1 | Fender named first in {N} of {M} {category} answers | Ledlenser named first in {N} of {M} {category} answers |
| Evidence 2 | Same, won category | Same, won category |
| Evidence 3 | None (not brand_led) | Ledlenser's own store holds the Buy Box: {N} of {M} listings with an active offer |
| Dollar | {Measured total ÷ 12}, analyst estimate | {Measured total ÷ 12}, analyst estimate |
| Action | #1 {Action Items first item} | #1 {Action Items first item} |

### 2.2 Catalog Health

The Amazon story: what stops listings from selling.

- **Headline pattern:** "{Largest Catalog Health cost, in plain words} costs {brand} the most on Amazon." The cost is the biggest of the spoke's dollar lines: out-of-stock days, a held-back Buy Box, or splintered listings. Fallback, no dollar line: "{brand}'s Amazon listings are selling as they should."
- **Evidence:**
  1. "Listings out of stock: {N} of {M} monitored listings" (the R-17 read behind line 1)
  2. "Suppressed listings with a price match: {N} of {M}". This explains the Suppressed satellite (why Amazon held the Buy Box) without printing its figure
- **Dollar:** Catalog Health total, a month (P1, section 4)
- **Top action:** the best-ranked Catalog Health item in the central order
- **Why:** Catalog Health > Retail Overview. Later, ST-05's "stores" source

| Slot | Fender | Ledlenser |
|---|---|---|
| Headline (draft) | "{Out-of-stock days} cost Fender the most on Amazon." | "{Out-of-stock days} cost Ledlenser the most on Amazon." |
| Evidence 1 | Listings out of stock: {N} of {M} monitored listings | Same |
| Evidence 2 | Suppressed listings with a price match: {N} of {M} | Same |
| Dollar | {Catalog Health total}, analyst estimate | Same |
| Action | #{rank} {first Catalog Health item} | Same |

### 2.3 AI Readiness

The "can AI read your product facts" story.

- **Headline pattern:** "AI cannot read {brand}'s {weakest content area}." The area is the spoke's largest dollar line: Amazon specs, A+ content, or Amazon bullets. Fallback, no line: "AI can read {brand}'s product facts on Amazon."
- **Evidence:**
  1. "Listings with every required field: {N} of {M}" (D-05 lists; a product type with no list reads Not available* on that listing only, with the asterisk on the figure)
  2. "Listings with A+ content: {N} of {M} live Amazon pages read"
- **Dollar:** AI Readiness total, a month (P1, section 4)
- **Top action:** the best-ranked AI Readiness item (today's `specAction`: brand-site pages with no spec block, else the queue)
- **Why:** AI Readiness > Brand-Site Specs. Later, ST-05's "your site" source

| Slot | Fender | Ledlenser |
|---|---|---|
| Headline (draft) | "AI cannot read Fender's {Amazon specs}." | "AI cannot read Ledlenser's {Amazon specs}." |
| Evidence 1 | Listings with every required field: {N} of {M} | Same, with * where ELECTRIC_LIGHT and ELECTRIC_LANTERN have no list |
| Evidence 2 | Listings with A+ content: {N} of {M} live Amazon pages read | Same |
| Dollar | {AI Readiness total}, analyst estimate | Same |
| Action | #{rank} {first AI Readiness item} | Same |

### 2.4 AI Search Visibility

The "what AI reads about you" story.

- **Headline pattern:** "AI learns about {brand} mostly from {top site type}, not {brand site}." The site type is Citation Ecosystem's largest (stores, guides and blogs, forums, brand-owned). Fallback, brand-owned on top: "AI learns about {brand} mostly from {brand site}."
- **Evidence:**
  1. ~~"Answers that showed sources: {N} of {M} shopping answers"~~ removed (Brian Magazu, 10 Dec 2026): a drill-down in Citation Ecosystem, not a highlight
  2. "Cited links that go to stores: {N} of {M} cited links" (the retailer share the estimates already use)
  3. "Most cited site: {site}, in {N} of {M} answers" (top cited sites chart)
- **Dollar:** AI Search Visibility total, a month (P1, section 4)
- **Top action:** today's `aiBubbleAction`: the best-ranked AI Search item
- **Why:** AI Search Visibility > Citation Ecosystem. Later, ST-05's "AI answers" and "guides and blogs" sources

| Slot | Fender | Ledlenser |
|---|---|---|
| Headline (draft) | "AI learns about Fender mostly from {stores}, not fender.com." | "AI learns about Ledlenser mostly from {stores}, not {brand site}." |
| Evidence 2 and 3 | As above | As above |
| Dollar | {AI Search Visibility total}, analyst estimate | Same |
| Action | #{rank} {first AI Search item} | Same |

### 2.5 Competitive Radar

The "who takes your place, and how" story.

- **Headline pattern:** "{Top rival} is the brand AI names most in place of {brand}. It wins with guides {brand} is missing from." The rival is the one named first most often in unbranded answers (`topCompetitor`), taken from answers, never a list (decision 210). Fallback, no rival led an answer: "No rival is named first in place of {brand}."
- **Evidence:**
  1. "{Top rival} named first in {N} of {M} unbranded answers"
  2. "{Top guide} cited in {N} of {M} answers a rival led" (the outreach slice's largest publication)
- **Dollar:** the outreach slice, a month (approved, section 4)
- **Top action:** the best-ranked Competitive Radar item: today's rival signal, "Publish comparison content on {brand site} for {category} against {rival}"
- **Why:** Competitive Radar > Competitor Wins. Later, ST-05's "rivals' sites" source and ST-06

| Slot | Fender | Ledlenser |
|---|---|---|
| Headline (draft) | "{Top rival} is the brand AI names most in place of Fender. It wins with guides Fender is missing from." | Same, with Ledlenser |
| Evidence 1 | {Top rival} named first in {N} of {M} unbranded answers | Same |
| Evidence 2 | {Top guide} cited in {N} of {M} answers a rival led | Same |
| Dollar | {Outreach slice ÷ 12}, analyst estimate | Same |
| Action | #{rank} Publish comparison content on fender.com for {category} against {rival} | Same, on {brand site} |

**Data check (from `lib/`, no database query):** every figure above is read for both clients today. The Buy Box split is in `minimal-metrics-summary.ts`. Out-of-stock listings are in the R-17 read (`minimal-metrics-retail.ts`). Price match is `priceMatchCounts`. Required fields come from D-05 lists for both clients (decision 221). A+ is `listingContentHeroes`. The citation chain and top sites are A-xx CURRENT for both, with Ledlenser API engines counted (decision 89). `topCompetitor` and `rivalLedSources` come from the run summary. Every dollar line has inputs for both: Ledlenser's measured total and slices are in the proposal tables. Left out because they are not built: the mention figure "named in {N} of {M}" (A-12, TARGET) and a count of Buy Boxes held by unauthorized sellers.

---

## 3. No-repeat matrix

**Visible map heroes:** at rest, the six main bubbles. On hover, the hovered spoke's satellites too. The column never prints these:

| Map hero (never in the column) | Bubble |
|---|---|
| Buy Box Withheld share | Catalog Health (main) |
| Withheld above Amazon's reference price | Suppressed satellite |
| Splintered Listings share | Splintered satellite |
| MAP Leakage share below MAP | MAP satellite |
| Page found share | AI Readiness (main) |
| Exact page share | Findability satellite |
| Specs missing share | Brand-Site Specs satellite |
| Five bullets share | A+ Matrix satellite |
| {brand} leads in Unbranded Discovery | AI Search (main) |
| Branded Consideration | Prompts satellite |
| Product fact check accuracy | Fact check satellite |
| Cited links to brand-owned sites | Citations satellite |
| {rival} lead in {largest-gap category} | Competitive Radar (main) |
| Answers a competitor led | Competitor Wins satellite |
| {brand} leads on the weakest engine | Engines satellite |
| Phase 1 lift (yearly) | Action Items (main) |

**Column figures, one owner each:**

| Figure | Owner |
|---|---|
| Brand named first, headline's lost category | Summary |
| Brand named first, headline's won category | Summary |
| Amazon (or brand store) holds the Buy Box | Summary |
| Measured total, a month | Summary |
| Action Items #1 | Summary |
| Listings out of stock | Catalog Health |
| Suppressed listings with a price match | Catalog Health |
| Catalog Health total, a month | Catalog Health |
| Listings with every required field | AI Readiness |
| Listings with A+ content | AI Readiness |
| AI Readiness total, a month | AI Readiness |
| Cited links that go to stores | AI Search Visibility |
| Most cited site | AI Search Visibility |
| AI Search Visibility total, a month | AI Search Visibility |
| Top rival named first, unbranded | Competitive Radar |
| Top guide in rival-led answers | Competitive Radar |
| Outreach slice, a month | Competitive Radar |

**Clash rule:** a spoke's top action can also be Action Items #1. Then that spoke shows its next-ranked item, so no action appears twice. A unit test checks that no column figure equals a visible hero's text, and that no figure appears in two stories (the spike's exact-text check, extended).

The headline may name a rival or category that a map hero counts. Words are allowed; only the figure may not repeat.

---

## 4. Dollar figures

Every figure is the monthly middle of an annual estimate ÷ 12 (decision 192), labeled "analyst estimate", with the range in the tooltip, and it opens its inputs, sources and formula (decisions 170, 171). Benchmark IDs are in `docs/benchmark-register.md`.

| Story | Figure | Status | Formula | Benchmarks | Strength |
|---|---|---|---|---|---|
| Summary | Measured total | **Approved** (proposal section 5, decision 112) | Phase 1 + (line 8 + line 9) x (1 − retailer share of AI sources) | brand_loss_share, buy_box_lost_share, splintered_lift, spec_lift_*, aplus_lift, bullet_lift_per_missing, content_lift_cap, ai_unbranded_share, ai_branded_share, ai_recommendation_conversion, ai_relative_gap_cap | Medium for listings, Low for the AI part |
| Catalog Health | Catalog Health total | **PROPOSED, needs Brian's approval (P1)** | line 1 + line 2 (R-06) + line 4. MAP stays beside it, never in (overlap rule 2) | brand_loss_share, buy_box_lost_share, splintered_lift | High (line 1) to Medium (line 2) |
| AI Readiness | AI Readiness total | **PROPOSED, needs Brian's approval (P1)** | lines 5 + 7 + bullets, combined under the 30% content cap (overlap rule 3). Brand-site pages (line 10) are a share of the AI lines and stay out (rule 6) | spec_lift_below_70, spec_lift_70_to_84, spec_lift_85_to_99, aplus_lift, bullet_lift_per_missing, content_lift_cap | Low to Medium (lifts are associations) |
| AI Search Visibility | AI Search Visibility total | **PROPOSED, needs Brian's approval (P1)** | (line 8 + line 9) x (1 − retailer share) | ai_unbranded_share, ai_branded_share, ai_recommendation_conversion, ai_relative_gap_cap | Low (AI share is the widest range, 1.5% to 10%) |
| Competitive Radar | Outreach slice | **Approved** (item 5, 30 Nov 2026) | the part of the AI Search gaps in answers a rival led that cite publications: AI rates x brand sales x the 85% of sources the brand's own pages cannot hold | brand_pages_source_share, brand_revenue:{client}, ai_unbranded_share, ai_branded_share, ai_recommendation_conversion | Low: the brand sales base is a public placeholder ($1B global for Fender; $11M judgment for Ledlenser USA) until onboarding |

**P1, Spoke total (the only new rule).** A spoke's figure is the sum of its approved lines, using the approved overlap rules: the same arithmetic as Phase 1 and the measured total, cut by spoke. It adds no new input or benchmark. Range: the lows and the highs added (overlap rule 8, wider than the truth). Weakness: it inherits each line's weakness. Its value is that the figure stays steady and does not jump when a different line becomes the largest.

- **Alternative, already approved:** the X-22 pick, the spoke's single largest monthly line (Brian, 30 Nov 2026). It needs no approval but changes subject when the ranking changes.
- **Tooltip note (draft):** the Radar figure says "part of the AI Search Visibility figure, never added". The Summary figure says "includes Phase 1".

No other new formula is proposed. A category slice of line 8 (pricing the headline's lost category) was considered and dropped: it needs category sales from onboarding (proposal, line 8 "best improvement").

---

## 5. Open decisions for Brian

| # | Decision | Recommendation | Alternative |
|---|---|---|---|
| 1 | Label: "Today" or "This week" | **"Today"** for the pill, and the story name in the head row. Figures are as of now, over the date-pill window shown in the eyebrow. "This week" suggests a 7-day window, which conflicts with the 30-day pill (decision 83) | "This week" (Marc Savy's mockup), if the story refreshes weekly and the eyebrow says so |
| 2 | Trend window | **Follow the date pill**: the chip compares the pill window with the window before it (ST-02; 30 days by default). Decision 83 says every AI figure follows the pill | 8-week change (Marc). Needs an exception to decision 83 and a second window on screen |
| 3 | Collapse width | **1366 px** (PR 416 candidate). Below it the column starts as the "Today" pill carrying the headline. The story fits at 1280x720 with 97 px to spare, but the map is the tight part at that width | Open at every width, since the column no longer scrolls |
| 4 | One dollar figure or a ledger | **One figure per story now.** When ST-09's first fix is confirmed, the Summary's dollar slot becomes the two-figure ledger (Won back, Open) in the same 100 px | Ledger now. Won back would read nothing until a fix is confirmed; there are no real Done items yet (decision 202) |
| 5 | 1 action or 3 | **1.** Three cards need 847 px against 572 px (PR 416) | 3 as compact rows (about 36 px each, no dollar per row), by dropping evidence row 3 |
| 6 | What replaces the old hover behaviour | **Keep X-22's behaviour**: hover or focus swaps the column; it stays until a click outside the bubbles and the column, or until another spoke is hovered; the map slide is unchanged; Escape returns to Summary. Only the four data spokes swap the column (decisions 125 to 127) | Return to Summary when the pointer leaves the spoke, after a short delay. Simpler, but it flickers while the reader moves to the column to click |
| 7 | The expert card | **Compact row (40 px) on every story**: initials, name, "your IntoFocus expert", "Ask {name}". "Hand to {name}" goes on the action card when ST-07 ships. Plan gating is Michaelene Cadiz's call | Full ST-07 card (about 90 px) on Summary only, by dropping evidence row 3 there |

Also for Brian: approve or reject **P1** (section 4), and the headline patterns (section 2), whose words he owns.

---


### Brian Magazu's answers, 8 Dec 2026 (decisions 226-228)

1. Label: **This week**.
2. Trend window: **follows the date pill** (decision 83).
3. Collapse: **start folded below 1366 px**, but the goal is that the hub-and-spoke map and the open story column both fit, with no scroll, on a smaller laptop screen (1280 by 720). The build tries that first and folds only if it cannot fit.
4. Dollars on Summary: **the ledger now**, with both lines: won back to date (from Done records, decision 194; $0 until real fixes are measured) and still open. The won-back line shows the viewer that acting wins money back.
5. Actions: **1 action**; the build tests 3 compact rows.
6. Hover: **returns to Summary when the pointer leaves** the spoke. **Changed by Brian Magazu, 10 Dec 2026:** hovering or focusing a data spoke (Catalog Health, AI Readiness, AI Search Visibility, Competitive Radar) shows its story, and the column **keeps** it after the pointer leaves into empty space, so the reader can move to the column and use its asterisks, links and the Ask pill. Hovering another data spoke switches to that spoke's story. The column returns to Summary only when the reader hovers or focuses Summary, Roadmap or Action Items, or presses Escape. Leaving still ends the hover itself: the satellites close and the map slides back to rest, and no satellite ever overlaps the column (PR 478) or the map controls at the bottom right (the Guided tour pill and the zoom buttons). Keyboard focus and a tap do the same as a hover.
7. Expert: **a slim row on every story**.
8. **P1 Spoke total approved**, and the five headline patterns approved (wording stays Brian's).

## 6. Proposed FDD changes (not made here)

**ST-01** (`docs/fdd/story-layer.md`), stays LATER until Brian approves this spec; then TARGET.

- **Desired**, replace with: "On Balanced, the left column is a story column that replaces the X-22 cards. At load it tells the Summary story; hover or focus on one of the four data spokes swaps it to that spoke's story. Every story uses one template (`docs/st01-story-spec.md` section 1): head row, eyebrow, headline with no figures (ST-04), 2 or 3 evidence rows with N of M, one dollar figure labeled analyst estimate, one top action, a Why link (ST-05), and the expert row (ST-07). A figure appears in one story only and never repeats a visible map hero (spec section 3). Hover behaviour and the slide stay as X-22 ships them. At rest the map is framed clear of the column by panning, never by zooming out. Below the collapse width the column starts as a pill carrying the headline."
- **Acceptance**, add: "Fits 540 px or less at 1280x720 with no scroll for every story, both clients. A unit test proves no column figure repeats a visible hero or another story. Every dollar figure opens its trail."
- **Evidence**, add: "Decision 224 (8 Dec 2026): X-22 cards replaced by the story column. Spec: Worker 37.5, `docs/st01-story-spec.md`. Layout spike: PR 416."
- **Open decision**, replace with: the seven decisions in section 5 and P1.

**X-22** (`docs/fdd/cross-dashboard.md`), stays CURRENT until ST-01 ships.

- **Desired**, replace with: "Replaced by ST-01 (decision 224). When ST-01 ships, the hover cards and their gap, dollar and action picks are removed from Balanced; the central ranking and the per-spoke action pick carry into the ST-01 stories."
- **Open decision:** "None. The row closes when ST-01 ships." At that point Brian decides whether X-22 is deleted or kept as history in the changelog.

**Related:** ST-09's ledger takes the Summary dollar slot (decision 4). ST-04's template table adds the four spoke headline patterns in section 2.

When these edits land, they go in the same pull request as the build, with a `docs/fdd/changelog.md` row and `python3 scripts/fdd-register.py`.
