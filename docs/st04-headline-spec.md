# Story-layer headline: "AI sends {group} to {rival}"

Worker 35.1 proposal for Brian Magazu, 3 Dec 2026, for FDD row ST-04 (`docs/fdd/story-layer.md`).
Nothing here is built. This is the template table Brian approves before ST-04 is built, in the
shape of `docs/briefing-narrative-spec.md`. Figures below were read from live data on 3 Dec 2026
(section "Live-data check").

## Decisions (Brian Magazu, 3 Dec 2026; decisions 192 and 197)

These answer the open questions at the end of this spec and override any text below that differs. The build follows them.

1. **Minimum per group: 10 answers** (today's `MIN_COMPARABLE_RESOLVED`), not 30. Show the data and let the viewer judge it. The extra 10-point margin floor is dropped: a clear loss or win uses today's Behind and On track statuses from `category-standing.ts`. The "Early read" state H1 applies only when no group reaches 10 answers. Confirmed by Brian (decision 197): no 10-point rule; he may revisit after seeing it. The "How this is chosen" tooltip, H6's "under 10" wording and the edge-case tests below change to match: 10 answers, and Behind or On track instead of a 10-point gap.
2. **Group words:** a shopper phrase per category in client settings (for example "acoustic guitar shoppers"), with "{Label} shoppers" as the default.
3. **Brand word:** name the sub-brands the counts include (for example "Fender/Squier").
4. **Figures in the headline:** none. The group chips under it carry the counts.
5. **Dollar period on cards:** monthly, as the hub cards and Briefing show it. The period must be obvious on screen, or explained in a tooltip.
6. **Share format on gap cards:** "55% of 1,727 answers".
7. **Where it shows first:** at the top of Summary > Briefing, below the hero cards, before the Summary Today column (ST-01) exists. Brian may move it after seeing it.

## Purpose

Tell the client the story first and the figures second. One headline names the group of shoppers
where AI recommends a rival instead of the brand, by the widest margin, and the group where AI
still recommends the brand most. Every Today card and every bubble's first tab then leads with one
sentence in the same voice. Every sentence is chosen from live data by rule; no model writes
client-facing text at request time, no prose is written per client, and no code branches on a
client name (X-35).

## Placement and shape

- **Headline:** the first line of the Summary Today column (ST-01), above the group chips (ST-03,
  product categories until buyer groups exist) and the dollar ledger (ST-09). Below the collapse
  width it is the text of the "Today" pill. One or two short sentences, no figures: the group chips
  directly under it carry each group's share with its N of M (ST-01: a figure appears once). The
  headline's tooltip gives the two counts and the rule.
- **Today cards (X-22):** each of the three cards (gap, opportunity, action) gains a lead sentence
  as its first row. The figure the sentence needs appears once, inline, with its N of M; the card
  keeps its status mark and its "Why" link (ST-05). The card no longer prints the same figure again
  as a hero (ST-01).
- **Bubble first tabs:** each bubble's first tab opens with one lead sentence in the same voice,
  from the same pick as the bubble's gap card, so the tab and the card cannot disagree.
- Every AI figure follows the date pill's window (decision 83) and every engine (the hub reads all
  engines). Dollar figures keep "analyst estimate" and open to their trail in Revenue Estimates.
  Caveats live in tooltips. Partial figures keep their asterisk.

## Inputs

All are computed today unless marked **new**. "Fender" means the brand label `Fender/Squier`
(`lead_brand_label`), the label the named-first counts already use.

