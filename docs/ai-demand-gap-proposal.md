# AI demand gap: proposal for Brian

Worker 37.11 (PM37), 8 Dec 2026. Decision 111. **Nothing here is built.** This is a proposed formula for Brian Magazu to approve, change or cut. No code, benchmark register, FDD or UI file changes with it.

Every dollar is an analyst estimate of **sales of the brand's products at retail prices, in the US**. The AI readings cover 8 Nov to 8 Dec 2026. Search volumes were read from DataForSEO (Google Ads, US, English) on 8 Dec 2026.

## 1. The answer

**AI demand gap per month = monthly US shopping searches in the category × AI shopping questions per Google search × the leader's lead over the brand in AI picks × purchases per AI shopping question × the brand's typical price in the category**

Each category is worked out on its own, and the categories are added together. A category where the brand is already the most recommended brand prices at $0.

| Client | Per month (low to high) | Mid per month | Per year (low to high) | Mid per year | Where the gap is |
|---|---|---|---|---|---|
| Fender | $11.9K to $301K | **$85K** | $143K to $3.6M | **$1.02M** | Acoustic guitars only: Taylor is recommended in 842 of 2,132 read answers, the Fender family in 75. Fender leads electrics, basses and amps, so those price at $0. |
| Ledlenser | $909 to $31K | **$8.6K** | $11K to $376K | **$103K** | All four categories. Petzl leads headlamps, Olight flashlights, Milwaukee work lights and BioLite lanterns. |

For scale: Ledlenser's still open is about $5.7K a month today. Its AI demand gap mid is $8.6K a month. Fender's gap is about 11 times its AI Search Unbranded Discovery line (line 8, $90K a year mid in the 17 Nov proposal), because this formula starts from what shoppers search for, not from the Amazon sales we can see.

**How the range is built.** House style: the low uses every low input and the high uses every high input. The widest input is the AI share of shopping research (section 2). The mid is the figure to show.

**What Brian is asked to approve**

| # | Decision | Recommendation |
|---|---|---|
| 1 | The formula above, per category, as a new AI Search figure | Approve |
| 2 | Count only answers the reader has read (status read). Unread answers leave both the count and the total. Rule-9 picks count as "no clear pick" | Approve (section 2, "How the readings are counted") |
| 3 | The leader is the single rival brand recommended most in the category's unbranded questions. A brand that leads its category prices at $0 | Approve |
| 4 | Head-to-head questions narrow the range: low takes off the brand's full head-to-head share, mid half, high none | Approve, or drop it to keep the formula shorter. It lowers Ledlenser's mid by 3.5% and Fender's by 0% |
| 5 | Show the figure per month, at today's demand, if AI recommended the brand as often as the leader. No ramp in the headline | Approve. A first-year ramp is offered as an option in section 5 |
| 6 | Overlap rules 9 to 11 (section 4) | Approve |
| 7 | Four new benchmark-register rows and a Category demand bases table (section 6) | Approve |
| 8 | On-screen label and tooltip (section 6) | Brian owns the wording |

## 2. Every input

