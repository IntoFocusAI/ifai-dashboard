# AI demand gap: proposal for Brian

Worker 38.8 (PM38). Revision 4, 9 Dec 2026 (revision 3 by Worker 38.2; revisions 1 and 2 by Worker 37.11, 8 to 9 Dec 2026). Decision 111. **Nothing here is built.** This is a proposed formula for Brian Magazu to approve, change or cut. No code, benchmark register, FDD or UI file changes with it.

Every dollar is an analyst estimate of **sales of the brand's products at retail prices, in the US**. The AI readings cover 8 Nov to 8 Dec 2026. Search volumes come from DataForSEO (Google, US, English), read 8 and 9 Dec 2026. Amazon sales are SmartScout, last 12 months, snapshot 7 and 8 Dec 2026.

## What changed in revision 4

Worker 38.8 (PM38), 9 Dec 2026. Brian approved the direction on 9 Dec 2026: weight the engines by where shoppers ask, and show two figures side by side. Revision 3's text below is kept as written; where it says "pooled headline", read "weighted" (decision 12 is approved).

**Why two figures.** The base figure counts only what can be measured today: a shopper sees a recommendation and visits the brand's pages within 7 days. Most of AI's effect leaves no such trail. In 2026 surveys, 93% to 94% of shoppers who used AI checked somewhere else before buying (Google, reviews, a retailer site), and bought there. The base formula behaves as if AI decides about 3.3% of the purchases that follow a category shopping search (section 10). The benchmark register already says 8% today (decision 112). IntoFocus's view, as Brian Magazu decided on 9 Dec 2026, is 20% within 24 months.

1. **Base.** Measured today. Unchanged from revision 3 except that the engines are weighted by where shoppers ask. Ledlenser's weighted figure is new.
2. **AI-forward.** IntoFocus's view: AI answers decide 20% of online purchases in the category within 24 months (range 15% to 30%). Every assumption is named in section 10 and is sourced or marked "IntoFocus view". Shown beside the base, never added to it or to any total.

**The result, a month. Every figure is an analyst estimate. No figure is added to another.**

| Client | Figure | Base, mid (range) | Certainty | AI-forward, mid (range) | Certainty |
|---|---|---|---|---|---|
| Fender | AI demand gap | **$13.4K** ($4.9K to $26.9K) | Medium | **$81.5K** ($61.1K to $122.3K) | IntoFocus view |
| Fender | AI lead at risk (scenario; amps only) | **$5.6K** ($2.1K to $11.2K) | Medium | **$34.1K** ($25.6K to $51.2K) | IntoFocus view |
| Fender | Amazon assistant gap (inside listing fixes) | **$9.5K** ($3.5K to $21.8K) | Low | **$23.8K** ($6.6K to $81.9K): range only on screen | IntoFocus view |
| Ledlenser | AI demand gap | **$1.9K** ($717 to $3.9K) | Medium | **$11.8K** ($8.9K to $17.7K) | IntoFocus view |
| Ledlenser | AI lead at risk | None: leads no category | n/a | None | n/a |
| Ledlenser | Amazon assistant gap (inside listing fixes) | **$103** ($38 to $236) | Low | **$258** ($71 to $885): range only on screen | IntoFocus view |

Certainty grades follow the rule proposed in `docs/certainty-meter-proposal.md`.

**New for Ledlenser.** Weighted by where shoppers ask, its gap is $1.9K a month, 2.2 times the pooled $889. It holds 2.0% to 6.3% of weighted picks in each category against 15.3% to 32.7% for the leader. In flashlights the weighted leader is Fenix, not Olight (section 11).