| Input | Source today | Fender today | Ledlenser today |
| --- | --- | --- | --- |
| Window | `loadAiSelection` with `{ kind: "month" }`, all engines (`lib/ai-search/selection-load.ts`) | Oct 29 to Nov 27, 2026, 13 runs | Oct 27 to Nov 25, 2026, 9 runs |
| Groups | Product categories of the client's own questions: `periodCategoryLeads(calls)` (`lib/ai-search/category-standing.ts`, decision 106). Buyer groups replace them after ST-03 | 5: Acoustics, Electrics, Basses, Amps, Beginner | 5: Flashlights, Headlamps, Kids, Lanterns, Work lights |
| Brand named first per group (N of M) | `CategoryLead.fenderLeads` of `resolved` (`lib/ai-search/category-on-track.ts`) | Acoustics 104 of 1,727; Electrics 2,230 of 3,013; Basses 994 of 1,321; Amps 903 of 1,198; Beginner 322 of 338 | Flashlights 99 of 760; Headlamps 163 of 532; Kids 101 of 257; Lanterns 137 of 305; Work lights 218 of 435 |
| Leading rival per group and its count | `CategoryLead.topRival` from `headlineCompetitorWins` (the brand named most in the answer; the same rival Category Battlecards and Competitor Wins show) | Acoustics Taylor 952; Electrics Ibanez 381; Basses Ibanez 184; Amps Boss 215; Beginner Yamaha 16 | Flashlights Fenix 233; Headlamps Petzl 233; Kids Petzl 112; Lanterns Black Diamond 114; Work lights Streamlight 132 |
| Lead status per group | `CategoryLead.status` (On track, Tied, Behind) | Acoustics Behind; the other four On track | Flashlights, Headlamps, Kids Behind; Lanterns, Work lights On track |
| Margin, points | `CategoryStanding.marginPts`: (brand named first minus rival named first) / resolved x 100 | Acoustics -49.1; Electrics +61.4; Basses +61.3; Amps +57.4; Beginner +90.5 | Flashlights -17.6; Headlamps -13.2; Kids -4.3; Lanterns +7.5; Work lights +19.8 |
| Widest loss / widest win today | `weakestCategoryStanding` / `strongestCategoryStanding` (floor 10 answers today) | Acoustics vs Taylor / Beginner | Flashlights vs Fenix / Work lights |
| Brand named first, all shopping answers | `summarizeRun(snapshot).roles.unbranded` | 4,553 of 7,597 (59.9%) | 718 of 2,289 (31.4%) |
| Brand confirmed when named by the shopper | `summarizeRun(snapshot).roles.branded` | 3,391 of 3,601 (94.2%) | 1,089 of 1,503 (72.5%) |
| Phase 1, monthly middle and range | `loadClientEstimates` then `estimateMonthlyPotential` (`lib/estimates/monthly.ts`) | $142K ($87.1K to $213K) | $4.57K ($1.95K to $8.34K) |
| Largest monthly estimate per bubble | `pickOpportunity(opportunityCandidates(plan, est, spokeId))` (`lib/fender-canvas/hub-slot-picks.ts`). The check below read the estimate lines only, not the plan items' slices; see Live-data check | Catalog Health: out of stock $48.0K, 429 listings. AI Readiness: missing specs $49.8K, 426 listings. AI Search: unbranded gap $3.10K. Radar: no dollar item | Catalog Health: MAP leakage $5.52K, 21 listings. AI Readiness: missing specs $895, 90 listings. AI Search: unbranded gap $492. Radar: no dollar item |
| Worst gap per bubble | `pickGap([...planGapCandidates(plan, spokeId), cardGapCandidate(...)])` | Not read by the check (needs the central plan read) | Not read by the check |
| Best-ranked action per bubble and overall | `commandItems` in Priorities order; per bubble `firstFor(commandItems, spokeId)` (`lib/fender-canvas/hub-slots.ts`); title from `actionTitle` | Not read by the check | Not read by the check |
| AI consequence clause per gap kind | `RANKED_KIND_CLAUSES` (`lib/fender-canvas/briefing-narrative.ts`, approved 23 Nov) | | |
| Group phrase for a sentence ("acoustic guitar shoppers") | **new**: `category_shopper_labels` in client settings (`data/clients/*.json`, beside `category_short_labels`). Default without one: "{Label} shoppers" | Not set | Not set |
| Confirmed fixes and the prior window's status per group | **new**: ST-10 confirmed date and ST-02 window function | Not available | Not available |

## Headline engine rule

The engine is one pure function over the window's group leads (today `CategoryLead[]`, after ST-03
the buyer-group leads, same shape). It names no client.

1. **Comparable group:** at least **30** resolved shopping answers in the window. A group under the
   floor reads "early read" on its chip and never leads the headline (ST-03).
2. **Clear loss:** status Behind, a rival named, and the rival named first in at least **10 points**
   more of the group's answers than the brand. Margin = (rival named first minus brand named first)
   / resolved answers x 100, the same figure `CategoryStanding.marginPts` computes today, sign
   flipped.
3. **Clear win:** status On track and the brand named first in at least 10 points more of the
   group's answers than the top rival.
4. **Pick:** the clear loss with the widest margin, paired with the clear win with the widest
   margin. Ties: wider margin, then more answers, then A to Z by group name (the order
   `category-standing.ts` already uses, so the same group always wins a tie).
