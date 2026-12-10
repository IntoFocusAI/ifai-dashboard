# Two bases for the dollar estimates (proposal, no code)

Worker 38.40 for PM38, 10 Dec 2026. Proposal only: nothing in code, settings or the database changes with this file. Every dollar figure below is an analyst estimate. US only.

## Answer first

Brian agreed on 10 Dec 2026 to two bases. This is how to build them.

1. **Listing fixes (lines 1 to 7) stay on measured Amazon sales.** They win back Amazon sales only. No change to any formula or figure. Google Shopping and Shopify fixes get their own measured bases later, the same way.
2. **The AI lines (8, 9) and every slice of them use one base: estimated US sales of the measured catalog in every store.** Before onboarding: the catalog's Amazon sales in each category ÷ Amazon's share of that category's US sales. At onboarding: the client's own sales by channel replace it.
3. **The $1B and $11M placeholders leave the AI math.** They become the top rung of a "how big could this get" ladder, in the calculation trail only.

Proposed Amazon share benchmarks (low / mid / high), with the evidence in section 3:

| Category | Amazon share of US sales | Evidence strength |
|---|---|---|
| Guitars and basses (electric, acoustic) | 6% / **10%** / 15% | Weak to medium: triangulated, no direct published figure |
| Guitar amplifiers | 6% / **10%** / 15% | Weak: same evidence as guitars |
| Portable lighting (flashlights, headlamps, lanterns, work lights) | 15% / **25%** / 35% | Weak: aggregator figures only |

What changes, a year, mid (low to high):

| | Today | Proposed |
|---|---|---|
| **Fender** line 8 (Unbranded Discovery gap) | $86K ($16K to $323K) on $22.4M Amazon sales | **$862K** ($108K to $5.4M) on $224M all-store sales |
| Fender line 9 (Branded Consideration) | $0, at target (94.8% against 90%) | $0, at target |
| Fender outreach slice, all publications | $1.77M on $1B: **20 times its parent** | $395K, inside its parent |
| Fender exact-pages slice | $274K on $1B: 3 times its parent | $61K, inside its parent |
| **Ledlenser** lines 8 + 9 | $6.5K ($1.2K to $24.5K) on $258K Amazon sales | **$26.2K** ($3.5K to $164K) on $1.03M all-store sales |
| Ledlenser outreach slice, all publications | $111K on $11M: **17 times its parent** | $10.4K, inside its parent |
| Ledlenser exact-pages slice | $3.3K on $11M | $312, inside its parent |
| Phase 1 (lines 1 to 7), both clients | Unchanged | Unchanged |

The AI lines grow because they now price purchases in every store, and the slices shrink because they now sit on the same base as their parent. No slice can exceed its parent again: a test enforces it (section 7).

Four decisions for Brian are in section 8.

---

## 1. The formulas, line by line

Symbols: **A** = measured Amazon sales of the catalog (SmartScout, plus the app's rank-curve estimates where a listing has no SmartScout figure; today's `catalog.annualSales`). **B** = estimated US sales of the measured catalog in every store (the new AI base). **r8**, **r9** = lines 8 and 9 as shares of sales (unchanged: AI share x relative gap x conversion).

| Line or slice | Base | Formula | Change |
|---|---|---|---|
| 1 Out of stock | A, per listing | Unchanged | None |
| 2 Buy Box withheld | A, per listing | Unchanged (80% cap, 24 h rule, Worker 38.28) | None |
| 3 MAP (beside Phase 1) | A, per listing | Unchanged | None |
| 4 Missing specs | A, per listing | Unchanged, inside the 30% content cap | None |
| 5 A+ content, bullets | A, per listing | Unchanged, inside the 30% content cap | None |
| 6 Miscategorized | A, per listing | Unchanged | None |
| 7 Splintered listings | A, per listing | Unchanged | None |
| 8 Unbranded Discovery gap | **B** | B x r8 | Base was A (`estimates.catalog` in `lib/estimates/ai-gap-read.ts`) |
| 9 Branded Consideration | **B** | B x r9 | Base was A |
| Exact brand-site pages (slice) | **B** | B x (r8 + r9) x 15% x sales-weighted share with no exact page x first-year capture | Base was the $1B / $11M placeholder (`aiBase` in `lib/estimates/ai-slices.ts`, lines 127 to 131) |
| Outreach, all publications (slice) | **B** | B x (r8 + r9) x 85% x publications' share of sources in rival-led Unbranded answers | Base was the placeholder |
| Outreach, one publication (slice) | **B** | The same, with one publication's share | Base was the placeholder |
| Enterprise Potential | Ladder (section 5) | Leaves the AI math. Trail only | AI part removed |