**The key assumption.** "AI answers decide 20% of online purchases in the category within 24 months." Marked IntoFocus view. Anchors: Bain forecasts that AI agents will account for 15% to 25% of US e-commerce by 2030 ([Bain, 17 Dec 2025](https://www.bain.com/insights/2030-forecast-how-agentic-ai-will-reshape-us-retail-snap-chart/)); 31% of consumers already use AI at some point in a purchase, triple the level 18 months earlier, and in more than half of those purchases AI introduces a brand they would not otherwise have considered ([BCG, 26 Aug 2026](https://www.bcg.com/press/26august2026-consumer-trust-ai-grow-15-points-2030)). Our view puts the middle of Bain's 2030 range two years early.

**Not found.** No survey gives AI use for musical instruments or for outdoor and lighting gear. The one 2026 study with a category split (L.E.K., 13 categories) covers neither. Both clients use the same 20%.

**Brian Magazu's answers, 9 Dec 2026.** All figures above and in section 10 were recomputed with these (Worker 38.17). Recorded as decision 249 in `docs/pm23-decisions.md`.

1. **AI-forward share: 20% within 24 months** as the mid (was 25%). PM38 set the low at 15% and the high at 30%, in proportion to the mid (the low stays at today's survey level; the high is 1.5 times the mid). Those two are PM38's choice, not Brian's. At the old 25% the AI-forward mid was 7.6 times the base; at 20% it is 6.1 times.
2. **Grading rule approved:** a figure takes the grade of its weakest input that matters (an input matters when its low-to-high swing is more than a quarter of the mid).
3. **Approved:** the AI-forward figure replaces the 12-month projection on screen. The projection stays in the trail.

What moved: the gap and the lead at risk scale with the share (x 0.8 at the mid, x 0.75 at the high; the low is unchanged at 15%). The Amazon line scales with its growth multiple (share ÷ 8%): 1.9, 2.5 and 3.8 times. No cap or overlap rule changed any figure; the Amazon line is still range-only on screen (12.4 times wide).

**Decisions for Brian** (rows 18 to 24 in section 1).

DataForSEO: revision 4 spent **$0.00** (no call). Cap $1.00.

## What changed in revision 3

Worker 38.2 (PM38), 9 Dec 2026. Brian asked three things. Revision 2's figures for today and the 12-month projection are unchanged. Three things are new, and one finding changes how to read all of it.

| Brian's ask | What revision 3 proposes | Result | Section |
|---|---|---|---|
| (a) Amazon's own AI shopping assistant (Rufus, renamed Alexa for Shopping in May 2026) | A new line, **Amazon assistant gap**: the brand's Amazon sales on listings with a gap the assistant reads × the share of Amazon sales the assistant adds × the share of those added sales a listing with a gap misses. It is part of the listing-fix dollars. It is shown beside the AI demand gap and never added to it or to Phase 1. | Fender **$9.5K** a month ($3.5K to $21.8K). Ledlenser **$103** ($38 to $236). | 7 |
| (b) Value at risk where the brand leads | A new figure, **AI lead at risk**: the same formula as the gap, pointed the other way. It prices the runner-up drawing even with the brand (the brand loses half its lead). Shown beside the gap, never added. | Fender **$22.2K** a month ($8.2K to $44.5K), which is 21% of the $107K a month AI recommendations bring in electrics, basses and amps. Ledlenser leads no category: no figure. | 8 |
| (c) Ledlenser's Google Analytics | A short onboarding section: which GA measures replace which of the two wide inputs, and a minimum-sample rule. Access was granted to data@intofocus.ai; this worker cannot read it, so no GA figure is in this doc. | No dollar change yet | 9 |

**The result, side by side. None of these is added to another.**

| Client | AI demand gap today, mid (range) a month | 12-month projection of the gap | AI lead at risk today | Amazon assistant gap today |
|---|---|---|---|---|
| Fender | **$4.9K** ($1.8K to $9.9K) | **$8.4K** ($2.5K to $22.7K) | **$22.2K** ($8.2K to $44.5K) | **$9.5K** ($3.5K to $21.8K) |
| Ledlenser | **$889** ($323 to $1.8K) | **$1.5K** ($436 to $4.2K) | None: leads no category | **$103** ($38 to $236) |

Every figure is an analyst estimate.

**The finding that matters most: the lead is already gone on the assistants shoppers use.** The readings pool eight engines with equal weight. Split by engine (appendix C), Fender leads electrics on the five API engines and trails PRS on all three consumer apps: ChatGPT 106 against 195 of 507 read answers, Gemini 56 against 126 of 511, Perplexity 123 against 159 of 483. In basses Fender trails Yamaha on four of eight engines, including all three consumer apps. Ledlenser was picked in 15 of 1,183 read answers on the three consumer apps (1.3%), against 485 of 3,727 across all eight engines (13.0%).

**The one decision for Brian: pool the eight engines equally (today), or weight each engine by where shoppers ask.** Weighted by each assistant's share of AI web traffic (Similarweb: ChatGPT 53.7%, Gemini 26.7%, Claude about 8%, Grok about 3%, Perplexity about 2%), Fender no longer leads electrics or basses:

| Fender | Pooled, equal weight (revision 2 and the headline above) | Weighted by where shoppers ask |
|---|---|---|
| AI demand gap today, mid (range) a month | $4.9K ($1.8K to $9.9K), acoustics only | **$13.4K** ($4.9K to $26.9K): acoustics $5.5K, electrics $4.5K, basses $3.4K |
| AI lead at risk today | $22.2K ($8.2K to $44.5K), three categories | **$5.6K** ($2.1K to $11.2K), amps only |

Recommendation: weight by where shoppers ask. It turns electrics and basses from a lead at risk ($15.4K a month) into a gap ($7.9K a month), which is what the consumer apps show. The headline stays pooled until Brian decides, because revision 2's counting rule (decision 4) was approved on the pooled readings. Ledlenser's weighted gap is not computed here: it needs every rival's picks by engine, which is a small follow-up (section 8).

**Does the evidence support adding Amazon's assistant?** Yes as a separate line, weakly as a dollar. Amazon says more than 400 million customers used it in the 12 months to October 2026 and that it added nearly $12 billion in sales in 2025. Those are Amazon's own attributions; no outside study measures the sales it adds, and Amazon has not updated the dollar figure in 2026. Two inputs of the new line are IntoFocus judgments (section 7).

DataForSEO: revision 3 spent **$0.00** (no call needed). Balance $48.68 before and after (read 9 Dec 2026). It was $48.92 at the end of revision 2; the $0.24 difference is not from this work.

## What changed in revision 2

Kept as written by Worker 37.11.

Brian chose Option 1: rebuild the inputs from the freshest measures, widen the demand base with a cleaned long tail, and add a 12-month projection.

| | Revision 1 | Revision 2 | Why |
|---|---|---|---|
| AI shopping questions per Google search | 0.054 / 0.070 / 0.12 (ChatGPT counts from July 2025) | **0.24 / 0.35 / 0.45** | OpenAI now reports more than 1.7 billion retail and e-commerce prompts a week on ChatGPT (September 2026). Google still says more than a billion shopping times a day (May 2026). The share for other assistants comes from Similarweb. |
| Purchases per AI shopping question | 1.74% / 2.47% / 3.31% (a store conversion rate, used as a stand-in) | **0.088% / 0.16% / 0.25%**, measured in two steps: brand visits per added recommendation × purchases per visit | A 2026 arXiv study (Scrunch AI) measured what one recommendation does: within 7 days it raises visits to the brand's own site by 2.4 points and to its retailer pages by 1.0 point. Adobe and Shopify measured how those visits convert in 2026. Revision 1's stand-in had no measure behind it. |
| Searches in the category | 5 to 10 head keywords | **Cleaned long tail: 5 to 247 keywords per category**, 1.4 to 7.4 times the head-only volume (lanterns 0.9 times) | DataForSEO Labs pull, with off-topic, branded, informational and duplicate keywords removed (appendix A) |
| 12-month projection | None | **Shown beside today's figure, never added**: today × (1 + growth), growth 35% / 71% / 130% | Adobe's measured growth in AI traffic to US retail sites (71% in September 2026) and its holiday 2026 forecast (130%) |
| Target, readings, price | Parity (half the lead), read answers only, catalog median | Unchanged | |

**The result**

| Client | Revision 1, mid a month | **Revision 2 today**, mid (range) a month | High ÷ low | **12-month projection**, mid (range) a month |
|---|---|---|---|---|
| Fender | $9.9K | **$4.9K** ($1.8K to $9.9K) | 5.4 | **$8.4K** ($2.5K to $22.7K) |
| Ledlenser | $1.0K | **$889** ($323 to $1.8K) | 5.7 | **$1.5K** ($436 to $4.2K) |

**Does the evidence support Brian's belief that AI rates are much higher than in 2025?** Partly.
- **Yes on volume and on conversion.** ChatGPT's retail and e-commerce prompts are at least 1.7 billion a week. In mid-2025 its shopping messages were about 0.38 billion a week, though OpenAI measured the two figures with different definitions. AI traffic to US retail sites rose 693% over the 2025 holidays and 393% in Q1 2026 (Adobe). AI visitors went from converting 38% worse than other visitors (March 2025) to 90% better (September 2026).
- **No on growth speed.** Growth is slowing fast: 693%, then 393%, 269% (March), 71% (September 2026). Adobe forecasts 130% for the 2026 holidays.
- **No on share.** AI is still only 0.2% to 0.4% of retail visits (Contentsquare, Similarweb).
- **No on what one recommendation does.** The only study that measured it (Scrunch AI, 2026) finds the effect small, and finds that direct click-through from the assistant is negligible.
- **Net effect on the dollars.** The bigger volumes raise questions per search about five times. The measured effect of one recommendation is about fifteen times smaller than revision 1's stand-in. So the dollar figure falls again.

**The range is just over 5 times, not 3 to 5.** Two measured inputs each carry about a twofold to threefold spread: questions per search (1.9 times) and purchases per question (2.9 times). Neither can be narrowed honestly with public data. The client's own analytics (section 2) would replace both.

**One decision matters most.** If Brian prefers revision 1's store conversion rate as the purchase measure (2.47% per question), Fender's mid would be about $74K a month and Ledlenser's about $13K. The doc recommends the measured figure: it is the only one with a study behind it, and the study calls its own figures lower bounds.

DataForSEO: revision 2 spent $1.06 of its $1.50 cap (balance $49.97 before, $48.92 after). Spend to date across all revisions is about $1.73. The balance also fell by $0.13 between revision 1 and revision 2 with no call from this work; another user of the account may account for that.

## 1. The answer

**AI demand gap per month = monthly US shopping searches in the category × AI shopping questions per Google search × half the leader's lead over the brand in AI picks × purchases per added AI recommendation × the brand's typical price in the category**

**Purchases per added AI recommendation = extra visits to the brand's pages per recommendation × purchases per visit**

Each category is worked out on its own, and the categories are added together. A category where the brand is already the most recommended brand prices at $0.

| Client | Today, per month (low to high) | Today, mid per month | Today, mid per year | 12-month projection, mid per month (low to high) | Where the gap is |
|---|---|---|---|---|---|
| Fender | $1.8K to $9.9K | **$4.9K** | **$59K** ($22K to $119K) | **$8.4K** ($2.5K to $22.7K) | Acoustic guitars only: Taylor 842 vs the Fender family 75 of 2,132 read answers. Fender leads electrics, basses and amps. |
| Ledlenser | $323 to $1.8K | **$889** | **$10.7K** ($3.9K to $22.0K) | **$1.5K** ($436 to $4.2K) | All four categories. Petzl leads headlamps, Olight flashlights, Milwaukee work lights, BioLite lanterns. |

**New in revision 3: two figures shown beside the gap, never added to it or to each other.**

| Client | AI lead at risk today, mid (range) a month | Amazon assistant gap today, mid (range) a month |
|---|---|---|
| Fender | **$22.2K** ($8.2K to $44.5K): electrics $9.3K, basses $6.1K, amps $6.9K. 21% of the $107K a month AI recommendations bring in those categories | **$9.5K** ($3.5K to $21.8K): 258 of 409 selling Amazon listings have a gap the assistant reads |
| Ledlenser | None: leads no category | **$103** ($38 to $236): 24 of 25 selling Amazon listings |

**AI lead at risk per month** = the gap formula with half the brand's lead over the runner-up in place of half the leader's lead over the brand (section 8).

**Amazon assistant gap per month** = the brand's Amazon sales a month on listings with a gap the assistant reads × the share of Amazon sales the assistant adds × the share of those added sales a listing with a gap misses (section 7).

**The 12-month projection** (label on screen: "If AI shopping keeps growing at the measured rate"): today's figure × (1 + growth in AI shopping over the next 12 months), with searches, readings and prices held as they are. Growth: low 35%, if the slowdown continues and the September rate halves; mid 71%, Adobe's latest measured rate (September 2026, year on year); high 130%, Adobe's forecast for the 2026 holidays. The projection is shown beside today's figure and is never added to it or to any total.

**How the range is built.** House style: the low uses every low input and the high every high input. Searches, the AI readings and prices are measured and carry no range.

**What Brian is asked to approve**

| # | Decision | Recommendation |
|---|---|---|
| 1 | The formula above, per category, as a new AI Search figure | Approve |
| 2 | Purchase measure: the measured effect of one recommendation (Scrunch × Adobe and Shopify), not a store conversion rate | Approve. This is the decision that moves the figure most (section 1, "One decision matters most", above) |
| 3 | Target: even with the leader (half the lead) | Approve (unchanged) |
| 4 | Count only answers with status read; rule-9 picks count as "no clear pick" | Approve (unchanged) |
| 5 | Searches: the cleaned long tail per category, refreshed monthly; the broadest category term left out | Approve |
| 6 | The 12-month projection, shown beside and never added | Approve |
| 7 | Head-to-head credit narrows the range (low full, mid half, high none) | Approve, or drop it. It lowers Ledlenser's mid by about 3% and Fender's by 0% |
| 8 | The client's AI-referred sales from its own analytics replace the benchmark inputs once access is granted | Approve (onboarding ask, section 2) |
| 9 | Overlap rules 9 to 11 (section 4) | Approve (unchanged) |
| 10 | Benchmark-register rows and Category demand bases (section 6) | Approve |
| 11 | On-screen label and tooltip (section 6) | Brian owns the wording |
| 12 | **Revision 3, the decision that matters most:** pool the eight engines equally, or weight each engine by where shoppers ask (section 8) | Weight by where shoppers ask. Fender's gap becomes $13.4K a month and its lead at risk $5.6K. Until decided, the headline stays pooled |
| 13 | Revision 3: AI lead at risk, shown beside the gap and never added; exposure is "the runner-up draws even" (section 8) | Approve |
| 14 | Revision 3: Amazon assistant gap as its own AI Search line, marked "inside listing fixes", never added to the demand gap or to Phase 1 (section 7) | Approve |
| 15 | Revision 3: the two new Amazon inputs: share of Amazon sales the assistant adds 1.4% / 1.9% / 2.9%; share a listing with a gap misses 25% / 50% / 75% | Approve or change. Both mids are IntoFocus judgments |
| 16 | Revision 3: Google Analytics measures and the 30-purchase rule (section 9) | Approve (onboarding) |
| 17 | Revision 3: add Amazon's assistant as a ninth engine in the readings | Approve as a follow-up. It would let the Amazon line use measured recommendation share |
| 18 | **Revision 4, the decision that matters most:** the AI-forward share. AI answers decide 20% of online purchases in the category within 24 months (15% low, 30% high). **Decided by Brian Magazu, 9 Dec 2026** (was 25% mid, 40% high) | Decided. It is an IntoFocus view. Each 5 points moves Fender's AI-forward gap by about $20K a month |
| 19 | Revision 4: the bridge from searches to purchases. One category shopping search stands for one store visit, and 1.74% of visits end in a purchase | Approve. It is the store median already used in the base. A category's own rate would replace it |
| 20 | Revision 4: the AI-forward figure replaces the 12-month projection on screen (the projection stays in the trail) | **Decided by Brian Magazu, 9 Dec 2026.** Two figures beside each other are enough; three is clutter |
| 21 | Revision 4: Amazon assistant, AI-forward. Its share of Amazon sales grows by the same multiple as AI shopping generally (8% to 20%, 2.5 times) | Approve or change. The range is 12 times wide, so the screen shows the range only |
| 22 | Revision 4: head-to-head credit (decision 7) is left off the weighted figures, as revision 3 left it off | Approve leaving it off. With it, Fender's base gap is $12.8K and Ledlenser's $1.9K ($1,870) |
| 23 | Revision 4: certainty grades and the grading rule (`docs/certainty-meter-proposal.md`) | Approve there |
| 24 | Revision 4: one AI-forward share for every category until a category survey exists | Approve. No source splits instruments or lighting |

## 2. Every input

| Input | Low | Mid | High | Source | Why it is credible |
|---|---|---|---|---|---|
| **Monthly US shopping searches in the category** | Measured, one value | | | DataForSEO Labs keyword suggestions (Google, US, English, 9 Dec 2026), 1,000 keywords per category, cleaned (appendix A), joined with the head keywords from the Google Ads pull of 8 Dec 2026. Keywords Google treats as synonyms are counted once. | Google volumes; every keyword is listed for review in the client's settings. |
| **AI shopping questions per Google search** | 0.24 | 0.35 | 0.45 | Low: [OpenAI, Sep 2026](https://openai.com/ads/holiday/), "Retail and ecommerce conversations now account for more than 1.7 billion prompts on ChatGPT each week" (OpenAI internal data, 1 to 30 Sep 2026), ÷ [Google, 19 May 2026](https://blog.google/products-and-platforms/products/shopping/google-shopping-cart/), "People shop across Google more than a billion times a day" (7 billion a week) = 0.24, ChatGPT alone. High: ÷ ChatGPT's 53.7% share of generative AI web traffic ([Similarweb via The Decoder, 14 May 2026](https://the-decoder.com/chatgpts-web-traffic-share-dropped-from-78-to-54-in-one-year-as-gemini-quietly-tripled-its-reach/)) = 0.45, every assistant. Mid: midway. | Both counts are each company's own 2026 disclosure; the assistant share is a measured web panel. |
| **Half the leader's lead over the brand in AI picks** | Measured | | | `command.ai_answer_readings`, unbranded questions, status read, 8 Nov to 8 Dec 2026, 8 engines. (Leader's picks minus the brand's) ÷ read answers ÷ 2 | The dashboard's own readings |
| **Head-to-head credit** | Full | Half | None | Same readings, head-to-head questions | Measured shares; the credit is a judgment |
| **Extra visits to the brand's pages per added recommendation** | 3.4% | 5.55% | 7.7% | [Iannelli and Ai, "From Prompt to Purchase", arXiv 2606.10907, revised 31 Aug 2026](https://arxiv.org/html/2606.10907) (Scrunch AI; accepted talk at CJ@KDD 2026). For people with no recent contact with the brand, a recommendation raised visits to the brand's own site by 2.4 points and to its retailer pages by 1.0 point within 7 days (low: 3.4%). It also raised searches for the brand's name on Google by 4.3 points (high counts them as visits: 7.7%; some of those searches end on a page already counted). Mid: midway. | The only measure found of what one AI recommendation does. An opt-in clickstream panel joined to the same people's ChatGPT, Claude and Gemini conversations, compared with matched earlier weeks for the same person. The authors call the figures lower bounds: they cannot see purchases in stores, reading without searching, or anything after 7 days. Scrunch sells AI visibility tools and withholds its sample size. |
| **Purchases per visit** | 2.59% | 2.95% | 3.31% | Base: [Shogun, 2026 to September](https://getshogun.com/benchmarks/ecommerce-conversion-rate), all-store median 1.74%. Low: × 1.49, [Shopify, Q1 2026](https://www.shopify.com/enterprise/blog/ai-search-insights), "AI-referred sessions convert at nearly 50% higher rates than organic search" (chart: 49%). High: × 1.90, Adobe, September 2026, "AI-referred traffic converted 90% better than non-AI traffic" ([Small Business Trends, 1 Nov 2026](https://smallbiztrends.com/ai-driven-retail-traffic-surges-71-converts-90-better/)). Mid: midway. | Two 2026 measures of AI visitors on two large platforms |
| **Purchases per added recommendation** (the two rows above multiplied) | 0.088% | 0.16% | 0.25% | | |
| **The brand's typical price** | Catalog median, one value | | | Fender acoustic guitars $350 (115 models, dealer catalog 8 Oct 2026). Ledlenser headlamps $125, flashlights $90, work lights $48, lanterns $90 (brand catalog 4 Nov 2026) | The brand's own prices |
| **Growth over 12 months** (projection only) | 35% | 71% | 130% | Mid: Adobe, "AI traffic to U.S. retail websites increased 71% year over year in September 2026" (Small Business Trends, above). High: [Adobe, 28 Sep 2026](https://news.adobe.com/news/2026/09/adobe-us-holiday-shopping-season-to-hit-record), "Adobe expects AI traffic to U.S. retail sites this holiday season (measured by shoppers clicking on a link) to rise 130% YoY". Low: half the September rate, if the slowdown continues (693% over the 2025 holidays, then 393% in Q1 2026, 269% in March, 71% in September). | Adobe Analytics, over 1 trillion visits to US retail sites |

**Why not a store conversion rate any more.** Revision 1 treated one AI shopping question as one store visit. The Scrunch study measures the step that was assumed: a recommendation sends about 3 to 8 in 100 people who had no recent contact with the brand to its pages within a week. A conversion rate applies only to those visits. OpenAI's 1.7 billion counts prompts, and one conversation can hold several prompts, which pushes the other way. The two biases partly cancel.

**What was dropped.** The surveys stay dropped (revision 1). Ahrefs (ChatGPT about 12% of Google's search volume, February 2026) is replaced by OpenAI's own September 2026 shopping count. OpenAI's July 2025 "Purchasable Products" share (2.1%) is kept only as the 2025 comparison point.

### The client's own analytics: the preferred input

Once the client grants access, the brand's own AI-referred sales replace searches, questions per search and purchases per recommendation:

**AI demand gap per month = the brand's AI-referred sales a month in the category ÷ the brand's share of AI picks in the category × half the leader's lead ÷ the brand site's share of the brand's online sales**

It counts clicks only, so it is a floor, and it is the brand's own measured number. The Scrunch study's finding that most of a recommendation's effect arrives without a click (through brand searches and retailer visits) is why the formula divides by the brand site's share, and why the trail should say it is a floor.

**Proposed onboarding row (plain language)**

| Ask | What to grant | To whom | Which report | Why |
|---|---|---|---|---|
| AI-referred visits and sales | Viewer (read-only) access to the brand's Google Analytics 4 property for its US store, or a monthly export of the same report from another analytics tool | The IntoFocus account expert's work Google account, sent at kickoff | GA4: Reports > Acquisition > Traffic acquisition, by "Session source / medium", filtered to AI assistants (chatgpt.com, perplexity.ai, gemini.google.com, copilot.microsoft.com, claude.ai), last 90 days, with sessions, purchases and purchase revenue, plus the landing page so visits can be sorted by category | To measure what the brand already earns from AI recommendations, category by category |
| Online sales split | The share of the brand's US online sales made on its own site versus Amazon and other retailers, last 12 months | Same | A one-line answer from finance or e-commerce | To scale the brand-site figure to every place the shopper buys |

**How the readings are counted.** Only answers with status read count. Answers the reader has not read, or could not read, leave both the count and the total. A rule-9 pick is a counting step, not a sentence that recommends a brand, so it counts as "no clear pick" and stays in the total. Counting rule-9 picks as picks moves Fender's mid from $4,920 to $5,003 (+1.7%) and Ledlenser's from $889 to $859 (-3.4%).

**Brand families and categories** are unchanged from revision 1: Fender counts Fender, Squier, Jackson, EVH and Gretsch; single-question groups join their product category.

## 2b. Research: AI usage, shopping share, traffic and conversion, 2026 first

Each figure was read on its source page on 9 Dec 2026 unless marked otherwise.

### (a) AI assistant usage volume

| Figure | Date | Method | Source | Credibility |
|---|---|---|---|---|
| ChatGPT: 18 billion messages a week; 700 million weekly users | July 2025 | OpenAI's own counts | [Chatterji et al., OpenAI / NBER w34255](https://cdn.openai.com/pdf/a253471f-8260-40c6-a2cc-aa93fe9f142e/economic-research-chatgpt-usage-paper.pdf) | High (company data, academic co-authors) |
| ChatGPT: 900 million weekly users (Feb 2026); more than 1 billion (mid-2026) | Feb and Jul to Sep 2026 | OpenAI statements | Press reports ([TechCrunch, 27 Feb 2026](https://techcrunch.com/2026/02/27/chatgpt-reaches-900m-weekly-active-users)); not read on openai.com | Medium. About 1.4 to 1.5 times the July 2025 users |
| ChatGPT's share of generative AI web traffic: 77.6% a year earlier, 53.7% now | May 2026 | Similarweb worldwide web panel | [The Decoder, 14 May 2026](https://the-decoder.com/chatgpts-web-traffic-share-dropped-from-78-to-54-in-one-year-as-gemini-quietly-tripled-its-reach/) | Medium-high. Web only, not apps |
| Gemini app about 950 million to 1 billion monthly users; Google AI Mode over 1 billion monthly users; AI Overviews 2.5 billion | Q2 to Q3 2026 | Alphabet statements | Secondary aggregators only; not verified on Alphabet's pages | Low until verified. Monthly users, not questions |
| Google: "People shop across Google more than a billion times a day" | 19 May 2026 (same wording Oct 2024) | Google's own count, undefined unit | [Google](https://blog.google/products-and-platforms/products/shopping/google-shopping-cart/) | Medium. A floor ("more than"), unchanged wording for two years |
| Perplexity, Copilot, Claude 2026 query volumes | | | No verified 2026 figure found | n/a |

### (b) Shopping share of AI questions

| Figure | Date | Method | Source | Credibility |
|---|---|---|---|---|
| More than 1.7 billion retail and e-commerce prompts a week on ChatGPT; about 43% of shopping conversations compare and evaluate options | 1 to 30 Sep 2026; 21 Sep to 18 Oct 2026 | OpenAI internal data | [OpenAI ads page](https://openai.com/ads/holiday/) | Medium-high. Primary, but marketing material with a broad definition |
| US product-search activity on ChatGPT up 52% over the 2025 holidays against October; 94% on Black Friday | Nov to Dec 2025 | OpenAI internal data | Same page | Medium-high. Seasonal, not year on year |
| "Purchasable Products" about 2.1% of ChatGPT messages (about 0.38 billion a week) | July 2025 | OpenAI classifier on 1.1 million sampled conversations | OpenAI / NBER paper, Figure 9; the text names the category but does not print the share | Medium. Not checked in text |
| More than 84 million US shopping questions a week across ChatGPT, Perplexity, Rufus and others | 5 Nov 2025 | Stackline's own tracking, "any question with retail purchase intent" | [Stackline](https://www.stackline.com/news/chatgpt-is-becoming-a-shopping-destination-the-ai-platform-receives-over-84-million-shopping-questions-from-u-s-consumers-every-week) | Low-medium. Vendor, method not shown |

### (c) AI-referred retail traffic and growth

| Figure | Date | Method | Source | Credibility |
|---|---|---|---|---|
| AI traffic to US retail sites +693% (2025 holidays), +393% (Q1 2026), +269% (March 2026, 12 months) | Jan to Apr 2026 | Adobe Analytics, over 1 trillion US retail visits, clicks only | [TechCrunch, 16 Apr 2026](https://techcrunch.com/2026/04/16/ai-traffic-to-us-retailers-rose-393-in-q1-and-its-boosting-their-revenue-too/) | High |
| +71% year on year | September 2026 | Adobe Analytics | [Small Business Trends, 1 Nov 2026](https://smallbiztrends.com/ai-driven-retail-traffic-surges-71-converts-90-better/) | High (secondary report of Adobe) |
| Forecast +130% for 1 Nov to 31 Dec 2026 (Thanksgiving +159%, Black Friday +95%, Cyber Monday +88%) | 28 Sep 2026 | Adobe forecast | [Adobe release](https://news.adobe.com/news/2026/09/adobe-us-holiday-shopping-season-to-hit-record) | High as a forecast |
| Gen AI 0.4% of retail e-commerce visits, +203% in a year | 2026 report, undated | Similarweb panel, worldwide | [Similarweb](https://www.similarweb.com/corp/reports/state-of-ecommerce-2026/) | Medium-high |
| AI-referred traffic 0.2% of all visits, +632% year on year | Report of 3 Apr 2026 (2025 data) | Contentsquare, 99 billion sessions, 6,500 sites | [Contentsquare](https://contentsquare.com/blog/ai-referred-traffic/) | Medium-high (vendor, large panel) |
| AI-referred sessions on Shopify stores 8x, orders nearly 13x year on year | Q1 2026 | Shopify platform data | [Shopify](https://www.shopify.com/enterprise/blog/ai-search-insights) | Medium-high (sample not disclosed) |

### (d) Conversion of AI-referred visits

| Figure | Date | Method | Source | Credibility |
|---|---|---|---|---|
| AI visits converted 38% worse (Mar 2025) and 9% worse (Aug 2025); 42% better (Mar 2026) and 90% better (Sep 2026); revenue per visit 83% higher (Sep 2026) | 2025 to 2026 | Adobe Analytics | TechCrunch and Small Business Trends, above | High |
| AI-referred sessions convert nearly 50% better than organic search; order value 14% higher | Q1 2026 | Shopify platform data | Shopify, above | Medium-high |
| AI-referred traffic converted at 1.3% in 2025 (0.8% in 2024), below email at 1.9% | 2025 | Contentsquare, 99 billion sessions | Contentsquare, above | Medium-high. **Contrary:** below a mature channel |
| ChatGPT traffic underperformed every traditional channel except paid social, Aug 2024 to Jul 2025 | 2025 data, published 2026 | 973 stores, peer-reviewed | [Kaiser and Schulze, Marketing Science](https://pubsonline.informs.org/doi/full/10.1287/mksc.2025.0489) (in the register; journal page not opened) | High for its period. **Contrary**, but older than Adobe's turn |
| A recommendation raises own-site visits +2.4 points, retailer-page visits +1.0 point and same-name Google searches +4.3 points within 7 days; "Direct click-through is negligible"; 20.7% of ChatGPT users clicked any outbound link | Revised 31 Aug 2026 | Clickstream panel joined to assistant conversations, matched earlier weeks | [arXiv 2606.10907](https://arxiv.org/html/2606.10907) | Medium. Careful method, vendor authors, sample withheld, lower bounds |

**Verdict.** Volumes are much higher than in 2025, conversion has turned positive, and growth in AI traffic is still strong. Growth is slowing quickly, AI's share of retail visits is still well under 1%, and the measured effect of a single recommendation is small. The data supports "much more AI shopping than in 2025". It does not support "AI shopping is still accelerating", or "each AI recommendation is worth a store visit".

## 3. Worked examples

Arithmetic: searches × questions per search × half the lead × purchases per added recommendation × price = dollars a month.

### Fender

| Category | Read answers (N of M) | Fender family picks | Leader's picks | Half the lead | Searches a month (keywords) |
|---|---|---|---|---|---|
| Acoustics | 2,132 of 2,376 | 75 (3.5%) | Taylor 842 (39.5%) | 18.0 points | 136,410 (21) |
| Electrics | 4,494 of 4,983 | 1,600 (35.6%) | PRS 766 (17.0%) | Fender leads: $0 | 161,420 (49) |
| Basses | 1,834 of 2,049 | 742 (40.5%) | Yamaha 398 (21.7%) | Fender leads: $0 | 98,970 (21) |
| Amps | 1,826 of 2,001 | 645 (35.3%) | Boss 450 (24.6%) | Fender leads: $0 | 163,500 (137) |

**Acoustics, mid:** 136,410 searches × 0.35 = 47,744 AI shopping questions a month. × 18.0 points = 8,589 more recommendations for Fender at parity. × 0.16% purchases per added recommendation (5.55% visit the brand's pages × 2.95% buy) = 14.1 purchases. × $350 = **$4,920 a month**.

**Low:** 136,410 × 0.24 × 18.0% × 0.088% × $350 = **$1,838**. (Fender won none of its 288 read head-to-head comparisons, so the credit takes nothing off.) **High:** 136,410 × 0.45 × 18.0% × 0.25% × $350 = **$9,887**.

**Fender total today:** $1.8K / **$4.9K** / $9.9K a month; $22K / **$59K** / $119K a year. **Projection:** $2.5K / **$8.4K** / $22.7K a month.

**The lead at risk** (shown beside, never added): if the runner-up drew even, Fender would lose about $9.3K a month in electrics, $6.1K in basses and $6.9K in amps at the mid ($22.2K together; range $8.2K to $44.5K). Revision 3 makes this a proposed figure of its own (section 8). Those categories' prices are rough (section 6).

### Ledlenser

| Category | Read answers (N of M) | Ledlenser picks | Leader's picks | Half the lead | Head-to-head: Ledlenser picks of read answers | Searches a month (keywords) |
|---|---|---|---|---|---|---|
| Headlamps | 1,032 of 1,176 | 184 (17.8%) | Petzl 318 (30.8%) | 6.5 points | 11 of 807 | 98,680 (143) |
| Flashlights | 1,342 of 1,470 | 109 (8.1%) | Olight 170 (12.7%) | 2.3 points | 19 of 276 | 283,590 (102) |
| Work lights | 816 of 882 | 96 (11.8%) | Milwaukee 181 (22.2%) | 5.2 points | 37 of 276 | 72,650 (247) |
| Lanterns | 537 of 588 | 96 (17.9%) | BioLite 138 (25.7%) | 3.9 points | 93 of 269 | 9,610 (5) |

**Headlamps, mid:** 98,680 × 0.35 = 34,538 AI questions. × 6.45 points (after half the head-to-head credit) = 2,228. × 0.16% = 3.6 purchases. × $125 = **$455 a month**.

| Category | Low | Mid | High |
|---|---|---|---|
| Headlamps | 98,680 × 0.24 × 6.40% × 0.088% × $125 = $169 | $455 | 98,680 × 0.45 × 6.49% × 0.25% × $125 = $922 |
| Flashlights | $116 | 283,590 × 0.35 × 2.19% × 0.16% × $90 = $321 | $667 |
| Work lights | $34 | 72,650 × 0.35 × 4.86% × 0.16% × $48 = $97 | $209 |
| Lanterns | $5 | 9,610 × 0.35 × 3.23% × 0.16% × $90 = $16 | $39 |
| **Ledlenser today, a month** | **$323** | **$889** | **$1,837** |
| **A year** | $3.9K | **$10.7K** | $22.0K |
| **12-month projection, a month** | $436 | **$1,521** | $4,225 |

The lanterns figure is small partly because the long-tail pull for "lantern" returned mostly jack-o'-lanterns and decorative lanterns; only 5 camping-lantern keywords survived cleaning.

## 4. Overlap rules

The approved rules 1 to 8 (`docs/dollar-estimates-proposal.md` section 4) stay as they are. Proposed additions, in the same style:

9. **AI demand gap and lines 8 and 9 price one lever from two ends.** Lines 8 and 9 start from the brand's sales; the demand gap starts from shoppers' searches (or, once access is granted, from the brand's AI-referred sales). Both price how often AI recommends the brand. **Never add them.** The demand gap is the AI Search headline. Lines 8 and 9 stay in its trail as the sales-based check until the client's all-channel sales arrive (section 5).
10. **The demand gap sits beside still open and Phase 1, never in them.** Still open and Phase 1 are listing fixes on Amazon sales; the demand gap is position in AI answers. It is shown beside them, as MAP is, and never added to any listing-fix line (out of stock, Buy Box, splintered listings, specs, A+ content, bullets). If Brian later puts it into the measured total or Enterprise Potential in place of lines 8 and 9, the retailer share of AI sources is taken off first (rule 7), because listing fixes already carry the part of an AI answer that sends a shopper to a retailer page.
11. **Shares of the AI lines become shares of the demand gap, still never added.** Brand-site pages, Actuation and Roadmap dollars (rule 6) are today shares of lines 8 and 9. If the demand gap becomes the headline, they become the same shares of the demand gap, category by category, and are still never added. A category where the brand leads prices at $0, and its "lead at stake" figure is context only.

12. **AI lead at risk sits beside the gap, never in it (revision 3).** One category has a gap or a lead at risk, never both. The two are different events (gaining on a leader, losing to a runner-up), so they are never added to each other or to any total. The lead at risk is a share of AI-recommended sales today, which is context only.
13. **The Amazon assistant gap is inside the listing fixes (revision 3).** It is the part of the out of stock, Buy Box, specs, A+ content and bullets dollars that arrives through Amazon's assistant. It is shown as its own line under AI Search, marked "inside listing fixes", and never added to Phase 1, still open, the measured total or Enterprise Potential.
14. **The Amazon assistant gap and the AI demand gap are never added (revision 3).** They count different assistants (inside Amazon, outside Amazon), with a small overlap: a shopper recommended the brand outside who then visits Amazon. The Amazon assistant gap is never added to lines 8 and 9 either; the AI share behind those lines already uses Amazon's assistant as its floor.

Low and high totals add the lows and the highs (rule 8).

The 12-month projection follows the same rules: it sits beside today's figure and is never added to it, to still open, to Phase 1 or to any total.

## 5. Weak points and what would tighten them

1. **Purchases per added recommendation is the weakest input, and it decides the figure.** It rests on one 2026 study by a company that sells AI visibility tools, with its sample withheld. The figures measure visits within 7 days among people with no recent contact with the brand, and the authors call them lower bounds. Revision 1's stand-in (2.47%) gives figures about 15 times higher. **Tighten:** the client's analytics; a second published measure of what a recommendation does.
2. **Questions per search compares two broad company counts.** OpenAI counts prompts in retail and e-commerce conversations (several prompts can make one conversation). Google counts "shopping times" without defining the unit. Both are worldwide and are applied to US searches. **Tighten:** the client's analytics replace this input.
3. **The long tail is cleaned by rules, not by hand.** Rules removed off-topic, branded, informational and duplicate keywords; a reviewer should check each client's list once. The lantern pull failed (jack-o'-lanterns), so lanterns rest on 5 keywords. Amps include bass amps, which Fender sells. Flashlights include weapon lights, which Ledlenser does not make.
4. **The projection assumes growth in AI clicks (Adobe) equals growth in AI questions,** and holds Google searches flat. Growth has slowed every quarter since the 2025 holidays.
5. **All-channel revenue should replace every Amazon-only base.** This formula has no Amazon base; lines 8 and 9, its cross-check, still run on Amazon sales. At onboarding the brand's all-channel sales by category replace that base and give a check on this figure.
6. **Small question sets** (Ledlenser lanterns 2 unbranded questions, work lights 3) and **head-to-heads that do not face the leader** (Fender acoustics vs Yamaha; Ledlenser lanterns vs Black Diamond). **Tighten:** at least 5 unbranded questions and one head-to-head against the leader per category.
7. **Catalog prices are list (MAP) prices.** At the 25th-percentile price, Fender's mid would be $3.5K and Ledlenser's about $495.
8. **No ramp.** A straight-line close over 12 months gives half the annual figure (Fender $29.5K, Ledlenser $5.3K at today's mid).

**Added in revision 3**

9. **The pooled readings hide a split by engine.** Fender leads electrics and basses on the API engines and trails on the consumer apps; Ledlenser is nearly absent from the consumer apps (appendix C). Equal weight for eight engines overstates both brands' share where shoppers ask. **Tighten:** decision 12; read Claude and Grok through their apps.
10. **The Amazon assistant gap has two judgment inputs** (section 7), and the dashboard does not read Amazon's assistant. **Tighten:** a ninth engine; Amazon's own reporting to the brand.
11. **The lead at risk is a scenario, not a forecast.** No published source gives a yearly rate at which a leader loses AI share (section 8). **Tighten:** six months of the dashboard's own weekly readings would give a measured rate.
12. **Reviews and Q&A are read by Amazon's assistant and are not a dashboard finding.** Products under 4.0 stars were not recommended at all in two studies.

**Could the range be 3 to 5 times?** Not honestly. Questions per search spreads 1.9 times (ChatGPT alone to every assistant) and purchases per recommendation 2.9 times (own-site and retailer visits only, to including brand searches). Together they make 5.4 to 5.7 times. The client's analytics would replace both.

## 6. Proposed register rows, label and tooltip (DRAFT; Brian owns wording)

### Benchmark-register rows

| ID | What it is | Low | Mid | High | Basis | Sources | Verdict | Last checked |
|---|---|---|---|---|---|---|---|---|
| ai_questions_per_search | AI shopping questions per Google shopping search | 0.24 | 0.35 | 0.45 | Published counts: OpenAI retail prompts ÷ Google shopping times; high ÷ ChatGPT's share of AI web traffic | [OpenAI, Sep 2026](https://openai.com/ads/holiday/); [Google, 19 May 2026](https://blog.google/products-and-platforms/products/shopping/google-shopping-cart/); [Similarweb via The Decoder](https://the-decoder.com/chatgpts-web-traffic-share-dropped-from-78-to-54-in-one-year-as-gemini-quietly-tripled-its-reach/) | Verified | 9 Dec 2026 |
| ai_recommendation_visit_lift | Extra visits to the brand's pages per added AI recommendation, 7 days | 3.4% | 5.55% | 7.7% | Published source (lower bounds) | [arXiv 2606.10907](https://arxiv.org/html/2606.10907) | Verified (vendor authors; sample withheld) | 9 Dec 2026 |
| ai_visit_purchase_rate | Purchases per AI-referred visit | 2.59% | 2.95% | 3.31% | Published sources: store median 1.74% × Shopify's 1.49 and Adobe's 1.90 | [Shogun](https://getshogun.com/benchmarks/ecommerce-conversion-rate); [Shopify, Q1 2026](https://www.shopify.com/enterprise/blog/ai-search-insights); [Adobe via Small Business Trends](https://smallbiztrends.com/ai-driven-retail-traffic-surges-71-converts-90-better/) | Verified | 9 Dec 2026 |
| ai_shopping_growth_12m | Growth in AI shopping over 12 months (projection only) | 35% | 71% | 130% | Published source for mid and high; low is an IntoFocus assumption (the slowdown continues) | [Adobe, 28 Sep 2026](https://news.adobe.com/news/2026/09/adobe-us-holiday-shopping-season-to-hit-record); Adobe via Small Business Trends | Verified | 9 Dec 2026 |
| ai_parity_share | Share of the leader's lead credited: even with the leader | 50% | 50% | 50% | IntoFocus assumption | None | n/a | 9 Dec 2026 |
| head_to_head_credit | Share of the brand's head-to-head pick share taken off the lead | 100% | 50% | 0% | IntoFocus assumption | None | n/a | 9 Dec 2026 |
| ai_referral_context | Context: measured AI share of store visits. No value enters the formula | n/a | n/a | n/a | Published sources | [Similarweb](https://www.similarweb.com/corp/reports/state-of-ecommerce-2026/) (0.4%); [Contentsquare](https://contentsquare.com/blog/ai-referred-traffic/) (0.2%) | Verified | 9 Dec 2026 |

**Added in revision 3 (proposed; not in the benchmark register)**

| ID | What it is | Low | Mid | High | Basis | Sources | Verdict | Last checked |
|---|---|---|---|---|---|---|---|---|
| amazon_assistant_added_share | Share of Amazon sales that Amazon's shopping assistant adds | 1.4% | 1.9% | 2.9% | Low: published company figure ($12B ÷ $830B, 2025). Mid: low × 400M ÷ 300M customers. High: IntoFocus judgment (twice the low) | [Amazon Q4 2025 results](https://www.sec.gov/Archives/edgar/data/1018724/000101872426000002/amzn-20251231xex991.htm); [Amazon Q3 2026 call](https://www.fool.com/earnings/call-transcripts/2026/10/30/amazon-amzn-q3-2026-earnings-call-transcript/) | Verified (Amazon's own attribution; 2025 dollar figure) | 9 Dec 2026 |
| amazon_assistant_gap_miss_share | Share of assistant-added sales a listing with a gap misses | 25% | 50% | 75% | IntoFocus assumption | Support only: [Amalytix](https://amalytix.com/en/knowledge/ai/amazon-rufus-pattern-analysis); [Mars United with Profitero](https://www.marsunited.com/what-makes-rufus-tick-insights-into-amazons-agentic-search-results/) | n/a (no source measures it) | 9 Dec 2026 |
| ai_lead_risk_share | Share of the brand's lead priced as at risk: the runner-up draws even | 50% | 50% | 50% | IntoFocus assumption (mirror of ai_parity_share) | None | n/a | 9 Dec 2026 |
| ai_engine_usage_weights | Only if decision 12 is approved. Weight of each engine: ChatGPT 53.7, Gemini 26.7, Claude 8, Grok 3, Perplexity 2 | n/a | n/a | n/a | Published source (share of AI web traffic) | [Similarweb via The Decoder, 14 May 2026](https://the-decoder.com/chatgpts-web-traffic-share-dropped-from-78-to-54-in-one-year-as-gemini-quietly-tripled-its-reach/) | Verified (web visits only; Claude, Grok and Perplexity shares are rounded in the source) | 9 Dec 2026 |
| amazon_assistant_context | Context: use of Amazon's assistant. No value enters the formula | n/a | n/a | n/a | Published sources | Amazon (400M customers, interactions up 570%); [Sensor Tower](https://sensortower.com/blog/scroll-to-sold-what-amazon-rufus-tells-us-about-shopper-intent) (2.74 times more likely to buy); [Remazing](https://remazing.eu/en/resources/the-2026-amazon-shopper-report-is-here) (47% know it) | Verified | 9 Dec 2026 |

**Added in revision 4 (proposed; not in the benchmark register)**

| ID | What it is | Low | Mid | High | Basis | Sources | Verdict | Last checked |
|---|---|---|---|---|---|---|---|---|
| ai_forward_purchase_share | Share of online purchases in the category that AI answers decide, 24 months out (AI-forward figures only) | 15% | 20% | 30% | IntoFocus view, anchored to published forecasts and 2026 surveys (section 10) | [Bain, 17 Dec 2025](https://www.bain.com/insights/2030-forecast-how-agentic-ai-will-reshape-us-retail-snap-chart/); [BCG, 26 Aug 2026](https://www.bcg.com/press/26august2026-consumer-trust-ai-grow-15-points-2030); [L.E.K., 13 Jul 2026](https://www.lek.com/insights/consumer-products/thanks-ai-consumers-are-arriving-brand-and-retailer-sites-ready-buy); [NIQ via The Next Web, 24 Sep 2026](https://thenextweb.com/news/ai-shopping-51-percent-us-consumers-niq) | Verified (anchors read; the value is ours) | 9 Dec 2026 |
| purchases_per_shopping_search | Purchases that follow one category shopping search (AI-forward figures only) | 1.74% | 1.74% | 1.74% | IntoFocus view (one search stands for one store visit) × published all-store median | [Shogun, 2026 to September](https://getshogun.com/benchmarks/ecommerce-conversion-rate) | Verified (rate); the one-search-one-visit step has no source | 9 Dec 2026 |
| amazon_assistant_growth_24m | Growth in the share of Amazon sales the assistant adds, 24 months (AI-forward Amazon line only) | 1.9 times | 2.5 times | 3.8 times | IntoFocus view: ai_forward_purchase_share ÷ today's AI-shaped share (8%, decision 112) | [Amazon Q3 2026 call](https://www.fool.com/earnings/call-transcripts/2026/10/30/amazon-amzn-q3-2026-earnings-call-transcript/) (support: customers up a third, interactions up 570% in a year) | n/a (no source sizes it) | 9 Dec 2026 |
| ai_engine_usage_weights | Now approved (decision 12). Values as in the revision 3 row above | | | | | | | 9 Dec 2026 |

Counting rules for the register text: only status read counts; rule-9 picks count as no clear pick; the broadest category keyword is left out; synonyms count once.

### Category demand bases (new table, like Brand sales bases)

Measured values, kept in each client's settings with the full keyword list, refreshed monthly.

| ID | Keywords | Searches a month | Price (catalog median) | Last checked |
|---|---|---|---|---|
| category_demand:fender:acoustics | 21 | 136,410 | $350 | 9 Dec 2026 |
| category_demand:fender:electrics | 49 | 161,420 | $1,080 (rough) | 9 Dec 2026 |
| category_demand:fender:basses | 21 | 98,970 | $1,150 (rough) | 9 Dec 2026 |
| category_demand:fender:amps | 137 | 163,500 | $1,370 | 9 Dec 2026 |
| category_demand:ledlenser:headlamps | 143 | 98,680 | $125 | 9 Dec 2026 |
| category_demand:ledlenser:flashlights | 102 | 283,590 | $90 | 9 Dec 2026 |
| category_demand:ledlenser:work_lights | 247 | 72,650 | $48 | 9 Dec 2026 |
| category_demand:ledlenser:lanterns | 5 | 9,610 | $90 | 9 Dec 2026 |

Fender's electrics and basses prices are the Fender 25th percentile, a rough stand-in for the family; they price no gap today and feed only the AI lead at risk (section 8), so they should be set properly before that figure ships.

### On-screen label and tooltip (DRAFT)

- **Title:** AI demand gap
- **Figure:** $4.9K a month · range $1.8K to $9.9K · analyst estimate
- **Beside it:** If AI shopping keeps growing at the measured rate: $8.4K a month in 12 months · range $2.5K to $22.7K · analyst estimate
- **One line under it:** Sales a month the brand would add if AI recommended it as often as the category leader.
- **Tooltip:** US shopping searches in each category × AI questions per search × half the leader's lead in AI picks × the share of shoppers a recommendation sends to the brand × purchases per visit × your typical price. Counts read answers only. Opens to every input, source and keyword.

**Added in revision 3 (DRAFT)**

- **Title:** AI lead at risk
- **Figure:** $22.2K a month · range $8.2K to $44.5K · analyst estimate
- **One line under it:** Sales a month the brand would lose if the next most recommended brand drew even in AI answers.
- **Tooltip:** The same formula as the AI demand gap, using half your lead over the runner-up in each category you lead. Shown beside the gap and never added to it. Opens to every input, source and the picks by engine.

- **Title:** Amazon assistant gap
- **Figure:** $9.5K a month · range $3.5K to $21.8K · analyst estimate · inside listing fixes
- **One line under it:** Sales a month lost through Amazon's shopping assistant on listings with a gap it reads.
- **Tooltip:** Your Amazon sales on listings that are out of stock, have no Featured Offer, or are missing specs, A+ content or bullets × the share of Amazon sales the assistant adds × the share a listing with a gap misses. Already part of the listing-fix figures, so it is never added to them. Opens to every listing, input and source.

**Revision 4 (DRAFT; replaces the three drafts above where they differ)**

Each figure reads: amount, "analyst estimate", then the certainty word with its small meter. The AI-forward figure sits beside the base and is never added.

- **Title:** AI demand gap
- **Figure:** $13.4K a month · analyst estimate · Medium
- **Beside it:** AI-forward: $82K a month · analyst estimate · IntoFocus view
- **One line under the AI-forward figure:** If AI answers decide 20% of online purchases in this category within 24 months.
- **Tooltip, base:** Range $4.9K to $26.9K a month. Measured today: shopping searches, AI picks weighted by where shoppers ask, and the visits a recommendation is measured to send. Opens to every input and source.
- **Tooltip, AI-forward:** Range $61K to $122K a month. IntoFocus's view of where AI shopping is going, not a measurement. Low assumes 15%, high 30%. Shown beside today's figure and never added to it. Opens to every assumption and source.

- **Title:** AI lead at risk
- **Figure:** $5.6K a month at risk · scenario · analyst estimate · Medium
- **Beside it:** AI-forward: $34K a month at risk · scenario · analyst estimate · IntoFocus view
- **One line under it:** Sales a month the brand would lose if the next most recommended brand drew even in AI answers.

- **Title:** Amazon assistant gap
- **Figure:** $9.5K a month · analyst estimate · Low · inside listing fixes
- **Beside it:** AI-forward: $6.6K to $82K a month · analyst estimate · IntoFocus view
- **One line under it:** Sales a month lost through Amazon's shopping assistant on listings with a gap it reads.

No client fees or IntoFocus pricing appear anywhere.

## 7. Amazon's shopping assistant (Rufus, now Alexa for Shopping)

**The answer.** Add one line, **Amazon assistant gap**, beside the AI demand gap: Fender $9.5K a month ($3.5K to $21.8K), Ledlenser $103 ($38 to $236). It prices the part of the brand's listing gaps that costs sales through Amazon's assistant. It sits inside the listing-fix dollars, so it is never added to Phase 1, to still open or to the AI demand gap.

### 7a. What it is and how much it is used

Rufus was renamed in the US on 13 May 2026. Amazon: "Amazon brings together Rufus and Alexa+ to create 'Alexa for Shopping'". Shoppers ask in the main search bar, see AI overviews above search results and on product pages, and can open a chat. Each figure was read on its source page on 9 Dec 2026.

| Figure | Date | Source | Credibility |
|---|---|---|---|
| "Over 400 million customers have used Alexa for Shopping, our agentic shopping assistant, in the last 12 months, with customer interactions up 570% year-over-year." | 29 Oct 2026 | Amazon Q3 2026 earnings call (Andy Jassy), [Motley Fool transcript, 30 Oct 2026](https://www.fool.com/earnings/call-transcripts/2026/10/30/amazon-amzn-q3-2026-earnings-call-transcript/) | High as a company count. Worldwide; "used" is not defined |
| "U.S. customers using Alexa for Shopping are spending 50% more per order than those who don't." | 29 Oct 2026 | Same call | Medium. A comparison of two groups of shoppers, not a measured effect |
| "Monthly active users are up over 115% and engagement is up nearly 400% year-over-year." | 29 Apr 2026 | Amazon Q1 2026 earnings call, [Amazon, 29 Apr 2026](https://www.aboutamazon.com/news/company-news/amazon-stores-growth-q1-2026-earnings-call) | High as a company count |
| "Rufus was used by 300 million+ customers", "helping deliver nearly $12 billion in incremental annualized sales last year." | 5 Feb 2026 (for 2025) | Amazon Q4 2025 results, [SEC filing](https://www.sec.gov/Archives/edgar/data/1018724/000101872426000002/amzn-20251231xex991.htm) | High as a disclosure; Amazon's own attribution, method not published. **The only dollar figure. Not updated in 2026.** |
| Customers who use it are "60% more likely to complete a purchase" | 30 Oct 2025 | Amazon Q3 2025 call, via [Fortune, 2 Nov 2025](https://fortune.com/2025/11/02/amazon-rufus-ai-shopping-assistant-chatbot-10-billion-sales-monetization/) (already in the benchmark register) | Medium. 2025; two groups compared |
| Shoppers who used Rufus were "2.74× more likely to buy"; sessions with it convert at about twice the rate of sessions without | April 2026 (Oct 2025 to Mar 2026) | [Sensor Tower](https://sensortower.com/blog/scroll-to-sold-what-amazon-rufus-tells-us-about-shopper-intent), panel of 60,000 US Amazon shoppers | Medium. **Contrary on cause:** Sensor Tower's own reading is "Rufus doesn't create demand; it reveals it." Shoppers who already mean to buy ask more |
| Over 87 million shopping questions a week to Rufus in the US at the end of Q1 2026, beside about 92 million on ChatGPT | 13 May 2026 | [Stackline](https://www.stackline.com/news/rufus-is-gone-what-it-means-and-what-it-doesnt) | Low-medium. Vendor tracking, method not shown. If right, Amazon's assistant takes about as many US shopping questions as ChatGPT |
| 47% of Amazon shoppers know Rufus (28% a year earlier). Use: 6% constantly, 18% regularly, 34% occasionally, 23% rarely, 19% never. 51% use it to compare products, 35% to start a search, 31% for a final check | 2026 (page dated 14 Sep 2026) | [Remazing with Appinio](https://remazing.eu/en/resources/the-2026-amazon-shopper-report-is-here), survey of 6,000 Amazon shoppers in the US and five European countries | Medium. Survey; no US-only split; fieldwork dates not given |
| Share of Amazon searches or sessions that use the assistant | | No verified 2026 figure found. Secondary reports only: 13.7% of Amazon searches (October 2024) and 38% of sessions on Black Friday 2025, both in [PPC Land, 22 Apr 2026](https://ppc.land/rufus-shows-5-products-not-50-what-brands-must-know-about-amazons-ai-filter/), neither traced to a primary page | Low. Not used |

**Plain reading.** Use is large and still growing fast: 300 million customers in 2025, more than 400 million in the 12 months to October 2026, interactions up nearly sevenfold. In a 2026 survey 24% of shoppers said they use it regularly or constantly, mostly to compare products late in the purchase. Evidence on what it does to sales is thin: one company figure ($12 billion, 2025) and comparisons of users with non-users that cannot separate the assistant's effect from the kind of shopper who uses it.

### 7b. What it reads, and which dashboard fix applies

| Listing attribute | Does the assistant read it? | Evidence | Dashboard fix that applies |
|---|---|---|---|
| Catalog data: title, bullets, spec fields | **Yes, stated by Amazon** | Trained on "the entire Amazon catalogue"; answers pull from "the product catalogue" ([Amazon Science, 4 Oct 2024](https://www.amazon.science/blog/the-technology-behind-amazons-genai-powered-shopping-assistant-rufus)). Alexa for Shopping will "evaluate features, prices, and reviews to find the best option" ([Amazon, 13 May 2026](https://www.aboutamazon.com/news/retail/alexa-for-shopping-ai-assistant)). Recommended products: median 5 bullets, median title 166 characters ([Amalytix](https://amalytix.com/en/knowledge/ai/amazon-rufus-pattern-analysis), 1,300 products recommended for the top 500 US search terms, November 2024) | Missing Amazon specs (line 5); bullets (Phase 1) |
| Customer reviews and star rating | **Yes, stated by Amazon** | "Rufus pulls information from sources it knows to be reliable, such as customer reviews" (Amazon Science). No recommended product was under 4.0 stars; median 4.5 and 2,991 reviews (Amalytix). "Rufus only recommends products with a rating of 4 stars or higher" ([Mars United with Profitero, 1 Dec 2025](https://www.marsunited.com/what-makes-rufus-tick-insights-into-amazons-agentic-search-results/), about 1,000 products from 300 prompts) | None today. The dashboard has review counts but no review finding or dollar |
| Community questions and answers | **Yes, stated by Amazon** | "community questions and answers" (Amazon Science) | None today |
| Price and Featured Offer | **Yes for price, stated by Amazon.** Featured Offer by inference | "evaluate features, prices, and reviews"; it tracks prices and can buy at a set price (Amazon, Q1 2026 call). 98.1% of recommended products had a Featured Offer: Amazon 42.8%, another seller 55.3% (Amalytix) | Buy Box withheld or suppressed (line 2); MAP |
| Availability | By inference | 98.4% of recommended products were in stock (Amalytix) | Out of stock (line 1) |
| A+ content | **Not stated by Amazon** | 87.2% of recommended products had A+ or Premium A+ content (Amalytix). That is a pattern among products that already sell well, not proof the assistant reads A+ | Weak or missing A+ content (line 7). Weakest link in this table |
| Images and video | **Not stated by Amazon** | Median 7 images and 3 videos on recommended products (Amalytix). Agency guides say it reads text in images; no primary source | None today |
| The wider web | **Yes, stated by Amazon** | "in-depth information from across the web" (Amazon, 13 May 2026); trained with "public information on the web" (Amazon Science) | Brand-site pages (line 10) |
| The shopper's own history | Yes, stated by Amazon | Uses shopping history and what the shopper tells Alexa (Amazon, 13 May 2026) | None. Not something a listing can change |

Only 22% of products on page 1 of Amazon search also appeared in the assistant's answers for the same question (Mars United with Profitero). So a listing that ranks in search is not, for that reason, one the assistant recommends.

**Where the dashboard's fixes apply.** Four of the dashboard's listing findings match something Amazon says the assistant reads or something recommended products almost always have: specs, bullets, Featured Offer and stock. A+ content matches a pattern only. Reviews and Q&A are read by the assistant and are not a dashboard finding today; that is a gap in the dashboard, not in this formula.

### 7c. The proposed term

**Amazon assistant gap per month = the brand's Amazon sales a month on listings with a gap the assistant reads × the share of Amazon sales the assistant adds × the share of those added sales a listing with a gap misses**

A "gap the assistant reads" is any of: out of stock now, no Featured Offer, at least one expected spec field missing, no A+ content, fewer than 5 bullets. All five are already measured by the dashboard.

| Input | Low | Mid | High | Source | Why it is credible |
|---|---|---|---|---|---|
| **Amazon sales on listings with a gap** | Measured, one value | | | `core_read.canvas_listing_sales_loss_v2` (SmartScout, last 12 months, snapshot 7 and 8 Dec 2026) joined to `canvas_listing_content` and `canvas_spec_readiness`. Fender: 258 of 409 selling listings, $12.04M of $20.49M a year. Ledlenser: 24 of 25 selling listings, $130.2K of $140.6K | The dashboard's own findings. A listing not yet checked counts as no gap |
| **Share of Amazon sales the assistant adds** | 1.4% | 1.9% | 2.9% | Low: Amazon's "nearly $12 billion in incremental annualized sales" in 2025 ÷ about $830 billion sold on Amazon (the benchmark register's figure, Marketplace Pulse) = 1.4%. Mid: × 400 million ÷ 300 million customers (Amazon, October 2026 against 2025) = 1.9%. High: twice the low; an IntoFocus judgment that the 2025 figure is well behind, since interactions are up 570% and users spend 50% more per order | Low is a company disclosure. Mid scales it by a company count. High is a judgment |
| **Share of added sales a listing with a gap misses** | 25% | 50% | 75% | IntoFocus assumption. Support: products the assistant recommends are almost never out of stock (1.6%), never under 4.0 stars, have 5 bullets, and 87% have A+ content (Amalytix; Mars United with Profitero) | No study measures it. The range says so |

**Fender, mid:** $12,043,681 a year ÷ 12 = $1,003,640 a month on listings with a gap. × 1.9% × 50% = **$9,535 a month**. Low: × 1.4% × 25% = **$3,513**. High: × 2.9% × 75% = **$21,829**.

**Ledlenser, mid:** $130,162 ÷ 12 = $10,847 a month. × 1.9% × 50% = **$103 a month**. Low **$38**, high **$236**.

| Which gap (a listing can have several) | Fender listings, sales a year | Ledlenser listings, sales a year |
|---|---|---|
| Out of stock now or no Featured Offer | 108, $2.73M | 7, $22.6K |
| At least one expected spec field missing | 121, $9.22M | 18, $123.5K |
| No A+ content | 83, $1.48M | 10, $3.5K |
| Fewer than 5 bullets | 18, $0.25M | 0 |
| **Any gap** | **258 of 409, $12.04M of $20.49M (59%)** | **24 of 25, $130.2K of $140.6K (93%)** |

**Context for the trail (not a gap):** the assistant adds about $32K a month to Fender's measured Amazon sales today ($1.71M a month × 1.9%; range $24K to $50K) and about $223 a month to Ledlenser's ($164 to $340).

**No 12-month projection for this line.** Amazon has published no sales growth rate for the assistant. Customers grew about a third in a year and interactions nearly sevenfold; neither is a sales rate.

**How it is kept from double counting**

- **Against the AI demand gap:** different assistants. The demand gap counts questions put to outside assistants: its questions-per-search input is built from ChatGPT's prompts and from shares of AI web traffic, neither of which includes questions asked inside Amazon. The Amazon line starts from the brand's Amazon sales. A small overlap remains: the demand gap counts a shopper who was recommended the brand outside and then visited a retailer page (the study's 1.0 point), and that shopper may use Amazon's assistant there. So the two are **shown beside each other and never added**.
- **Against the listing fixes (out of stock, Buy Box, specs, A+ content, bullets):** same fixes, same Amazon sales. Those lines already price the whole lift from fixing a listing, whichever way the sale arrives. The Amazon assistant gap is **the part of that lift that arrives through the assistant**. It is shown as its own line under AI Search, marked "inside listing fixes", and never added to Phase 1, still open, the measured total or Enterprise Potential.
- **Against lines 8 and 9:** the benchmark register's AI share already cites Amazon's assistant as its floor (1.2% of Amazon sales). The Amazon assistant gap is never added to lines 8 and 9.

**Weak points.** (1) The share of Amazon sales the assistant adds rests on one company figure for 2025 with no published method. (2) The share a listing with a gap misses is an assumption. (3) The dashboard does not read Amazon's assistant, so the brand's share of its recommendations is unknown; this line prices listing readiness, not recommendation share. **Tighten:** add Amazon's assistant as a ninth engine in the readings (then this line can use the same half-the-lead formula as the demand gap); ask the client for Amazon Brand Analytics or any assistant reporting Amazon gives brands.

## 8. Value at risk in categories the brand leads

**The answer.** Show one figure, **AI lead at risk**, beside the gap and never added: Fender $22.2K a month ($8.2K to $44.5K). That is 21% of the $107K a month AI recommendations bring Fender in electrics, basses and amps at the mid. Ledlenser leads no category, so it has no figure. The earlier rough $162K could not be reproduced from revision 2's inputs; $107K is the figure these inputs give.

**AI lead at risk per month = monthly US shopping searches in the category × AI shopping questions per Google search × half the brand's lead over the runner-up in AI picks × purchases per added AI recommendation × the brand's typical price in the category**

It is the gap formula pointed the other way: the gap prices the brand drawing even with a leader, and the lead at risk prices the runner-up drawing even with the brand. A category where the brand trails prices at $0 here.

**AI-recommended sales today** (context, the base the lead at risk is a share of) = the same formula with the brand's whole share of AI picks in place of half the lead.

| Fender category | Fender family picks of read answers | Runner-up | Half the lead | AI-recommended sales today, mid (range) a month | **AI lead at risk**, mid (range) a month | Share exposed |
|---|---|---|---|---|---|---|
| Electrics | 1,600 of 4,494 (35.6%) | PRS 766 (17.0%) | 9.3 points | $35.6K ($13.1K to $71.2K) | **$9.3K** ($3.4K to $18.6K) | 26% |
| Basses | 742 of 1,834 (40.5%) | Yamaha 398 (21.7%) | 9.4 points | $26.4K ($9.7K to $52.8K) | **$6.1K** ($2.3K to $12.2K) | 23% |
| Amps | 645 of 1,826 (35.3%) | Boss 450 (24.6%) | 5.3 points | $45.3K ($16.7K to $90.7K) | **$6.9K** ($2.5K to $13.7K) | 15% |
| **Fender** | | | | **$107.3K** ($39.6K to $214.7K) | **$22.2K** ($8.2K to $44.5K) | **21%** |

**Electrics, mid:** 161,420 searches × 0.35 × 9.28 points × 0.164% (5.55% visit × 2.95% buy) × $1,080 = **$9,270 a month**. If AI shopping keeps growing at the measured rate, the lead at risk is $38.0K a month in 12 months ($11.1K to $102.4K); shown beside, never added.

Prices for electrics and basses are still the rough stand-ins of section 6. They now price a headline figure and should be set properly first.

### What share is exposed: the rates found

| Rate | Value | Source | What it supports |
|---|---|---|---|
| The runner-up draws even | 15% to 26% of the category's AI-recommended sales | The dashboard's readings, 8 Nov to 8 Dec 2026 | The headline. Same parity rule as the gap, so the two figures can be read together |
| The brand's share on the two most-used consumer apps (ChatGPT and Gemini) against all eight engines | Electrics 15.9% against 35.6%; basses 23.2% against 40.5%; amps 30.8% against 35.3% | Same readings, by engine (appendix C) | The lead comes from the API engines. On the apps shoppers use, it is already much smaller or gone |
| Week to week, the brand's own share | Electrics 32.5% to 44.0% over five weeks; basses 37.9% to 50.4%; amps 34.3% to 38.9% (the last week has two days) | Same readings, by week | No erosion in the month read. Shares moved up, not down |
| Which assistants shoppers use is shifting | ChatGPT fell from 77.6% to 53.7% of AI web traffic in 12 months; Gemini rose from 7.3% to 26.7% | [Similarweb via The Decoder, 14 May 2026](https://the-decoder.com/chatgpts-web-traffic-share-dropped-from-78-to-54-in-one-year-as-gemini-quietly-tripled-its-reach/) | Gemini is where Fender is weakest (electrics 11.0%, basses 22.7%). The shift lowers Fender's real share with no change in any answer |
| The company an assistant names first changes often | The first-named company changed in 56.4% of week-to-week readings; 17.7% of question series kept one leader for about 13 weeks | [BusySeed](https://busyseed.com/research/category-leader-volatility-check), 160 buying questions on ChatGPT, Claude and Gemini, 27 Apr to 3 Aug 2026 | Low-medium. An agency's own study; it says its figures show short-term variance, not long-run share |
| Repeated runs rarely give the same list | Fewer than 1 in 100 repeated runs returned the same list of brands (2,961 answers, Nov to Dec 2025) | SparkToro, January 2026, via [Search Engine Journal](https://www.searchenginejournal.com/ai-recommendations-change-nearly-every-query-sparktoro/566242) | Medium. Says order is noise and frequency is the signal; our readings count frequency |

**Where the evidence is weak.** No published source gives a yearly rate at which a category leader loses AI recommendation share. I looked and found none. The outside studies show that who is named first is unstable week to week; they do not show how fast a lead decays. So the exposed share is a scenario ("the runner-up draws even"), not a forecast, and the doc does not put a probability on it. The strongest evidence is the dashboard's own: the split by engine.

### The same figures weighted by where shoppers ask

Weights: each assistant's share of AI web traffic (Similarweb, above): ChatGPT 53.7, Gemini 26.7, Claude 8, Grok 3, Perplexity 2. ChatGPT, Gemini and Perplexity use the consumer-app readings; Claude and Grok use the API readings (the only ones collected). The API readings for OpenAI and Gemini and the `crescent_api` engine are left out.

| Fender category | Fender family, weighted | Top rival, weighted | Result | Gap, mid (range) a month | Lead at risk, mid (range) a month |
|---|---|---|---|---|---|
| Acoustics | 5.0% | Taylor 45.5% | Trails by 40.5 points | $5.5K ($2.0K to $11.1K) | $0 |
| Electrics | 22.2% | PRS 31.1% | **Trails by 8.9 points** (pooled: leads by 18.6) | $4.5K ($1.6K to $8.9K) | $0 |
| Basses | 29.1% | Yamaha 39.6% | **Trails by 10.5 points** (pooled: leads by 18.8) | $3.4K ($1.3K to $6.8K) | $0 |
| Amps | 35.3% | Boss 26.6% | Leads by 8.7 points | $0 | $5.6K ($2.1K to $11.2K) |
| **Fender** | | | | **$13.4K** ($4.9K to $26.9K) | **$5.6K** ($2.1K to $11.2K) |

**Ledlenser** was picked in 9 of 450 read answers on the ChatGPT app, 5 of 449 on the Gemini app and 1 of 284 on Perplexity (15 of 1,183, 1.3%), against 485 of 3,727 across all eight engines (13.0%). Nearly all its picks come from the Claude, Grok and OpenAI API engines. Its weighted gap would be larger than $889 a month. It is not computed here because the weighted leader in each category may be a brand outside the handful pulled for this revision.

**Weak points of the weighting.** Similarweb counts website visits, not app use and not shopping questions. Claude and Grok are read through the API, which may answer differently from the app. Revision 2's low for questions per search is ChatGPT alone and its high is every assistant; weighting does not change that input.

## 9. Ledlenser's Google Analytics: which measures replace which inputs

Access to Ledlenser's Google Analytics was granted to data@intofocus.ai. This worker cannot read it, so nothing below is a Ledlenser figure. It is the onboarding recipe.

The two inputs that make the range wide are **AI shopping questions per Google search** (0.24 to 0.45, a 1.9 times spread) and **purchases per added recommendation** (0.088% to 0.25%, 2.9 times), which is two steps: visits per recommendation × purchases per visit.

| GA measure | Where in GA4 | What it replaces | How |
|---|---|---|---|
| **Sessions from AI assistants**, by landing page (so by category), last 90 days | Reports > Acquisition > Traffic acquisition, "Session default channel group" = AI Assistant (a default channel since May 2026; [Search Engine Journal](https://www.searchenginejournal.com/google-analytics-adds-ai-assistant-as-default-channel-group/574974/)). Add a filter on "Session source" for perplexity.ai and copilot.microsoft.com, which the default channel may miss | **AI shopping questions per Google search**, together with searches in the category and visits per recommendation | Sessions are what those three inputs multiply out to on the brand's own site: questions × the brand's share of picks × the share who visit. Measured sessions replace all three at once |
| **Purchase rate of those sessions** (purchases ÷ sessions) | Same report, "Ecommerce purchases" and "Session key event rate" for the purchase event | **Purchases per visit** (2.59% to 3.31%), the second step of purchases per added recommendation | Ledlenser's own rate replaces the Shopify and Adobe benchmarks |
| **Purchase revenue and average order value of those sessions** | Same report, "Purchase revenue" | **The brand's typical price** (catalog median) | What AI-referred shoppers actually spend |
| Organic Google search sessions on the same landing pages | Same report, channel = Organic Search | A check on questions per search | AI sessions ÷ organic sessions is Ledlenser's own ratio, to set beside 0.24 to 0.45 |
| Branded search and direct sessions, trend | Same report; Search Console for brand-name searches | A check on visits per recommendation | The study behind that input finds most of a recommendation's effect arrives as a search for the brand's name, not a click |

**The formula once the figures are in** (unchanged from section 2): AI demand gap a month = the brand's AI-referred sales a month in the category ÷ the brand's share of AI picks × half the leader's lead ÷ the brand site's share of the brand's online sales.

**What GA cannot replace.** (1) The brand site's share of online sales: still a one-line answer from Ledlenser. (2) The effect that arrives without a click; the result stays a floor. (3) Anything on Amazon, including Amazon's assistant.

**Minimum-sample rule (proposed).** Use the GA figure in place of the benchmarks only when a category has at least 30 AI-referred purchases in 90 days. Below that, keep the benchmark figure as the headline and show the GA figure in the trail as a check. Ledlenser is likely to be below it: it was picked in 1.3% of read answers on the three consumer apps, the engines shoppers click from, and its US online store was about $1.0M in 2022 (benchmark register). With few AI-referred sessions, dividing by a small share of picks gives an unstable result.

**First pull, for the account expert:** the report above for 1 Sep to 30 Nov 2026 with sessions, purchases and purchase revenue by landing page; the same for Organic Search; and whether the property covers the US store only.

## 10. The AI-forward figure (revision 4)

**The answer.** Show a second figure beside each base figure. It prices the same gap if AI answers decide 20% of online purchases in the category within 24 months. Fender's gap goes from $13.4K to $81.5K a month; Ledlenser's from $1.9K to $11.8K. It is IntoFocus's view, labeled as such, and never added to anything.

**AI-forward gap per month = monthly US shopping searches in the category × purchases that follow one search × the share of purchases AI answers decide in 24 months × half the leader's lead over the brand in AI picks (weighted by where shoppers ask) × the brand's typical price in the category**

The AI-forward lead at risk uses half the brand's lead over the runner-up, as in section 8. Searches, picks and prices are today's and carry no range. Only the AI share has a range.

### 10a. The named assumptions

| # | Assumption | Low | Mid | High | Basis | Source |
|---|---|---|---|---|---|---|
| A1 | AI answers decide this share of online purchases in the category within 24 months. "Decide" means the shopper buys the brand an AI answer recommended, wherever the shopper checks out | 15% | 20% | 30% | **IntoFocus view**, anchored below | 10b, 10c |
| A2 | One category shopping search stands for one store visit, and 1.74% of store visits end in a purchase | 1.74% | 1.74% | 1.74% | **IntoFocus view** for the one-search-one-visit step; published rate | [Shogun, 2026 to September](https://getshogun.com/benchmarks/ecommerce-conversion-rate) (all-store median, already in section 2) |
| A3 | Purchases that AI decides split between brands as the AI picks do, so half the lead in picks is half the lead in those purchases | n/a | n/a | n/a | **IntoFocus view** | Support: "70% of these users ultimately buy the products it recommends" ([BCG, 26 Aug 2026](https://www.bcg.com/press/26august2026-consumer-trust-ai-grow-15-points-2030)) |
| A4 | Where shoppers ask stays as it is today (the engine weights of decision 12) | n/a | n/a | n/a | Published measurement, held fixed | [Similarweb via The Decoder, 14 May 2026](https://the-decoder.com/chatgpts-web-traffic-share-dropped-from-78-to-54-in-one-year-as-gemini-quietly-tripled-its-reach/) |
| A5 | Amazon's assistant grows in step with AI shopping generally: the share of Amazon sales it adds rises by A1 ÷ 8% (today's AI-shaped share, decision 112) | 1.9 times | 2.5 times | 3.8 times | **IntoFocus view** | Support: more than 400 million customers against 300 million a year earlier; interactions up 570% ([Amazon Q3 2026 call](https://www.fool.com/earnings/call-transcripts/2026/10/30/amazon-amzn-q3-2026-earnings-call-transcript/)) |
| A6 | Searches, AI picks and prices stay as they are today | n/a | n/a | n/a | Simplification | None |

**How A1's three values are set**

- **Low 15%.** Today's survey level with no growth. About 30% of US consumers have used AI to inform a purchase (L.E.K.) and 31% use it at some point in a purchase (BCG); AI changes the brand considered in about half of those purchases (BCG). 30% × 50% = 15%. It is also Bain's low for 2030.
- **Mid 20%.** The middle of Bain's 2030 range (15% to 25%), reached two years early. It also follows if use reaches 40% of shoppers, below where two 2026 surveys already put it (NIQ 51% in the past month; PYMNTS 46% in the most recent online purchase), and AI changes the brand in half of those purchases. Brian Magazu chose it on 9 Dec 2026 in place of 25%.
- **High 30%.** Use reaches about 60% of shoppers and AI changes the brand in half of those purchases; or use reaches 43% and 70% of them buy what AI recommends (BCG's rate for regular users). Brian chose a mid of 20%; PM38 set the low (15%) and high (30%) in proportion to it, keeping the low at today's survey level and the high 1.5 times the mid, as the previous 40% was 1.6 times 25%.

**The path** (gap, mid a month; searches, picks and prices held)

| | Share of purchases AI decides | Basis | Fender | Ledlenser |
|---|---|---|---|---|
| Measured today (the base) | About 3.3% (1.2% to 6.6%): what the base formula's inputs work out to | Published measurements | $13.4K | $1.9K |
| Today, counting influence | 8% (3% to 20%) | Benchmark register, decision 112 | $32.6K | $4.7K |
| In 12 months | 14% | IntoFocus view (midway between today's 8% and 20%) | $57.0K | $8.3K |
| **In 24 months (AI-forward)** | **20%** (15% to 30%) | **IntoFocus view** | **$81.5K** | **$11.8K** |

The base's 3.3% is 0.35 AI questions per search × 0.164% purchases per added recommendation ÷ 1.74% purchases per search. So the AI-forward mid is 6.1 times the base (it was 7.6 times at 25%): 2.4 times for influence the measured formula cannot see today (8% ÷ 3.3%), and 2.5 times for growth (20% ÷ 8%).

### 10b. Research: how many shoppers use AI to choose a product (2026)

Each figure was read on its source page on 9 Dec 2026 unless marked. Vendor names are for this internal doc only; none goes on screen.

| Figure | Date | Method | Source | Credibility |
|---|---|---|---|---|
| "Approximately 30% of U.S. consumers have used AI tools to inform a purchase decision." Stand-alone assistants account for 83% of AI-assisted shopping; 48% used a retailer's assistant. By age: 42% of millennials, 28% of Generation X, 13% of baby boomers | April 2026, published 13 Jul 2026 | Survey of 2,650 US consumers, set against web traffic of more than 100 brands and retailers | [L.E.K. Consulting](https://www.lek.com/insights/consumer-products/thanks-ai-consumers-are-arriving-brand-and-retailer-sites-ready-buy) (PDF read) | Medium-high. Consultancy; method stated |
| "Today, 31% of surveyed consumers use AI at some point in their purchase journey", "roughly triple the level that did so just 18 months ago". 19% rely on it regularly | Published 26 Aug 2026 | Survey of more than 13,000 consumers in 12 markets; fieldwork dates not given | [BCG](https://www.bcg.com/press/26august2026-consumer-trust-ai-grow-15-points-2030) | Medium-high. Worldwide, not US only |
| "51% of US consumers used at least one AI tool to help them shop in the past month", the first time above 50% | Published 24 Sep 2026 | NIQ monthly tracker, about 500 US consumers a month | [The Next Web](https://thenextweb.com/news/ai-shopping-51-percent-us-consumers-niq) (NIQ's own page not opened) | Medium. Small monthly sample; secondary report |
| 46% of US consumers used AI in their most recent online purchase (47% worldwide) | May 2026 | PYMNTS survey | Cited in [L.E.K., 20 Nov 2026](https://www.lek.com/insights/retail/ai-answer-new-digital-shelf-does-your-brand-appear-when-consumer-asks); PYMNTS page not opened | Medium. Secondary |
| "Nearly half (48.5%) have used an AI tool to research a retail purchase in the past 12 months"; 21.8% frequently. 74% of ages 18 to 29, 20% of ages 61 and older | 2026, undated | Survey of 1,002 US shoppers | [Alchemer](https://www.alchemer.com/resources/benchmark-report/2026-retail-report-ai/) | Medium-low. Vendor; dates not given |
| 68% used a general AI chatbot for at least one shopping task in the past three months | August 2026, published 1 Oct 2026 | Survey of 3,054 US adults who had shopped in the past three months | Attentive, via [Agile Brand Guide](https://agilebrandguide.com/ai-is-influencing-what-shoppers-buy-but-brands-still-shape-their-customer-journey-new-attentive-research-finds/) | Medium-low. Vendor; recent shoppers only |
| 48% of US consumers have used AI for shopping; 53% across 11 markets | June 2026 survey, published October 2026 | McKinsey, about 21,000 consumers | [McKinsey](https://www.mckinsey.com/industries/retail/our-insights/who-wins-when-ai-does-the-shopping-new-evidence-on-agentic-commerce): page refused us; figures from search summaries only | Unverified. Not used to set a value |
| 23% name AI as their main starting point for retail research | August 2026 | PYMNTS, n = 2,191 | In the benchmark register (verified) | Medium |

**By category.** L.E.K. is the only 2026 source found with a category split. Among people who use AI to shop: travel 71%, consumer electronics 65%, financial products 62%; "No category tracked falls below 47%." Its 13 categories include neither musical instruments nor outdoor and lighting gear. L.E.K. says use is highest "where the research burden is greatest", which fits guitars, amps and premium lights, but that is a reading, not a figure. **No category value is used.**

**Adoption curve.** Use at some point in a purchase tripled in 18 months to 31% (BCG). ChatGPT's retail prompts went from about 0.38 billion a week (July 2025) to more than 1.7 billion (September 2026), under two different definitions (section 2b). Measured AI clicks to US retail sites grew 71% in the year to September 2026, and that growth is slowing (section 2b).

### 10c. Research: influence against click-through, and forecasts

| Figure | Date | Method | Source | Credibility |
|---|---|---|---|---|
| "In more than half of AI-assisted purchase journeys, the technology introduces consumers to brands they would not otherwise have considered." "70% of these users ultimately buy the products it recommends" | 26 Aug 2026 | BCG survey, above | [BCG](https://www.bcg.com/press/26august2026-consumer-trust-ai-grow-15-points-2030) | Medium-high. The page does not say whether the 70% is of all AI users or of regular users; this doc reads it as regular users |
| "62% have purchased a different product or brand instead of their usual choice because of an AI chatbot." 71% say AI meaningfully affected which brands they considered or chose at least half the time. "93% sought information or proof outside of AI". "60% prefer to complete a future purchase on the website or app where the product is sold." | August 2026 | Attentive survey, above; base is shoppers who used a chatbot | Via [Agile Brand Guide](https://agilebrandguide.com/ai-is-influencing-what-shoppers-buy-but-brands-still-shape-their-customer-journey-new-attentive-research-finds/) | Medium-low. Vendor |
| "94% still validate AI output before completing a purchase", through search (48%), reviews (47%) and retailer websites (41%). "AI referrals still account for less than 0.5% of total inbound traffic" | April 2026 | L.E.K. survey and traffic data, above | [L.E.K.](https://www.lek.com/insights/consumer-products/thanks-ai-consumers-are-arriving-brand-and-retailer-sites-ready-buy) | Medium-high. **The core evidence for influence without a click:** 30% use AI to decide, under 0.5% of visits arrive from it |
| 54% of US adults acted on AI advice in the past three months, "including 20% who purchased a product it recommended" | Fieldwork to 14 Sep 2026, published 23 Nov 2026 | Reach3 Insights, 2,081 US adults | Release reposted by [Webull](https://www.webull.com/news/15973258444861440) | Medium-low. Vendor |
| AI and agents influenced "nearly $1 in every $4 spent online during Cyber Week, or $77.5 billion" of $352.4 billion worldwide (22%) | 3 Dec 2026 | Salesforce platform data and "several market assumptions"; counts retailers' own on-site AI; "influenced" is not defined | [Salesforce](https://salesforce.com/news/press-releases/2026/12/03/cyber-week-results-2026) | Medium-low. A ceiling for today, broad definition |
| "AI agents could be responsible for 15% to 25% of US e-commerce sales" by 2030 ($300 billion to $500 billion). Counts purchases "initiated, influenced, or completed" by agents and leaves out journeys that only use AI-assisted search | 17 Dec 2025 | Bain forecast | [Bain](https://www.bain.com/insights/2030-forecast-how-agentic-ai-will-reshape-us-retail-snap-chart/) | Medium-high as a forecast. Anchor for A1's low and mid (the mid is the middle of the range) |
| 10% to 20% of US e-commerce by 2030 ($190 billion to $385 billion) | December 2025 | Morgan Stanley forecast and survey | In the benchmark register (verified via Digital Commerce 360) | Medium-high as a forecast |
| AI-driven sales 3.2% of US retail e-commerce in 2026, 15.8% in 2030; the 2026 dollar forecast was cut in August 2026 | 2026 | eMarketer forecast; counts purchases through general AI platforms only | [eMarketer](https://www.emarketer.com/content/us-ecommerce-2026): page refused us; search summaries only | Unverified. Not used to set a value |

**Contrary evidence**

| Figure | Date | Source | What it means for A1 |
|---|---|---|---|
| Only 11% of US consumers are willing to let AI make purchase decisions; 54% of those who used AI while shopping double-checked everything | 27 May 2026 | [Gartner](https://www.gartner.com/en/newsroom/press-releases/2026-05-27-gartner-survey-finds-consumers-want-ai-shopping-help-but-not-ai-purchase-decisions): page refused us; search summaries only; sample reported as 322 or 846 | Shoppers want help choosing, not an agent that buys. A1 counts the choosing, not the checkout |
| "Only 8% of AI users report having completed a purchase entirely through an AI agent." | April 2026 | L.E.K., above | Same |
| "Only 35.4% of shoppers trust AI recommendations completely or mostly"; 0.3% plan to do most holiday shopping through AI | 2026 | Alchemer, above | Trust limits how often the AI pick is the brand bought. A reason the high stops at 30% |
| Growth in measured AI clicks is slowing: 693%, 393%, 269%, 71% | 2025 to Sep 2026 | Adobe (section 2b) | The path to 20% needs influence to keep growing while click growth slows |
| A recommendation raised brand-page visits by 3.4 points within 7 days; "Direct click-through is negligible" | Aug 2026 | Scrunch AI study (section 2) | The measured effect is small. The base keeps it; the AI-forward figure sets it aside |

**Verdict.** The surveys agree that a third to a half of US shoppers now use AI when choosing a product, that this tripled in about 18 months, and that nearly all of them buy somewhere else after checking. That supports the diagnosis: the base counts a small, measurable part of a larger effect. No source measures what share of purchases AI decides. A1 is therefore IntoFocus's view, with published forecasts and surveys as anchors, and it sits in the upper part of them: the middle of Bain's 2030 range, two years early.

### 10d. Worked examples

**Fender, acoustics, mid:** 136,410 searches × 1.74% = 2,374 purchases a month. × 20% = 475 purchases AI decides. × 20.3 points (half of Taylor's weighted lead) = 96 purchases. × $350 = **$33,670 a month**. Low: × 15% in place of 20% = $25,253. High: × 30% = $50,506.

| Fender category | Fender family, weighted | Top rival, weighted | Half the lead | Base, mid (range) a month | AI-forward, mid (range) a month |
|---|---|---|---|---|---|
| Acoustics (gap) | 5.0% | Taylor 45.5% | 20.3 points | $5.5K ($2.0K to $11.1K) | $33.7K ($25.3K to $50.5K) |
| Electrics (gap) | 22.2% | PRS 31.1% | 4.5 points | $4.5K ($1.6K to $8.9K) | $27.0K ($20.3K to $40.6K) |
| Basses (gap) | 29.1% | Yamaha 39.6% | 5.2 points | $3.4K ($1.3K to $6.8K) | $20.8K ($15.6K to $31.2K) |
| **Fender AI demand gap** | | | | **$13.4K** ($4.9K to $26.9K) | **$81.5K** ($61.1K to $122.3K) |
| Amps (**lead at risk**, scenario) | 35.3% | Boss 26.6% | 4.4 points | **$5.6K** ($2.1K to $11.2K) | **$34.1K** ($25.6K to $51.2K) |

Ledlenser's table is in section 11.

**Amazon assistant gap, AI-forward** = the brand's Amazon sales a month on listings with a gap the assistant reads × the share of Amazon sales the assistant adds × growth over 24 months (A5) × the share of those added sales a listing with a gap misses.

| | Low | Mid | High |
|---|---|---|---|
| Share the assistant adds today (section 7) | 1.4% | 1.9% | 2.9% |
| × growth over 24 months (A5) | 1.9 times | 2.5 times | 3.8 times |
| × share a listing with a gap misses (section 7) | 25% | 50% | 75% |
| **Fender** ($1,003,640 a month on listings with a gap) | $6.6K | **$23.8K** | $81.9K |
| **Ledlenser** ($10,847 a month) | $71 | **$258** | $885 |

The high is 12.4 times the low (16.6 at 25% and 40%). Under the display rule proposed in `docs/dollar-framework-proposal.md` (more than 10 times: range only, off hero cards), the screen shows the range, not the mid. The line stays inside the listing fixes and is never added to them. At build, it is capped at the listing-fix dollars on the same listings.

### 10e. Rules and weak points

- **Beside, never added.** The AI-forward figure is the base figure under a different assumption, not more money on top. It enters no total, no rollup and no "still open" or "won back" figure. Overlap rules 9 to 14 apply to it as they do to the base.
- **Kind.** AI demand gap and Amazon assistant gap: "to win". AI lead at risk: "at risk", shown as a scenario with no probability.
- **Weak point 1.** A1 decides the figure and is our view. A change of 5 points moves Fender's gap by about $20K a month.
- **Weak point 2.** A2 turns searches into purchases with a store-wide median. A guitar and a keychain light do not convert alike. **Tighten:** the client's own conversion rate by category (section 9).
- **Weak point 3.** The searches count unbranded Google shopping searches only. A shopper who asks an assistant and never searches Google is not in the base. That pushes the figure down.
- **Weak point 4.** A6 holds picks still for 24 months. The leader two years out may be a different brand.
- **Weak point 5.** The surveys ask about use, not about purchases decided. Sellers of AI tools ran three of them.

## 11. Ledlenser, weighted by where shoppers ask (revision 4)

**The answer.** $1.9K a month ($717 to $3.9K), 2.2 times the pooled $889. Ledlenser trails in all four categories on every weighting, so it has no lead at risk.

Weights and engines are those of decision 12 (section 8): ChatGPT app 53.7, Gemini app 26.7, Claude 8, Grok 3, Perplexity 2. Every rival's picks were pulled by engine (appendix D), so the leader is the weighted leader.

| Category | Ledlenser, weighted | Weighted leader | Half the lead | Base, mid (range) a month | AI-forward, mid (range) a month |
|---|---|---|---|---|---|
| Headlamps | 6.3% | Petzl 24.9% | 9.3 points | $659 ($243 to $1.3K) | $4.0K ($3.0K to $6.0K) |
| Flashlights | 4.8% | **Fenix 19.5%** (pooled leader: Olight) | 7.4 points | $1.1K ($398 to $2.2K) | $6.6K ($4.9K to $9.8K) |
| Work lights | 2.0% | Milwaukee 15.3% | 6.7 points | $133 ($49 to $267) | $0.8K ($607 to $1.2K) |
| Lanterns | 3.6% | BioLite 32.7% | 14.5 points | $72 ($27 to $144) | $438 ($328 to $656) |
| **Ledlenser AI demand gap** | | | | **$1.9K** ($717 to $3.9K) | **$11.8K** ($8.9K to $17.7K) |

**Flashlights, base mid:** 283,590 searches × 0.35 × 7.4 points × 0.164% × $90 = **$1,079 a month**. **AI-forward mid:** 283,590 × 1.74% × 20% × 7.4 points × $90 = **$6,550**.

**Head-to-head credit (decision 22).** Left off, as revision 3 left it off Fender's weighted figure. Weighted, Ledlenser won 0.1% of read head-to-head answers in headlamps, 6.7% in flashlights, 20.2% in work lights and 65.4% in lanterns (the ChatGPT app picked the Ledlenser ML6 over the Black Diamond Apollo in 33 of 33 read answers). With the credit at half, the base mid is $1,870 and the AI-forward mid $11.4K. For Fender (electrics 25.3% on two head-to-head questions, basses 1.8%) the base mid would be $12.8K and the AI-forward mid $77.8K.

**Weak points.** Ledlenser has no picks at all on the Gemini app in three categories and none on Perplexity in three. Its weighted share rests on 4 ChatGPT picks in headlamps and 4 in flashlights, plus the Claude and Grok API readings. Lanterns rest on 2 questions and 5 keywords.

## Appendix A. Category searches (DataForSEO, Google, US, English)

**Method.** For each category, DataForSEO Labs keyword suggestions returned the 1,000 highest-volume keywords containing the category word (9 Dec 2026, $1.06 for eight requests). Removed, in order:
- off-topic keywords, checked on both the keyword and Google's synonym group (car headlights, jack-o'-lanterns, phone flashlight settings, red-light therapy, players' names, parts and accessories, lessons and chords);
- branded keywords (the client, its rivals, retailers and stores);
- keywords Google labels informational or navigational.

Keywords Google treats as synonyms count once, at their shared volume. The head keywords from 8 Dec were added where the pull missed them. The broadest category term is left out.

| Client | Category | Keywords | Searches a month | Head keywords only (revision 1) | Largest 10 |
|---|---|---|---|---|---|
| Fender | Electrics | 49 | 161,420 | 56,800 | electric guitar for beginners 27,100; affordable electric guitars 22,200; semi hollow electric guitar 9,900; best electric guitar for beginners 6,600; vintage electric guitars 6,600; best electric guitar 5,400; childs electric guitar 5,400; red electric guitar 5,400; cheap electric guitars 4,400; electric guitar black 4,400 |
| Fender | Acoustics | 21 | 136,410 | 91,910 | acoustic guitar for beginners 40,500; dreadnought acoustic guitar 12,100; affordable acoustic guitars 12,100; vintage acoustic guitar 8,100; best acoustic guitar 6,600; best beginner acoustic guitar 6,600; acoustic guitars for sale 6,600; electric acoustic guitar 6,600; budget friendly acoustic guitar 6,600; parlor guitar 5,400 |
| Fender | Basses | 21 | 98,970 | 34,070 | electric bass guitar 14,800; 5 string bass 12,100; acoustic bass 9,900; bass guitar for beginners 8,100; bass guitar for sale 8,100; acoustic bass guitar 8,100; fretless bass 6,600; short scale bass 6,600; cheap bass guitar 3,600; best beginner bass guitar 2,900 |
| Fender | Amps | 137 | 163,500 | 22,070 | bass amp 14,800; electric guitar amp 12,100; tube amp 12,100; portable guitar amp 8,100; guitar combo amp 5,400; solid state guitar amps 5,400; bass amp combo 3,600; bass guitar amp 3,600; headphones for guitar amp 3,600; guitar amp head 3,600 |
| Ledlenser | Headlamps | 143 | 98,680 | 37,000 | best headlamps 9,900; rechargeable headlamp 9,900; headlamp flashlight 4,400; red light headlamp 3,600; rechargeable led headlamp 2,900; led headlamp 2,900; running headlamp 2,900; hunting headlamp 2,400; best running headlamp 2,400; best headlamp for hunting 1,900 |
| Ledlenser | Flashlights | 102 | 283,590 | 88,490 | rechargeable flashlight 27,100; best flashlights 18,100; brightest flashlight 18,100; edc flashlight 14,800; led flashlight 8,100; best edc flashlight 5,400; rechargeable led flashlight 5,400; keychain flashlight 5,400; world's brightest flashlight 4,400; high lumen flashlight 4,400 |
| Ledlenser | Work lights | 247 | 72,650 | 33,940 | led flood light 9,900; pen light 9,900; penlight 5,400; led work light 4,400; rechargeable work light 2,900; portable work light 2,400; underhood work light 1,900; magnetic work light 1,900; led work light rechargeable 1,300; rechargeable magnetic work light 1,000 |
| Ledlenser | Lanterns | 5 | 9,610 | 10,610 | rechargeable lanterns 3,600; led lantern 2,900; rechargeable camping lantern 1,900; best camping lantern 1,000; tent lantern 210 |

## Appendix B. How the figures were produced

- **Readings:** `command.ai_answer_readings`, read only, `called_at` 8 Nov to 8 Dec 2026, grouped by prompt key, status, pick and rule; question types and categories from `command.ai_answer_reader_calls` and `data/clients/<client>.json`. Fender 23 to 27 runs, Ledlenser 24 runs, 8 engines each.
- **DataForSEO:** 8 Dec, one Google Ads search-volume request ($0.09) and eight Labs requests not used ($0.58); 9 Dec, eight filtered Labs keyword-suggestion requests ($1.06). Balance $50.76 at the start, $48.92 now; $1.73 spent by this work.
- **Sources** were read on their pages on 8 and 9 Dec 2026, as marked in section 2b.
- **Prices:** catalog medians from `command.fmic_dealer_catalog` (8 Oct 2026) and `ledlenser.brand_catalog` (4 Nov 2026).
- Nothing was written to the database.
- **Revision 3 (Worker 38.2):** readings by engine and by week from the same tables and window, read only. Amazon listing gaps from `core_read.canvas_listing_sales_loss_v2`, `canvas_listing_content` and `canvas_spec_readiness` (read 9 Dec 2026). A gap is: `offline_now`, or `featured_offer_state` of `no_active_offer` or `withheld`; `amazon_completeness_pct` under 100; `aplus_state` of `absent` or `none_reported`; `bullet_count` under 5. New figures use the exact products of the two-step purchase measure (0.088%, 0.164%, 0.255%). DataForSEO: no call; balance $48.68. Nothing was written to the database.
- **Revision 4 (Worker 38.8):** Ledlenser's picks by engine for every brand, and head-to-head picks by engine for both clients, from `command.ai_answer_readings` (same window, status read, rule-9 picks as no clear pick, brand names matched without regard to case), read only on 9 Dec 2026. Fender's weighted shares are revision 3's. The AI-forward figures use the exact weighted shares (for example 20.265 points for acoustics). Sources in section 10 were read on 9 Dec 2026; four pages refused automated readers and are marked. DataForSEO: no call. Nothing was written to the database.

## Appendix C. AI picks by engine (unbranded questions, read answers, 8 Nov to 8 Dec 2026)

Brand picks of read answers, with the most recommended rival on that engine. **Bold** marks an engine where the brand trails. The first three rows are the consumer apps.

| Engine | Fender electrics | Fender basses | Fender amps | Fender acoustics |
|---|---|---|---|---|
| ChatGPT app (`chatgpt`) | **106 of 507 (20.9%); PRS 195** | **50 of 212 (23.6%); Yamaha 114** | 81 of 209 (38.8%); Boss 56 | **19 of 246 (7.7%); Taylor 104** |
| Gemini app (`gemini`) | **56 of 511 (11.0%); PRS 126** | **48 of 211 (22.7%); Yamaha 54** | **48 of 210 (22.9%); Boss 58** | **2 of 242 (0.8%); Taylor 114** |
| Perplexity (`perplexity`) | **123 of 483 (25.5%); PRS 159** | **52 of 195 (26.7%); Yamaha 104** | 69 of 190 (36.3%); Boss 58 | **33 of 240 (13.8%); Taylor 113** |
| `claude_api` | 358 of 610 (58.7%); Epiphone 51 | 202 of 250 (80.8%); Ibanez 35 | 129 of 249 (51.8%); Boss 57 | **0 of 286; Taylor 187** |
| `grok_api` | 275 of 611 (45.0%); PRS 159 | 118 of 247 (47.8%); Sire 40 | 97 of 242 (40.1%); Boss 49 | **0 of 281; Yamaha 123** |
| `openai_api` | 236 of 553 (42.7%); Yamaha 160 | **85 of 224 (37.9%); Yamaha 107** | 128 of 229 (55.9%); Boss 50 | **7 of 258 (2.7%); Yamaha 182** |
| `gemini_api` | 91 of 613 (14.8%); Ibanez 34 | 34 of 248 (13.7%); Music Man 7 | **14 of 249 (5.6%); Boss 82** | **1 of 290 (0.3%); Taylor 42** |
| `crescent_api` | 355 of 606 (58.6%); PRS 70 | 153 of 247 (61.9%); Ibanez 28 | 79 of 248 (31.9%); Boss 40 | **13 of 289 (4.5%); Taylor 144** |
| **All eight** | 1,600 of 4,494 (35.6%); PRS 766 | 742 of 1,834 (40.5%); Yamaha 398 | 645 of 1,826 (35.3%); Boss 450 | **75 of 2,132 (3.5%); Taylor 842** |

Fender leads electrics on 5 of 8 engines, basses on 4 of 8 and amps on 6 of 8.

| Engine | Ledlenser headlamps | Ledlenser flashlights | Ledlenser work lights | Ledlenser lanterns | All four |
|---|---|---|---|---|---|
| ChatGPT app | 4 of 129 | 4 of 159 | 0 of 98 | 1 of 64 | 9 of 450 (2.0%) |
| Gemini app | 0 of 128 | 5 of 161 | 0 of 97 | 0 of 63 | 5 of 449 (1.1%) |
| Perplexity | 0 of 81 | 1 of 97 | 0 of 63 | 0 of 43 | 1 of 284 (0.4%) |
| `claude_api` | 49 of 139 | 34 of 188 | 11 of 114 | 19 of 75 | 113 of 516 (21.9%) |
| `grok_api` | 63 of 136 | 50 of 188 | 41 of 112 | 31 of 70 | 185 of 506 (36.6%) |
| `openai_api` | 35 of 130 | 2 of 171 | 13 of 107 | 37 of 71 | 87 of 479 (18.2%) |
| `gemini_api` | 25 of 145 | 9 of 186 | 20 of 113 | 6 of 76 | 60 of 520 (11.5%) |
| `crescent_api` | 9 of 144 | 4 of 192 | 11 of 112 | 2 of 75 | 26 of 523 (5.0%) |
| **All eight** | 184 of 1,032 (revision 2; the engines sum to 185) | 109 of 1,342 | 96 of 816 | 96 of 537 | 485 of 3,727 (13.0%) |

## Appendix D. Ledlenser: weighted picks by engine (revision 4)

Unbranded questions, read answers, 8 Nov to 8 Dec 2026. Picks of read answers on the five weighted engines, in the order ChatGPT app, Gemini app, Claude API, Grok API, Perplexity. Weighted share = the engine shares weighted 53.7, 26.7, 8, 3 and 2.

| Category | Brand | ChatGPT app | Gemini app | Claude API | Grok API | Perplexity | Weighted share |
|---|---|---|---|---|---|---|---|
| Headlamps | Petzl | 39 of 129 | 16 of 128 | 37 of 139 | 42 of 136 | 27 of 81 | 24.9% |
| Headlamps | Black Diamond | 28 of 129 | 30 of 128 | 0 of 139 | 2 of 136 | 27 of 81 | 19.9% |
| Headlamps | Fenix | 15 of 129 | 10 of 128 | 0 of 139 | 1 of 136 | 2 of 81 | 9.0% |
| Headlamps | **Ledlenser** | 4 of 129 | 0 of 128 | 49 of 139 | 63 of 136 | 0 of 81 | **6.3%** |
| Flashlights | Fenix | 43 of 159 | 17 of 161 | 7 of 188 | 21 of 188 | 12 of 97 | 19.5% |
| Flashlights | Streamlight | 24 of 159 | 10 of 161 | 23 of 188 | 40 of 188 | 22 of 97 | 12.7% |
| Flashlights | Olight | 6 of 159 | 31 of 161 | 41 of 188 | 22 of 188 | 13 of 97 | 10.2% |
| Flashlights | Nitecore | 15 of 159 | 10 of 161 | 22 of 188 | 15 of 188 | 6 of 97 | 8.6% |
| Flashlights | **Ledlenser** | 4 of 159 | 5 of 161 | 34 of 188 | 50 of 188 | 1 of 97 | **4.8%** |
| Work lights | Milwaukee | 9 of 98 | 21 of 97 | 25 of 114 | 34 of 112 | 30 of 63 | 15.3% |
| Work lights | Streamlight | 2 of 98 | 23 of 97 | 9 of 114 | 25 of 112 | 11 of 63 | 9.7% |
| Work lights | NEBO | 11 of 98 | 0 of 97 | 0 of 114 | 1 of 112 | 4 of 63 | 6.6% |
| Work lights | Coast | 10 of 98 | 1 of 97 | 0 of 114 | 0 of 112 | 7 of 63 | 6.4% |
| Work lights | **Ledlenser** | 0 of 98 | 0 of 97 | 11 of 114 | 41 of 112 | 0 of 63 | **2.0%** |
| Lanterns | BioLite | 14 of 64 | 37 of 63 | 6 of 75 | 36 of 70 | 19 of 43 | 32.7% |
| Lanterns | Black Diamond | 9 of 64 | 5 of 63 | 0 of 75 | 0 of 70 | 5 of 43 | 10.6% |
| Lanterns | Dometic | 11 of 64 | 0 of 63 | 0 of 75 | 0 of 70 | 3 of 43 | 10.0% |
| Lanterns | Sofirn | 1 of 64 | 12 of 63 | 0 of 75 | 3 of 70 | 0 of 43 | 6.5% |
| Lanterns | **Ledlenser** | 0 of 64 | 0 of 63 | 19 of 75 | 31 of 70 | 0 of 43 | **3.6%** |

The four most recommended brands in each category are shown, plus Ledlenser.