5. **Rival name:** only the brand AI named first in the group's stored answers (`topRival`). Never a
   name from settings, a guess, or a page the answers did not cite.

**Why 30 answers and 10 points.** The repo has no Measurement Disclosure Contract document (ST-02
refers to one; `docs/ai-search-truth-contract.md` sets no sample floor). Two rules exist today:
the small-sample mark at 10 resolved answers (`MIN_COMPARABLE_RESOLVED`), and Brian's guardrail for
the 21d focus items, "a gap of 10 points or more, and at least 30 answers" (decision 57). The
headline is the most prominent sentence on the Dashboard, so it takes the stricter of the two, the
one Brian already approved. When ST-02 stores each figure's own wobble, the 10-point floor becomes
"wider than the group's wobble".

## Headline templates by state

`{brand}` is `lead_brand_label`. `{group}` is the group's shopper phrase (plural); it is capitalized
at the start of a sentence. The states are checked in this order; the first that holds wins.

| # | State | Headline |
| --- | --- | --- |
| H0 | No resolved shopping answer in the window | **No AI answers in this window yet.** (chips read Not available*) |
| H1 | Answers exist, but no group reaches 30 | **Early read: AI names {brand} first in {u} of {N} shopping answers.** (tooltip: groups are compared from 30 answers each) |
| H2 | Won back (ST-09): a confirmed fix exists, and a group that was a clear loss in the prior 30 days is On track now, both windows at the floor, same question set | **AI names {brand} first again for {wonGroup}.** then H3's or H4's second clause if one holds: *{LossGroup} still go to {rival}.* else *{brand} leads every group we track.* |
| H3 | Clear loss and clear win | **AI sends {group} to {rival}. {Group2} still get {brand}.** |
| H4 | Clear loss, no clear win (two or more comparable groups) | **AI sends {group} to {rival}. No group clearly goes to {brand} yet.** |
| H5 | Only one comparable group | Clear loss: **AI sends {group} to {rival}.** Clear win: **AI names {brand} first for {group}.** Neither: H6 for that group |
| H6 | No clear rival: no clear loss, and at least one comparable group is not a clear win (Tied, Behind by under 10 points, or On track by under 10) | **AI is split on {group}: no brand is named first in most answers.** plus *{Group2} still get {brand}.* when a clear win exists. {group} is the comparable group with the brand's smallest margin |
| H7 | Every comparable group is a clear win | **AI names {brand} first for every group we track.** *The closest race is {group}, against {rival}.* ({group}: the clear win with the smallest margin) |

H2 cannot fire until ST-02 (prior window per group) and ST-10 (confirmed fixes) exist. Until then
the engine treats it as not holding; tests cover it with a fixture. The won-back headline states
what AI says now; it never claims the fix caused it (hard claim guardrail). The ledger beside it
carries "observed after the fix".

### Headline tooltip (on the headline, not on screen)

| Title | Text |
| --- | --- |
| How this is chosen | Groups are {brand}'s product categories from its own questions, until buyer groups are set. A group is compared once it has 30 or more AI answers to shopping questions that name no brand in the date pill's window. "Sends to" means the rival is named first in at least 10 points more of the group's answers than {brand}: {rival} {r} of {N}, {brand} {b} of {N}. "Still get" means {brand} is named first at least 10 points ahead of the top rival: {b2} of {N2}. Rivals are named only from the answers. |

## Today-card and first-tab lead sentences

Each lead sentence is one line. Numbers are formatted with the app's existing formatters (counts
with thousands separators, percentages whole, money as the hub card shows it). Every dollar sentence
ends with the words "analyst estimate" on the card and opens its trail.

### Gap card (worst gap: X-22 `pickGap`)