**How B is built**

- Before onboarding: B = sum over in-scope categories of (A for that category ÷ Amazon's share of that category's US sales). The low figure divides by the high share, the high figure by the low share, so the range stays honest.
- At onboarding: B = the client's own US sales of the same categories in every channel (go-live inputs, "Annual sales by channel ... ideally split by product category"). The benchmark leaves the formula; the trail names the client as the source.
- "In scope" means the categories we measure: a category with Amazon listings in the monitored catalog. A category the AI questions cover but the catalog does not hold adds nothing to B until its listings are added (decision 2).

## 2. Today's measured inputs

Read 10 Dec 2026 from production (SELECT only) and the app's own figures. The AI rates are my read of the last 30 days of stored answers with the app's question-role rules; the dashboard's date-pill window will differ slightly (Fable read Fender's Unbranded rate at 61% on the screen; see the sensitivity note below).

| Input | Fender | Ledlenser |
|---|---|---|
| A, the catalog's Amazon sales, a year | $22.4M on 1,223 listings (app figure, 23 Nov) | $258K on 229 listings (app figure, 23 Nov) |
| Of which SmartScout-measured | $20.5M on 464 listings | $148K on 31 listings |
| Unbranded Discovery, brand leads | 1,793 of 3,289 (54.5%). Top rival Taylor, 467 (14.2%). Target: 65% | 32 of 938 (3.4%). Top rival Petzl, 190 (20.3%). Target: 20.3%, gap capped at 100% |
| Branded Consideration, brand favored | 974 of 1,027 (94.8%), at target | 435 of 613 (71.0%). Target 90% |
| r8 (low / mid / high) | 0.072% / 0.385% / 1.44% | 0.375% / 2.0% / 7.5% |
| r9 | 0 | 0.10% / 0.54% / 2.01% |
| Publications' share of rival-led sources (23 Nov) | 54.0% (top 3: 23.2%) | 46.7% (top 5: 14.0%) |
| Sales-weighted share with no exact page (23 Nov) | 95.0% | 15.9% |