| Input | Low | Mid | High | Source | Why it is credible |
|---|---|---|---|---|---|
| **Monthly US shopping searches in the category** | Measured, one value | | | DataForSEO, Google Ads search volume, US, English, read 8 Dec 2026. 5 to 10 head keywords per category, picked from the client's own AI question set (appendix A). The broadest category term ("acoustic guitar", "flashlight") is left out because much of its volume is not shopping. | Google's own keyword-planner volumes; the same source the SEO trade uses. Every keyword and its volume is listed, so an operator can check them in a minute. |
| **AI shopping questions per Google search** | 0.12 | 0.30 | 0.79 | Low: [Ahrefs, 11 Feb 2026](https://ahrefs.com/blog/chatgpt-has-12-percent-of-googles-search-volume/), "ChatGPT gets ~12% of the search volume of Google for things people have traditionally searched for on Google" (ChatGPT alone). Mid: [PYMNTS, Oct 2026](https://www.pymnts.com/report/study/from-prompt-to-purchase-who-wins-the-ai-shopper/), 23% of US consumers name AI as their main starting point for retail research (already in the register). Converted: 23 AI starts for every 77 elsewhere = 0.30. High: [Bain, Apr 2026](https://www.bain.com/insights/your-next-customer-will-find-you-using-ai-now-what/), 44% of online buyers "mostly start their journey in an LLM or split their search" (already in the register). 44 / 56 = 0.79. Cross-check: [Smarty Marketing via PPC Land, 21 May 2026](https://ppc.land/google-still-leads-shopping-searches-as-ai-falls-short-at-7/), 7.3% start shopping searches in ChatGPT (n = 1,295; vendor). | Low is a measured volume comparison; mid and high are surveys already verified in the benchmark register. The conversion from "share of shoppers" to "questions per Google search" is plain: if 23 in 100 start in AI, there are about 23 AI questions for every 77 Google searches. |
| **The leader's lead over the brand in AI picks** | Measured | | | `command.ai_answer_readings`, unbranded discovery questions, status read, 8 Nov to 8 Dec 2026, 8 engines. Leader's picks minus the brand's picks, divided by all read answers in the category (section 3 shows N of M for each). | The dashboard's own readings, with the answer text and quote behind every pick. |
| **Head-to-head credit** (narrows the range) | Take off the brand's full head-to-head share | Half | None | Same readings, head-to-head questions ("Ledlenser H7R vs Petzl Swift RL"), brand picks of read answers | Measured. A shopper told to buy the leader may still ask AI to compare it with the brand; where the brand wins those comparisons, part of the gap comes back. We do not know how many shoppers compare, so the credit sets the range and the mid takes half. |
| **Purchases per AI shopping question** | 1.2% | 2.47% | 3.31% | Low: [Shogun, 2026 to September](https://getshogun.com/benchmarks/ecommerce-conversion-rate), Sports & Outdoors median store conversion 1.20% (803 Shopify stores). Mid: Shogun's all-store median 1.74% × 1.42, because Adobe found AI-referred visits converted 42% better in March 2026 ([TechCrunch, 16 Apr 2026](https://techcrunch.com/2026/04/16/ai-traffic-to-us-retailers-rose-393-in-q1-and-its-boosting-their-revenue-too/), already in the register). High: 1.74% × 1.90, because Adobe found they converted 90% better in September 2026 ([Small Business Trends, 1 Nov 2026](https://smallbiztrends.com/ai-driven-retail-traffic-surges-71-converts-90-better/), already in the register). | The base is a 2026 measured store benchmark; the AI uplift is Adobe's panel of US retail visits. Shogun is a vendor, so the low uses its lowest relevant category. |
| **The brand's typical price in the category** | Catalog 25th percentile | Catalog median | Catalog median | Fender: dealer catalog MAP prices, 8 Oct 2026 (`command.fmic_dealer_catalog`, Fender acoustic guitars, 115 models: $250 / $350 / $350). Ledlenser: brand catalog MAP prices, loaded 4 Nov 2026 (`ledlenser.brand_catalog`): headlamps 31 models $70 / $125 / $125; flashlights 18 models $46 / $90 / $90; work lights 7 models $32 / $48 / $48; lanterns 5 models $50 / $90 / $90 | The brand's own prices. The high does not go above the median, because shoppers lean to cheaper models. |

**How the readings are counted.** Only answers with status read count. Answers the reader has not read, or could not read (error text, failed), leave both the count and the total; they are never counted as a pick. In this window 90% of unbranded answers are read for both clients, so the dashboard's "named most" fallback for unread answers plays no part here. A rule-9 pick is the reader's counting step (the brand named most, at least twice as often as the next), not a sentence that recommends a brand, so it counts as "no clear pick" and stays in the total. Counting rule-9 picks as picks instead moves Fender's mid from $85.4K to $86.9K a month (+1.7%) and Ledlenser's from $8.6K to $8.3K (-3.6%). The one place it matters is Ledlenser's work-light head-to-head (W5R vs Milwaukee): 188 of its 276 read answers are rule-9 picks, nearly all Milwaukee. Under the proposed rule they are no clear pick, and Ledlenser's head-to-head share there is 37 of 276.

**Brand families.** Fender counts Fender, Squier, Jackson, EVH and Gretsch as one brand (the client's portfolio brands). Ledlenser counts Ledlenser and "Led Lenser".

**Categories.** The client's own question categories. Single-question groups join their product category: Fender's "first electric guitar" question and "Fender vs Yamaha for a beginner" join electrics; Ledlenser's kids headlamp question and its two brand head-to-heads (vs Petzl; vs Fenix and Nitecore) join headlamps, and the kids flashlight question joins flashlights.

## 3. Worked examples

Arithmetic: searches × questions per search × lead × purchases per question × price = dollars a month. "Lead" is in percentage points of read answers. The low uses each input's low, the high each input's high.

### Fender

| Category | Read answers (N of M) | Fender family picks | Leader's picks | Lead | Head-to-head: Fender picks of read answers | Searches a month |
|---|---|---|---|---|---|---|
| Acoustics | 2,132 of 2,376 | 75 (3.5%) | Taylor 842 (39.5%) | 36.0 points | 0 of 288 (CD-60S vs Yamaha FG800) | 91,910 |
| Electrics | 4,494 of 4,983 | 1,600 (35.6%) | PRS 766 (17.0%) | Fender leads | 49 of 837 | 56,800 |
| Basses | 1,834 of 2,049 | 742 (40.5%) | Yamaha 398 (21.7%) | Fender leads | 5 of 281 | 34,070 |
| Amps | 1,826 of 2,001 | 645 (35.3%) | Boss 450 (24.6%) | Fender leads | 13 of 553 | 22,070 |

**Acoustics, mid:** 91,910 searches × 0.30 AI questions per search = 27,450 AI questions a month. × 36.0% lead = 9,876 questions where AI picks Taylor and not Fender. × 2.47% purchases per question = 244 purchases. × $350 = **$85,409 a month**.

**Acoustics, low:** 91,910 × 0.12 × 36.0% × 1.2% × $250 = **$11,903 a month**. (Head-to-head credit takes nothing off: Fender won none of its 288 read comparisons.)

**Acoustics, high:** 91,910 × 0.79 × 36.0% × 3.31% × $350 = **$300,604 a month**.

**Fender total:** $11.9K / **$85.4K** / $300.6K a month; $143K / **$1.02M** / $3.61M a year.

**Fender's leads are worth more than its gap.** At the mid, Fender's lead over the runner-up is worth about $84K a month in electrics, $54K in basses and $24K in amps ($162K together). That is context for the trail ("the lead at stake"), not a dollar to add, and its prices are rough (section 6).

### Ledlenser

| Category | Read answers (N of M) | Ledlenser picks | Leader's picks | Lead | Head-to-head: Ledlenser picks of read answers | Searches a month |
|---|---|---|---|---|---|---|
| Headlamps | 1,032 of 1,176 | 184 (17.8%) | Petzl 318 (30.8%) | 13.0 points | 11 of 807 (1.4%) | 37,000 |
| Flashlights | 1,342 of 1,470 | 109 (8.1%) | Olight 170 (12.7%) | 4.5 points | 19 of 276 (6.9%) | 88,490 |
| Work lights | 816 of 882 | 96 (11.8%) | Milwaukee 181 (22.2%) | 10.4 points | 37 of 276 (13.4%) | 33,940 |
| Lanterns | 537 of 588 | 96 (17.9%) | BioLite 138 (25.7%) | 7.8 points | 93 of 269 (34.6%) | 10,610 |

**Headlamps, mid:** 37,000 × 0.30 = 11,052 AI questions. × 12.9% lead (13.0 points less half of the 1.4% head-to-head credit) = 1,426. × 2.47% = 35.2 purchases. × $125 = **$4,400 a month**.

| Category | Low | Mid | High |
|---|---|---|---|
| Headlamps | 37,000 × 0.12 × 12.8% × 1.2% × $70 = $477 | $4,400 | 37,000 × 0.79 × 13.0% × 3.31% × $125 = $15,593 |
| Flashlights | 88,490 × 0.12 × 4.2% × 1.2% × $46 = $249 | 88,490 × 0.30 × 4.4% × 2.47% × $90 = $2,578 | $9,398 |
| Work lights | 33,940 × 0.12 × 9.0% × 1.2% × $32 = $143 | 33,940 × 0.30 × 9.7% × 2.47% × $48 = $1,167 | $4,403 |
| Lanterns | 10,610 × 0.12 × 5.1% × 1.2% × $50 = $39 | 10,610 × 0.30 × 6.5% × 2.47% × $90 = $456 | $1,939 |
| **Ledlenser total a month** | **$909** | **$8,601** | **$31,334** |
| **A year** | $10.9K | **$103K** | $376K |

Headlamps carry half of Ledlenser's gap: the lead is wide (13 points) and the price is the highest of the four.

## 4. Overlap rules

The approved rules 1 to 8 (`docs/dollar-estimates-proposal.md` section 4) stay as they are. Proposed additions, in the same style:

9. **AI demand gap and lines 8 and 9 price one lever from two ends.** Lines 8 and 9 start from the brand's sales; the demand gap starts from shoppers' searches. Both price how often AI recommends the brand. **Never add them.** The demand gap is the AI Search headline. Lines 8 and 9 stay in its trail as the sales-based check until the client's all-channel sales arrive (section 5).
10. **The demand gap sits beside still open and Phase 1, never in them.** Still open and Phase 1 are listing fixes on Amazon sales; the demand gap is position in AI answers. It is shown beside them, as MAP is, and never added to any listing-fix line (out of stock, Buy Box, splintered listings, specs, A+ content, bullets). If Brian later puts it into the measured total or Enterprise Potential in place of lines 8 and 9, the retailer share of AI sources is taken off first (rule 7), because listing fixes already carry the part of an AI answer that sends a shopper to a retailer page.
11. **Shares of the AI lines become shares of the demand gap, still never added.** Brand-site pages, Actuation and Roadmap dollars (rule 6) are today shares of lines 8 and 9. If the demand gap becomes the headline, they become the same shares of the demand gap, category by category, and are still never added. A category where the brand leads prices at $0, and its "lead at stake" figure is context only.

Low and high totals add the lows and the highs (rule 8).

## 5. Weak points and what would tighten them

1. **The AI share of shopping research is the weakest input.** It spans 0.12 to 0.79 AI questions per Google search, a 6.5-fold range, and the mid and high rest on surveys of where shoppers say they start. Ahrefs's 12% is ChatGPT alone, for all topics, so it understates AI shopping across assistants. **Tighten:** a category-level measure of AI question volume when one is published, or the client's own referral and post-purchase survey data ("where did you first hear of us?"), collected at onboarding.
2. **One AI shopping question is treated as one store visit's worth of buying intent.** Store conversion rates measure visits, not questions. A shopper may ask several questions before one purchase (overstates), or buy offline after the answer (understates). **Tighten:** calibrate against the client's numbers at onboarding (point 4).
3. **Searches undercount demand, so the mid is likely low.** Only 5 to 10 head keywords per category are counted, and the broadest term is left out. At the mid, the formula implies about 680 AI-routed acoustic-guitar purchases a month in the US ($2.8M a year), a small slice of US acoustic guitar sales. A paid DataForSEO Labs pull ($0.58) to size the long tail returned mostly duplicate and off-topic keywords (car headlamps, jack-o'-lanterns) and was not used. Google Ads also hides some keywords: "tactical flashlight" and "kids headlamp" returned no volume. **Tighten:** a cleaned long-tail keyword set per category, reviewed once per client.
4. **All-channel revenue should replace every Amazon-only base.** This formula has no Amazon base, but lines 8 and 9, its cross-check, still run on Amazon sales. At onboarding (questions 1 and 3), the brand's all-channel sales by category: (a) replace the Amazon base of lines 8 and 9; (b) give a check on the demand gap: the brand's AI-recommended sales implied by the formula (searches × questions per search × the brand's own pick share × purchases per question × price) should be a believable share of its category sales. If the two methods differ by more than three times, purchases per question is reviewed first.
5. **Small question sets in some categories.** Ledlenser lanterns rest on 2 unbranded questions, work lights on 3. Fender acoustics rest on 10. **Tighten:** at least 5 unbranded questions per category in the next battery revision.
6. **Head-to-head questions do not always face the category leader.** Fender's acoustic comparison is against Yamaha, not Taylor; Ledlenser's lantern comparison is against Black Diamond, not BioLite. The credit is applied anyway, because it only narrows the range. **Tighten:** add one head-to-head against each category's leader.
7. **Catalog prices are list (MAP) prices, not prices weighted by what sells.** **Tighten:** sales-weighted average price by category from the client's own data at onboarding.
8. **No ramp and no growth.** The figure is the gap today if the brand were recommended as often as the leader. It does not grow with AI use (AI-referred retail traffic rose 393% year over year in Q1 2026, Adobe), and it assumes the gap closes in full. **Option for Brian:** if a "won in the first year" figure is wanted, a straight-line close over 12 months gives half the annual figure (Fender $512K, Ledlenser $52K at the mid).

## 6. Proposed register rows, label and tooltip (DRAFT; Brian owns wording)

### Benchmark-register rows

| ID | What it is | Low | Mid | High | Basis | Sources | Verdict | Last checked |
|---|---|---|---|---|---|---|---|---|
| ai_questions_per_search | AI shopping questions per Google shopping search (AI demand gap) | 0.12 | 0.30 | 0.79 | Published sources; mid and high converted from survey shares as share / (1 minus share) | [Ahrefs, 11 Feb 2026](https://ahrefs.com/blog/chatgpt-has-12-percent-of-googles-search-volume/); [PYMNTS, Oct 2026](https://www.pymnts.com/report/study/from-prompt-to-purchase-who-wins-the-ai-shopper/); [Bain, Apr 2026](https://www.bain.com/insights/your-next-customer-will-find-you-using-ai-now-what/); cross-check [Smarty Marketing via PPC Land, 21 May 2026](https://ppc.land/google-still-leads-shopping-searches-as-ai-falls-short-at-7/) | Verified (Ahrefs and PPC Land read 8 Dec 2026; PYMNTS and Bain verified 18 Nov 2026) | 8 Dec 2026 |
| ai_question_purchase_rate | Purchases per AI shopping question (AI demand gap) | 1.2% | 2.47% | 3.31% | Published sources: store conversion base × Adobe's AI-referral uplift | [Shogun, 2026 to September](https://getshogun.com/benchmarks/ecommerce-conversion-rate) (Sports & Outdoors median 1.20%; all-store median 1.74%); [Adobe via TechCrunch, 16 Apr 2026](https://techcrunch.com/2026/04/16/ai-traffic-to-us-retailers-rose-393-in-q1-and-its-boosting-their-revenue-too/) (42% better); [Adobe via Small Business Trends, 1 Nov 2026](https://smallbiztrends.com/ai-driven-retail-traffic-surges-71-converts-90-better/) (90% better) | Verified (Shogun is a vendor; page shows no publication date) | 8 Dec 2026 |
| head_to_head_credit | Share of the brand's head-to-head pick share taken off the lead (AI demand gap) | 100% | 50% | 0% | IntoFocus assumption | None (measured shares; the credit is a judgment) | n/a (no source) | 8 Dec 2026 |
| category_price_low_percentile | The brand's typical price: low uses the 25th percentile of catalog prices, mid and high the median | 25th | 50th | 50th | IntoFocus assumption on the brand's own catalog | Client catalogs (`command.fmic_dealer_catalog`, `ledlenser.brand_catalog`) | n/a (our own data) | 8 Dec 2026 |

Three counting rules belong with these rows in the register text, not as values: only status read counts; rule-9 picks count as no clear pick; the broadest category keyword is left out of searches.

### Category demand bases (new table, like Brand sales bases)

Measured values, kept in each client's settings beside the keyword list, refreshed monthly.

| ID | What it is | Searches a month | Price low / mid | Basis | Sources | Last checked |
|---|---|---|---|---|---|---|
| category_demand:fender:acoustics | US shopping searches, 9 keywords; Fender acoustic catalog price | 91,910 | $250 / $350 | Measured | DataForSEO Google Ads; dealer catalog 8 Oct 2026 (115 models) | 8 Dec 2026 |
| category_demand:fender:electrics | 10 keywords | 56,800 | $450 / $1,080 | Measured | Same (Fender family electrics) | 8 Dec 2026 |
| category_demand:fender:basses | 7 keywords | 34,070 | $500 / $1,150 | Measured | Same | 8 Dec 2026 |
| category_demand:fender:amps | 9 keywords | 22,070 | $492 / $1,370 | Measured | Same | 8 Dec 2026 |
| category_demand:ledlenser:headlamps | 8 keywords | 37,000 | $70 / $125 | Measured | DataForSEO Google Ads; brand catalog 4 Nov 2026 (31 models) | 8 Dec 2026 |
| category_demand:ledlenser:flashlights | 7 keywords | 88,490 | $46 / $90 | Measured | Same (18 models) | 8 Dec 2026 |
| category_demand:ledlenser:work_lights | 8 keywords | 33,940 | $32 / $48 | Measured | Same (7 models) | 8 Dec 2026 |
| category_demand:ledlenser:lanterns | 6 keywords | 10,610 | $50 / $90 | Measured | Same (5 models) | 8 Dec 2026 |

Fender's electrics, basses and amps prices are rough (low: the Squier median, or the Fender 25th percentile for amps; mid: the Fender 25th percentile, or the Fender median for amps). They price nothing today because Fender leads, and are used only for the "lead at stake" context; they would be set properly before any of those categories carries a gap.

### On-screen label and tooltip (DRAFT)

- **Title:** AI demand gap
- **Figure:** $85K a month · range $12K to $301K · analyst estimate
- **One line under it:** Sales a month that go to the brand AI recommends ahead of yours, in categories where a rival leads.
- **Tooltip:** US shopping searches in each category × AI questions per search × the leader's lead in AI picks × purchases per question × your typical price. Counts read answers only. Opens to every input, source and keyword.
- **Trail per category:** searches with the keyword list; AI picks for the brand and the leader as N of M read answers; head-to-head picks as N of M; each benchmark with its link; the arithmetic line from section 3. A category the brand leads shows "Leads: $0" and the lead at stake.

No client fees or IntoFocus pricing appear anywhere in the figure or its trail.

## Appendix A. Keywords and volumes (DataForSEO, Google Ads, US, English, 8 Dec 2026)

| Client | Category | Counted | Keywords counted (searches a month) | Left out |
|---|---|---|---|---|
| Fender | Electrics | 56,800 | best electric guitar 5,400; best electric guitar for beginners 6,600; beginner electric guitar 27,100; best electric guitar under 1000 260; best electric guitar under 500 260; semi hollow electric guitar 9,900; best guitar for blues 720; best guitar for metal 1,900; best jazz guitar 260; electric guitars for sale 4,400 | electric guitar (246,000) |
| Fender | Acoustics | 91,910 | best acoustic guitar 6,600; best beginner acoustic guitar 6,600; travel acoustic guitar 4,400; parlor guitar 5,400; acoustic electric guitar 60,500; best acoustic guitar under 1000 880; best acoustic guitar for fingerstyle 210; best acoustic guitar under 500 720; acoustic guitars for sale 6,600 | acoustic guitar (165,000) |
| Fender | Basses | 34,070 | best bass guitar 2,900; best beginner bass guitar 2,900; 5 string bass 12,100; short scale bass 6,600; best bass guitar for metal 590; best bass guitar brands 880; bass guitars for sale 8,100 | bass guitar (110,000) |
| Fender | Amps | 22,070 | best guitar amp 1,900; headphone guitar amp 3,600; tube amp 12,100; best tube amp 590; modeling amp 1,600; best practice amp 590; best amp for metal 720; best guitar amp brands 90; guitar amps for sale 880 | guitar amp (33,100) |
| Ledlenser | Headlamps | 37,000 | best headlamp 9,900; rechargeable headlamp 9,900; best rechargeable headlamp 1,600; running headlamp 2,900; best headlamp for hiking 1,600; brightest headlamp 9,900; headlamp for work 320; best headlamp for camping 880 | headlamp (33,100); kids headlamp (no volume) |
| Ledlenser | Flashlights | 88,490 | best flashlight 18,100; rechargeable flashlight 27,100; edc flashlight 14,800; keychain flashlight 5,400; brightest flashlight 18,100; high lumen flashlight 4,400; usb c rechargeable flashlight 590 | flashlight (368,000); tactical flashlight and best tactical flashlight (no volume) |
| Ledlenser | Work lights | 33,940 | rechargeable work light 2,900; led work light 4,400; led flood light 9,900; job site light 480; mechanic work light 480; pen light 9,900; penlight 5,400; best work light 480 | work light (12,100) |
| Ledlenser | Lanterns | 10,610 | rechargeable lantern 3,600; best camping lantern 1,000; led lantern 2,900; rechargeable camping lantern 1,900; tent lantern 210; best lantern for camping 1,000 | camping lantern (8,100) |

## Appendix B. How the figures were produced

- **Readings:** `command.ai_answer_readings`, read only, `called_at` 8 Nov to 8 Dec 2026, grouped by prompt key, status, pick and rule. Question types and categories come from `command.ai_answer_reader_calls` and `data/clients/<client>.json` (`prompt_battery`). Fender: 23 to 27 runs; Ledlenser: 24 runs; 8 engines each. Unbranded questions: Fender 39, Ledlenser 14. Head-to-head questions: Fender p02, p12, p16, p20, p22, p23, p30; Ledlenser l05, l12, l18, l21, l24, l26.
- **Search volumes:** one DataForSEO Google Ads search-volume request (75 keywords, $0.09) and eight DataForSEO Labs keyword-suggestion requests ($0.58, not used; see weak point 3). Balance $50.76 before and $50.10 after: **$0.67 spent** of the $2 cap.
- **Prices:** catalog quartiles from `command.fmic_dealer_catalog` (latest report, 8 Oct 2026) and `ledlenser.brand_catalog` (loaded 4 Nov 2026), MAP above $0.
- Nothing was written to the database.