| Gap kind | Lead sentence |
| --- | --- |
| A group led by a rival (answers; Radar `rival`, `unbranded_discovery` per group) | AI names {rival} first for {group}: {r}% of {N} answers. |
| Brand's own rate, all shopping answers (AI Search bubble's own card) | AI names {brand} first in {u}% of {N} shopping answers. |
| Branded confirmation (answers that name the brand) | When shoppers name {brand}, AI recommends it in {b}% of {N} answers. |
| One engine lowest (`engine`) | {Engine} names {brand} first in {r}% of {N} answers, the lowest of the engines checked. |
| Questions without the brand (`question`, `questions`) | AI answers {n} of {N} shopper questions without naming {brand}. |
| Wrong facts (`fact_contradictions`) | AI gives conflicting facts about {brand} in {n} of {N} answers checked. |
| Cited pages the brand does not control (`source`, `site`, `own_pages`, `own_wording`) | AI reads {brand}'s own pages in {n} of {N} answers. |
| Out of stock (`out_of_stock`, listings) | {n} of {M} listings are out of stock, so AI stops recommending them. |
| Buy Box withheld (`buy_box`) | {n} of {M} listings are not showing {brand}'s price in the Buy Box. |
| MAP leakage (`map_leakage`) | {n} of {M} offers are below the agreed floor price, so AI can repeat the lower price. |
| Splintered bundles (`splintered_bundles`) | {n} of {M} bundles split their reviews across separate listings. |
| Missing specs (`missing_specs`) | {n} of {M} listings are missing the specs AI compares. |
| No exact official page (`exact_official_product`) | {n} of {M} listings have no matching page on {site}. |
| A+ or bullets (`aplus`, `amazon_bullets`) | {n} of {M} listings give AI less product detail to compare. |
| Independent mentions (`actuation_*`) | {n} of {M} planned independent mentions of {brand} are confirmed. |
| No gap in the bubble | The bubble keeps its own card (X-22) with its own sentence from this table. |

The AI consequence the Briefing uses (`RANKED_KIND_CLAUSES`) goes into the card's tooltip when the
sentence above does not already carry it, so each kind keeps one approved clause.

### Opportunity card (largest monthly analyst estimate: X-22 `pickOpportunity`)

| Line | Lead sentence (then "analyst estimate") |
| --- | --- |
| `out_of_stock` | {$} a month if {n} listings come back in stock. |
| `buy_box` | {$} a month if {n} listings win back the Buy Box. |
| `map_leakage` | {$} a month in retail value (partner-led) / revenue (brand-led) if {n} listings hold the agreed floor price. By `seller_type`, as the Briefing does. |
| `splintered` | {$} a month if {n} bundles share one listing's reviews. |
| `missing_specs` | {$} a month if {n} listings fill in the specs AI compares. |
| `aplus` | {$} a month if {n} listings add A+ content. |
| `amazon_bullets` | {$} a month if {n} listings use all five bullets. |
| `brand_site_pages` (exact pages slice) | {$} a month if {n} products get their own page on {site}. |
| `ai_unbranded` | {$} a month if AI named {brand} first in {target}% of shopping answers. |
| `ai_branded` | {$} a month if AI recommended {brand} in {target}% of answers that name it. |
| `ai_actuation` (outreach slice) | {$} a month if the pages AI cites start naming {brand}. |
| A plan item with monthly dollars | {$} a month if we {action title, lower case first word}. |
| No dollar item (Competitive Radar today, both clients) | The bubble's own card: AI names {brand} first for {group2}: {b}% of {N} answers. |