**A by category** (split by listing title; the catalog's own categories cover only 621 of Fender's 1,223 listings and 90 of Ledlenser's 229, so titles are the better read until Watson finishes categories):

| Fender category | Listings | Share of measured sales | A (mid) | B = A ÷ 10% |
|---|---|---|---|---|
| Electric guitars, incl. packs | 1,104 | 88.6% | $19.8M | $198M |
| Amplifiers | 80 | 10.5% | $2.3M | $23.4M |
| Basses | 16 | 0.8% | $0.17M | $1.7M |
| Acoustic and Acoustasonic | 6 | 0.07% | $16K | $0.16M |
| Other | 17 | 0.09% | $20K | $0.2M |
| **Total** | 1,223 | 100% | **$22.4M** | **$224M** ($149M to $373M) |

| Ledlenser category | Listings | Share of measured sales | A (mid) | B = A ÷ 25% |
|---|---|---|---|---|
| Headlamps | 75 | 78% | $201K | $805K |
| Flashlights | 71 | 9% | $23K | $94K |
| Lanterns | 4 | 6% | $14K | $57K |
| Work and area lights, other | 79 | 7% | $19K | $77K |
| **Total** | 229 | 100% | **$258K** | **$1.03M** ($737K to $1.72M) |

**What changes once Watson adds listings (Fable option B).** Acoustics are 8 of Fender's 39 unbranded questions and about half the answers a rival led, but the catalog holds 6 acoustic listings with $16K of sales. Basses hold 16 listings. When Watson adds Fender's acoustic, bass and amp listings, their Amazon sales join A and B grows by each category's A ÷ 10%. For scale: every $1M of added Amazon sales adds $10M to B (range $6.7M to $16.7M) and about $38K a year to line 8 at today's rate. The size is Not available* until Watson's SmartScout read of Fender's US Amazon sales by category.

**Sensitivity.** At the screen's 61% Unbranded rate (Fable), Fender's line 8 is $29K today and $294K proposed. The rate moves the line far more than the base does; the base moves it tenfold in every case.

## 3. Amazon's share of US sales, by category

No public source states Amazon's share of US guitar, amp or flashlight sales directly. The benchmarks below are triangulated from what is published and labeled accordingly. They can be cut back once the client gives its own figures.

### Guitars, basses and amps: 6% / 10% / 15%

| Evidence | What it says | Strength |
|---|---|---|
| NAMM Global Report, Nov 2025 (2024 data), via [Danville Music](https://danvillemusic.com/blogs/showcase/84-guitar-statistics-for-october-2026-sales-players-used-prices-and-music-stores) | US guitar retail value $1.67B in 2024: electrics (basses included) $840M, acoustics $835M. Guitar amps $169M. "Online retail now accounts for more than 50% of total music products sales"; the top three retailers "take over 60%" | Medium (NAMM, read second-hand) |
| The Music Trades, 2024, via search summaries | North America music products $8.2B in 2024; NAMM puts the US industry at about $8.19B in 2025 ([Forbes, 9 Dec 2026](https://forbes.com/sites/katehardcastle/2026/12/09/holiday-gifts-for-musicians-and-the-8-billion-business-of-making-music), could not open) | Medium |
| [Sweetwater press release](https://www.sweetwater.com/about/press-releases/00580), early 2026 ([Music Inc.](https://www.musicincmag.com/news/detail/sweetwater-reports-record-breaking-2025)) | 2025 revenue $1.86B, mostly online | High |
| [Bloomberg Tax](https://news.bloombergtax.com/international-trade/guitar-center-profit-gets-boost-from-expected-tariff-refund), 2026 | Guitar Center quarterly revenue $635M, about $2.5B a year | High |
| Aggregators ([Gitnux](https://gitnux.org/musical-instruments-industry-statistics/), [WifiTalents](https://wifitalents.com/musical-instrument-industry-statistics/)) | Amazon 12% or 22% of US *online* instrument sales in 2023; 25% of entry-level instrument sales in 2022. They contradict each other and cite no primary source | Weak: context only |
| Fender's own measured sales (production, 10 Dec 2026) | Fender and Squier electric listings: about $20M a year on Amazon, against an $840M US electric market | Our data |

**How the range is built.**
- Top three retailers above 60% of about $8.2B is about $4.9B. Guitar Center ($2.5B) and Sweetwater ($1.86B) are about $4.4B, which leaves the third at $0.5B or more: **6% or more** of US sales. Amazon is the likely third.
- Online is above 50% of sales, and Sweetwater alone is close to half of online. If Amazon holds 15% to 30% of online music sales, it holds **8% to 15%** of all sales.
- Fender's own check: $20M on Amazon is 2.4% of the US electric market. For Amazon's share to be 10%, Fender and Squier would hold about 24% of US electric sales; at 6%, about 40%. Both are plausible for the category leader; above 15% Fender's share would fall to 16% or less, which is low for the leader.
- Amps use the same range. NAMM's $169M amp figure looks narrow (it may cover one product class), so no amp-specific share can be derived. Weak.

### Portable lighting: 15% / 25% / 35%

| Evidence | What it says | Strength |
|---|---|---|
| Market aggregators, 2025 ([IndexBox](https://www.indexbox.io/blog/portable-electric-lamps-usa-brands-2025/), [Dataintelo](https://dataintelo.com/report/global-flashlight-torch-market)) | Amazon about 32.5% of flashlight distribution; about 42% of US *online* flashlight sales in 2025 | Weak: methods not stated |
| Aggregators on headlamps ([Dataintelo](https://dataintelo.com/report/global-camping-and-hiking-headlamp-market)) | Online about 42% of camping and hiking headlamp revenue (global); Amazon, REI and similar sites 45% to 55% of North American units | Weak |

**How the range is built.** If online is 40% to 55% of the category and Amazon holds 40% or more of online, Amazon holds 16% to 30% or more of all sales; the 32.5% distribution figure sits near the top. Headlamps and flashlights take the same value because no source separates them.

**Sanity check, Ledlenser.** B of $1.03M is far below the $11M US placeholder (and the $7M to $17M US entity cross-checks). Either Amazon is a small channel for Ledlenser USA, or the catalog's measured Amazon sales are thin (31 of 229 listings carry SmartScout sales). B prices what we measure; onboarding settles which it is. See decision 3.

### Sources to buy if Brian wants stronger figures

The Music Trades Retail Top 200 (Amazon's place among US music retailers) and Circana's retail panels would replace triangulation with a published figure. Neither is open; cost and access go to the leader who owns tools spend.

## 4. Before and after, per line and total

All figures a year. Lines 1 to 7 are the screen's own and do not move.

**Fender**

| Line | Today, mid (low to high) | Proposed, mid (low to high) |
|---|---|---|
| Phase 1 (lines 1, 2, 4, 5, 7) and lines 3, 6 | About $1.5M (screen, 10 Dec) | Unchanged |
| 8 Unbranded Discovery | $86K ($16K to $323K) | $862K ($108K to $5.4M) |
| 9 Branded Consideration | $0, at target | $0, at target |
| **AI lines total** | **$86K** | **$862K** |
| Exact-pages slice | $274K, on $1B | $61K |
| Outreach, all publications | $1.77M, on $1B | $395K |
| Outreach, top 3 publications | $759K, on $1B | $170K |

**Ledlenser**

| Line | Today, mid (low to high) | Proposed, mid (low to high) |
|---|---|---|
| Phase 1 and lines 3, 6 | Screen figure | Unchanged |
| 8 Unbranded Discovery | $5.2K ($968 to $19.4K) | $20.6K ($2.8K to $129K) |
| 9 Branded Consideration | $1.4K ($260 to $5.2K) | $5.5K ($742 to $34.6K) |
| **AI lines total** | **$6.5K** | **$26.2K** |
| Exact-pages slice | $3.3K, on $11M | $312 |
| Outreach, all publications | $111K, on $11M | $10.4K |
| Outreach, top 5 publications | $33K, on $11M | $3.1K |

The AI lines stay outside Phase 1 and are never added to it. The slices are never added to each other or to Phase 1.

## 5. The "how big could this get" ladder

Shown in Enterprise Potential's calculation trail only, never on a hero card and never in the AI math.

| Rung | Fender | Ledlenser | Source |
|---|---|---|---|
| 1. Measured catalog, Amazon | $22.4M, 1,223 listings | $258K, 229 listings | Measured |
| 2. The brand's full US Amazon sales, every category | Not available* until Watson's SmartScout read | Not available* until Watson's SmartScout read | Measured (SmartScout brand total) |
| 3. Every channel | $1B, FMIC global, every product (2022 CEO quote) | $11M, US placeholder | Public placeholder, replaced by the client's figure at onboarding |

B (the AI base) sits beside rung 1: the same catalog, every US store. Proposed trail wording: "Sales of the catalog we measure, in every US store: $224M (analyst estimate). The brand's full US Amazon sales and its sales in every channel follow as we measure them."

## 6. How onboarding replaces the benchmark

1. The client gives US sales by channel, split by category (go-live inputs, already on the list).
2. B becomes the client's sales of the in-scope categories, every channel. The Amazon share benchmark leaves the formula and stays in the trail as a cross-check: "Amazon's share of your category sales: 12% (yours); category benchmark 10%."
3. The ladder's rung 3 becomes the client's own total. The placeholder disappears.
4. Other countries are measured one by one at onboarding, each with its own AI answers, marketplaces and sales. Every figure on screen stays US until then.

Settings shape (proposal): `revenue_inputs.by_category[]` with `category`, `us_all_channels_usd`, `amazon_usd`, `basis: "client"`, `source_date`. Until then each category carries `basis: "benchmark"` and the benchmark id.

## 7. Test rule: no slice exceeds its parent

A new test (`scripts/ai-slices-parent.test.ts`) asserts, for every client fixture and for low, mid and high:

- exact pages ≤ line 8 + line 9;
- outreach, all publications ≤ line 8 + line 9;
- exact pages + outreach ≤ line 8 + line 9 (15% + 85% = 100%);
- each publication ≤ outreach, all publications; the sum of publications = outreach, all publications;
- the slices and lines 8 and 9 read the same base object (B), so a base change cannot reach one and miss the other.

Today's Fender read fails the second rule by 20 times; the proposal passes all five.

## 8. Decisions for Brian

1. **Approve the Amazon share benchmarks.** Recommend: guitars, basses and amps 6% / 10% / 15%; portable lighting 15% / 25% / 35%; labeled analyst estimate, sources in the register. Alternative: buy the Music Trades Retail Top 200 first and ship the AI lines on A until it arrives (they stay tenfold smaller meanwhile).
2. **What "in scope" means.** Recommend: categories the catalog measures on Amazon; acoustics join when Watson adds the listings. Alternative: price every category the AI questions cover now, with a category Amazon figure from SmartScout for those without listings (bigger at once, but on listings we do not monitor).
3. **When B and the public figure disagree (Ledlenser: $1.03M against $11M).** Recommend: B prices the AI lines; the public figure stays on rung 3 of the ladder; onboarding settles it. Alternative: a floor, B never below a stated share of the public figure, which adds an assumption with no source.
4. **The former-CMO estimate of Fender and Squier's share of FMIC revenue.** Recommend: a cross-check in the trail beside B ("B is about 22% of FMIC's global sales"), not a replacement. Alternative: use it to set B directly (global, all products, so it would still need a US and category split).

## 9. Build plan and cost

| Step | Who | Effort |
|---|---|---|
| 1. Benchmarks `AMAZON_CATEGORY_SHARE` (music, portable lighting) in `lib/estimates/benchmarks.ts` and the register, with the sources above | Builder agent | 0.5 day |
| 2. Category per listing for the base: the catalog category where set, else the title rule above; client settings map categories to benchmark keys | Builder agent | 0.5 day |
| 3. New `lib/estimates/ai-base.ts`: B as a range, by category, with its trail inputs; `basis` benchmark or client | Builder agent | 1 day |
| 4. Lines 8 and 9 read B (`ai-gap.ts`, `ai-gap-read.ts`); slices read the same B (`ai-slices.ts` `aiBase`); trail and tooltip wording | Builder agent | 1 day |
| 5. Enterprise Potential leaves the AI math and becomes the ladder trail; off hero cards | Builder agent | 0.5 day |
| 6. Tests: the parent rule (section 7), register parity, before/after fixtures for both clients | Builder agent | 0.5 day |
| 7. Fender's US Amazon sales by category and brand total (rung 2); categorize the 602 listings; add acoustic, bass and amp listings | Brian Watson | 3 to 5 days (Fable option B), parallel |
| 8. Brian reviews the formulas and the screen; Looms re-recorded after | Brian Magazu | 1 hour |

About 4 builder-agent days, one pull request per two steps; no database change (step 2 reads existing views; a stored category map is an additive migration if Watson prefers one). `lib/ai-search` reads stay untouched, so steps 1 to 6 do not wait on Watson's go. Per-category AI rates (Fable decision 3) fit on top later: each category's rate times its own B.