{n} is the number of listings the line prices (its trail's listing count). {target} is the Good
band the line's trail already names (65% unbranded, 90% branded). After ST-03 the group's question
to listing map can scope a line to one group ("if 3 beginner bundles come back in stock"); until
then the sentences are catalog-wide and never name a group.

### Action card (best-ranked action: `firstFor(commandItems, spokeId)`)

| State | Lead sentence |
| --- | --- |
| An item | #{rank} {action title} |
| No item for the bubble | The bubble keeps its own card: Open {first tab}. |

{rank} is the item's place in the central Priorities order, the same number Action Items shows.
The title is the item's existing `actionTitle`; ST-04 does not reword titles.

### Bubble first tabs

From the canvas narrative (`data/canvas-narrative.json`); only the four data bubbles open cards
(X-22), but every bubble's first tab gets a lead.

| Bubble | First tab | Lead sentence |
| --- | --- | --- |
| Summary | Briefing | The headline (H0 to H7). |
| Catalog Health | Retail Overview | The Catalog Health gap card's sentence. |
| AI Search Visibility | Run Summary | AI names {brand} first in {u}% of {N} shopping answers. When shoppers name {brand}, AI recommends it in {b}% of {M}. |
| AI Readiness | Findability | The AI Readiness gap card's sentence. |
| Competitive Radar | Category Battlecards | AI names {rival} first for {group}: {r}% of {N} answers. (H3's loss group; H6 or H7 wording when there is none) |
| Action Items | Urgent Interventions | #1 {action title} |
| Roadmap | 30-60-90 Days | Days 1 to 30 start with {first action title in the plan's first phase}. |

## Vocabulary

On the story layer: "named first", "AI recommends", "Buy Box", "shopping answers", "answers that
name {brand}", "analyst estimate", "experts in the loop". Never "AEO", "citations", "consensus",
"Unbranded Discovery" or "Branded Consideration" in a story-layer sentence; those terms stay in the
tab tooltips. Brand voice: no contractions, emojis or em dashes. No on-screen qualifier says what a
figure is not; caveats go in the tooltip. "Not available*" and the asterisk stay visible.

## Rules

- Rule-based templates only. No model writes client-facing text at request time.
- No client name in code (X-35): templates use {brand}, {rival}, {group}, {site}. Group phrases live
  in client settings, not code.
- Rival names come only from stored answers (`topRival`), never from the settings competitor list
  or a guess.
- One figure, once: the headline carries none; each card sentence carries the figure it needs, with
  its N of M, and the card does not repeat it as a hero.
- Brian approves every template and every change to the floors before it ships (decision 108).

## Live-data check (3 Dec 2026)

Read live, read-only, through the app's own read functions (`loadAiSelection`,
`periodCategoryLeads`, `weakestCategoryStanding`, `strongestCategoryStanding`, `summarizeRun`,
`loadClientEstimates`, `withAiEstimates`), signed in with the X-16 isolation logins (Org User on
one client each). Script: `scripts/proposals/st04-headline-live-check.ts` (not wired into the app).
No database write.

**Headline today**

| | Fender | Ledlenser |
| --- | --- | --- |
| State | H3 | H3 |
| Loss group | Acoustics: Taylor 952 of 1,727 (55%), Fender/Squier 104 (6%), margin 49 pts | Flashlights: Fenix 233 of 760 (31%), Ledlenser 99 (13%), margin 18 pts |
| Win group | Beginner: Fender/Squier 322 of 338 (95%), margin 90 pts over Yamaha | Work lights: Ledlenser 218 of 435 (50%), margin 20 pts over Streamlight |
| With proposed shopper phrases | **AI sends acoustic guitar shoppers to Taylor. Beginners still get Fender/Squier.** | **AI sends flashlight shoppers to Fenix. Work light shoppers still get Ledlenser.** |
| With the default phrase rule | AI sends Acoustics shoppers to Taylor. Beginner shoppers still get Fender/Squier. | AI sends Flashlights shoppers to Fenix. Work lights shoppers still get Ledlenser. |

Ledlenser's Headlamps (Petzl, 13 pts) is a second clear loss; Kids (Petzl, 4 pts) is Behind but
not a clear loss. Fender's ST-04 example in the FDD ("AI names Yamaha first for beginners: 52% of
120 answers") does not match today's data: Fender/Squier is named first in 322 of 338 beginner
answers and Yamaha in 16. Fender has no kids category in this window.

**Card sentences today** (the parts the check could compute)

| Card | Fender | Ledlenser |
| --- | --- | --- |
| Competitive Radar gap | AI names Taylor first for acoustic guitar shoppers: 55% of 1,727 answers. | AI names Fenix first for flashlight shoppers: 31% of 760 answers. |
| Competitive Radar opportunity (own card) | AI names Fender/Squier first for beginners: 95% of 338 answers. | AI names Ledlenser first for work light shoppers: 50% of 435 answers. |
| AI Search Visibility gap (own card) | AI names Fender/Squier first in 60% of 7,597 shopping answers. | AI names Ledlenser first in 31% of 2,289 shopping answers. |
| AI Search Visibility opportunity | $3.10K a month if AI named Fender/Squier first in 65% of shopping answers. analyst estimate | $492 a month if AI named Ledlenser first in 65% of shopping answers. analyst estimate |
| Catalog Health opportunity | $48.0K a month if 429 listings come back in stock. analyst estimate | $5.52K a month in revenue if 21 listings hold the agreed floor price. analyst estimate |
| AI Readiness opportunity | $49.8K a month if 426 listings fill in the specs AI compares. analyst estimate | $895 a month if 90 listings fill in the specs AI compares. analyst estimate |
| AI Search Visibility first tab | AI names Fender/Squier first in 60% of 7,597 shopping answers. When shoppers name Fender/Squier, AI recommends it in 94% of 3,601. | AI names Ledlenser first in 31% of 2,289 shopping answers. When shoppers name Ledlenser, AI recommends it in 72% of 1,503. |

**Not computed by the check:** the Catalog Health and AI Readiness gap cards, every action card,
the Action Items and Roadmap first tabs, and the plan items' dollar slices (exact pages, outreach)
that can outrank an estimate line in X-22's opportunity pick. All of them need the central plan read
(`assembleRoadmapPlan`: retail, stock, findability, sources and focus reads), which is more than a
throwaway script should rebuild. The opportunity rows above are therefore the largest estimate line
per bubble; the build reads the real X-22 picks from the hub, and its pull request shows every
card for both clients signed in.

## Tests (at build time)

- One unit test per headline state H0 to H7, on fixture leads, including: the 30-answer floor
  (29 and 30), the 10-point floor (9.9 and 10), each tie-break (margin, then answers, then A to Z),
  a Behind group with no named rival, a Tied group, and H2 with and without a remaining loss.
- One test per row of each card table (gap kind, estimate line, action), and a test that fails when
  a `GAP_KINDS` kind or an `EstimateLineId` shown on the hub has no lead sentence (as
  `kindsWithoutClause` does today).
- The default phrase rule and a settings phrase; capitalization at sentence start.
- No client name in the engine: the same fixtures run as both clients' settings, and a scan of the
  new files finds no client or rival name.
- A vocabulary test: no template contains "AEO", "citation", "consensus", "Unbranded Discovery",
  "Branded Consideration", a contraction or an em dash.
- Snapshot tests of the Fender and Ledlenser headlines and cards from stored fixtures, so wording
  changes are deliberate.

## Not in this change

- The Summary Today column itself, the chips, the ledger and the collapse pill (ST-01, ST-03, ST-09).
- Trend chips and the prior-window read (ST-02); H2 stays dormant until ST-02 and ST-10 exist.
- Buyer groups and the question to listing map (ST-03); dollar sentences stay catalog-wide.
- The "Why" page (ST-05) and rival listing rows (ST-06).
- Rewording action titles, gap labels or the Briefing narrative.
- Any database change. The shopper phrases are client settings (`data/clients/*.json`).

## Open questions for Brian

1. **Floors.** Recommend 30 answers per group and a 10-point margin, Brian's decision 57 guardrail,
   until ST-02 stores each figure's wobble. Alternative: the 10-answer small-sample floor the
   Battlecards pickers use today, which lets thinner groups lead.
2. **Group words.** Recommend a short shopper phrase per category in client settings
   ("acoustic guitar shoppers", "beginners", "flashlight shoppers"), set at onboarding and replaced
   by ST-03's group names. Alternative: the default rule "{Label} shoppers" with no settings, which
   reads "Acoustics shoppers".
3. **Brand word.** Recommend the lead brand label ("Fender/Squier"), because the named-first counts
   include Squier. Alternative: the display name ("Fender").
4. **Figures in the headline.** Recommend none on screen: the group chips under it carry each
   share with N of M, and the headline tooltip states both counts. Alternative: one proof line under
   the headline ("Taylor 952 of 1,727 acoustic answers; Fender/Squier 104"), which repeats the chips.
5. **Dollar period on cards.** Recommend the monthly middle figure, as the approved hub cards and
   Briefing show it ("$48.0K a month"). Alternative: yearly, as in the ST-04 example ("$410K a year").
6. **Share format on gap cards.** Recommend your example's form, "55% of 1,727 answers", with the raw
   count in the tooltip. Alternative: "952 of 1,727 answers".
7. **Where the headline shows before ST-01.** Recommend building the engine and tests now and showing
   the headline only when ST-01's column ships. Alternative: show it now as the first line of
   Summary › Briefing, above "What this means for {brand}".

## Build plan

One worker, one pull request, on the higher-reasoning model tier (state selection and fallbacks are
judgment work, as for the Briefing narrative). Files:

- `lib/story/headline.ts` (new, pure functions, no React): group comparison, floors, state pick,
  sentence. About 200 lines.
- `lib/story/today-leads.ts` (new, pure): gap, opportunity and action lead sentences from the
  existing X-22 picks. About 200 lines.
- `lib/client/settings-schema.ts` and `data/clients/*.json`: optional `category_shopper_labels`.
- `scripts/st04-headline.test.ts` and `scripts/st04-today-leads.test.ts`.
- Wiring into the hub cards and first tabs is small and lands with ST-01's column, after its layout
  spike is approved.

Projected cost about $35. FDD: ST-04 Evidence gains the pull request; the status change is proposed
in that pull request for Brian.
