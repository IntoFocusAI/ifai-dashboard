# AI demand gap: proposal for Brian

Worker 37.11 (PM37). Revision 1, 9 Dec 2026 (first draft 8 Dec 2026). Decision 111. **Nothing here is built.** This is a proposed formula for Brian Magazu to approve, change or cut. No code, benchmark register, FDD or UI file changes with it.

Every dollar is an analyst estimate of **sales of the brand's products at retail prices, in the US**. The AI readings cover 8 Nov to 8 Dec 2026. Search volumes were read from DataForSEO (Google Ads, US, English) on 8 Dec 2026.

## What changed in revision 1

Brian asked for a range he can defend. Revision 1 makes three changes.

| | First draft (8 Dec) | Revision 1 (9 Dec) | Why |
|---|---|---|---|
| Target | The leader's full lead over the brand | **Even with the leader: the brand gains half the lead**, taking it from the leader | When the brand gains a point and the leader loses one, the two are level once the brand has gained half the lead. That is the most the brand can win without overtaking the leader. |
| AI questions per Google search | 0.12 / 0.30 / 0.79, two of the three from surveys of where shoppers say they start | **0.054 / 0.070 / 0.12**, from measured volumes: OpenAI's own message counts and Google's own shopping count, adjusted with Similarweb's measured share of AI assistant traffic | The surveys measure what share of people start in AI. They do not measure how many questions are asked, and they made the range 6.5 times wide. Section 2 says why each survey was dropped or kept. |
| Purchases per AI shopping question | 1.2% / 2.47% / 3.31% | **1.74% / 2.47% / 3.31%** | The low is now the all-store median with no AI uplift. A peer-reviewed study (Kaiser and Schulze, 973 stores) found no AI uplift, so the low allows for none. |
| The brand's price | 25th percentile / median / median | **Median in all three** | The brand's catalog median is a measured value, so it carries no range. The 25th percentile is a sensitivity in section 5. |
| Client analytics | Not used | **Preferred input once the client grants access** (section 2, onboarding ask) | The brand's own AI-referred sales replace three benchmark inputs at once. |

**The result.** The high is now **4.2 times** the low for Fender and **4.5 times** for Ledlenser (first draft: 25 and 34 times). The mid also falls, by about 8.6 times:

| Client | First draft, mid a month | Revision 1, mid a month | Revision 1, range a month |
|---|---|---|---|
| Fender | $85K | **$9.9K** | $5.4K to $23K |
| Ledlenser | $8.6K | **$1.0K** | $528 to $2.4K |

At these figures Ledlenser's AI demand gap ($1.0K a month) is smaller than its still open ($5.7K a month). The figure is lower because it now counts measured questions, not survey shares, and prices parity, not the full lead. It is probably still low: section 5 lists three reasons and what would lift it on evidence. The client's own analytics would settle it fastest.

DataForSEO: no new spend in revision 1 (total $0.67 of the $2 cap).

## 1. The answer

**AI demand gap per month = monthly US shopping searches in the category × AI shopping questions per Google search × half the leader's lead over the brand in AI picks × purchases per AI shopping question × the brand's typical price in the category**

Each category is worked out on its own, and the categories are added together. A category where the brand is already the most recommended brand prices at $0.

| Client | Per month (low to high) | Mid per month | Per year (low to high) | Mid per year | High ÷ low | Where the gap is |
|---|---|---|---|---|---|---|
| Fender | $5.4K to $23.0K | **$9.9K** | $65K to $275K | **$119K** | 4.2 | Acoustic guitars only: Taylor is recommended in 842 of 2,132 read answers, the Fender family in 75. Fender leads electrics, basses and amps, so those price at $0. |
| Ledlenser | $528 to $2.4K | **$1.0K** | $6.3K to $29K | **$12.0K** | 4.5 | All four categories. Petzl leads headlamps, Olight flashlights, Milwaukee work lights and BioLite lanterns. |

**How the range is built.** House style: the low uses every low input and the high uses every high input. Two inputs carry the range: AI questions per Google search (2.2 times from low to high) and purchases per question (1.9 times). Searches, the AI readings and prices are measured and carry no range. The mid is the figure to show.

**If the target were the leader's full lead** instead of parity, every figure would roughly double (Fender mid about $20K a month, Ledlenser about $2K). That is not in the range, because it means the brand would also take share from other rivals.

**What Brian is asked to approve**

| # | Decision | Recommendation |
|---|---|---|
| 1 | The formula above, per category, as a new AI Search figure | Approve |
| 2 | Target: even with the leader (half the lead) | Approve |
| 3 | Count only answers the reader has read (status read). Unread answers leave both the count and the total. Rule-9 picks count as "no clear pick" | Approve (section 2, "How the readings are counted") |
| 4 | The leader is the single rival brand recommended most in the category's unbranded questions. A brand that leads its category prices at $0 | Approve |
| 5 | Head-to-head questions narrow the range: the low takes off the brand's full head-to-head share, the mid half, the high none | Approve, or drop it to keep the formula shorter. It lowers Ledlenser's mid by about 3% and Fender's by 0% |
| 6 | The client's AI-referred sales from its own analytics replace the benchmark inputs once access is granted (onboarding ask, section 2) | Approve |
| 7 | Show the figure per month, at today's demand. No ramp in the headline | Approve. A first-year ramp is offered as an option in section 5 |
| 8 | Overlap rules 9 to 11 (section 4) | Approve |
| 9 | Five new benchmark-register rows and a Category demand bases table (section 6) | Approve |
| 10 | On-screen label and tooltip (section 6) | Brian owns the wording |

## 2. Every input

| Input | Low | Mid | High | Source | Why it is credible |
|---|---|---|---|---|---|
| **Monthly US shopping searches in the category** | Measured, one value | | | DataForSEO, Google Ads search volume, US, English, read 8 Dec 2026. 5 to 10 head keywords per category, picked from the client's own AI question set (appendix A). The broadest category term ("acoustic guitar", "flashlight") is left out, because much of its volume is not shopping. | Google's own keyword-planner volumes, the source the SEO trade uses. Every keyword and its volume is listed. |
| **AI shopping questions per Google search** | 0.054 | 0.070 | 0.12 | See "AI shopping questions per Google search" below | Low and mid are built from the two companies' own counts; the high is a traffic-panel estimate. No survey is used. |
| **Half the leader's lead over the brand in AI picks** | Measured | | | `command.ai_answer_readings`, unbranded discovery questions, status read, 8 Nov to 8 Dec 2026, 8 engines. (Leader's picks minus the brand's picks) ÷ all read answers in the category ÷ 2. Section 3 shows N of M for each category. | The dashboard's own readings, with the answer text and quote behind every pick. |
| **Head-to-head credit** (narrows the range) | Take off the brand's full head-to-head share | Half | None | Same readings, head-to-head questions ("Ledlenser H7R vs Petzl Swift RL"): brand picks of read answers | Measured. A shopper told to buy the leader may still ask AI to compare it with the brand; where the brand wins those comparisons, part of the gap comes back. We do not know how many shoppers compare, so the credit sets the range and the mid takes half. |
| **Purchases per AI shopping question** | 1.74% | 2.47% | 3.31% | Base: [Shogun, 2026 to September](https://getshogun.com/benchmarks/ecommerce-conversion-rate), all-store median conversion 1.74% (803 Shopify stores). Low: the base with no AI uplift; [Kaiser and Schulze, Marketing Science](https://pubsonline.informs.org/doi/full/10.1287/mksc.2025.0489) (in the register) found ChatGPT visitors did not convert better than organic search. Mid: base × 1.42, Adobe's 42% AI-referral uplift for March 2026 ([TechCrunch, 16 Apr 2026](https://techcrunch.com/2026/04/16/ai-traffic-to-us-retailers-rose-393-in-q1-and-its-boosting-their-revenue-too/), in the register). High: base × 1.90, Adobe's 90% uplift for September 2026 ([Small Business Trends, 1 Nov 2026](https://smallbiztrends.com/ai-driven-retail-traffic-surges-71-converts-90-better/), in the register). | A measured 2026 store benchmark, and the two measured views of AI visitors: Adobe's panel of US retail visits and a 973-store peer-reviewed study. Shogun is a vendor. |
| **The brand's typical price in the category** | Catalog median, one value | | | Fender: dealer catalog MAP prices, 8 Oct 2026 (`command.fmic_dealer_catalog`, Fender acoustic guitars, 115 models: $350). Ledlenser: brand catalog MAP prices, loaded 4 Nov 2026 (`ledlenser.brand_catalog`): headlamps 31 models $125; flashlights 18 models $90; work lights 7 models $48; lanterns 5 models $90 | The brand's own prices. |

### AI shopping questions per Google search

**Low, 0.054: ChatGPT alone, July 2025.** OpenAI's usage paper says "By July 2025, 18 billion messages were being sent each week" ([Chatterji et al., OpenAI and NBER working paper 34255, Sep 2025](https://cdn.openai.com/pdf/a253471f-8260-40c6-a2cc-aa93fe9f142e/economic-research-chatgpt-usage-paper.pdf); text read 9 Dec 2026). Its "Purchasable Products" category, "inquiries about products or services available for purchase", is 2.1% of messages. That share is shown in the paper's Figure 9 and is quoted by secondary summaries; the paper's text names the category but does not print the figure, so it is marked not checked. 18 billion ÷ 7 × 2.1% = **54 million shopping messages a day**. Google says "People shop across Google more than a billion times a day" ([Google, 15 Oct 2024](https://blog.google/products/shopping/google-shopping-ai-update-october-2024/); repeated in Google Ads material in March 2025). 54 million ÷ 1 billion = **0.054**.

**Mid, 0.070: every AI assistant, mid-2025.** ChatGPT then had 77.6% of generative AI website traffic ([Similarweb via The Decoder, 14 May 2026](https://the-decoder.com/chatgpts-web-traffic-share-dropped-from-78-to-54-in-one-year-as-gemini-quietly-tripled-its-reach/): "Twelve months ago it held 77.6 percent of traffic; now it's down to 53.7 percent"). 0.054 ÷ 0.776 = **0.070**. It allows for no growth since mid-2025, which keeps it cautious.

**High, 0.12: ChatGPT, February 2026, all topics.** "ChatGPT gets ~12% of the search volume of Google for things people have traditionally searched for on Google" ([Ahrefs, 11 Feb 2026](https://ahrefs.com/blog/chatgpt-has-12-percent-of-googles-search-volume/)). It includes the growth since 2025. It is the high because it covers every topic, and shopping is a smaller part of ChatGPT use than of Google use.

**Measured AI referrals: used as a check, not as the input.** The traffic panels measure clicks from AI assistants to stores:

| Source | What it says | Used? |
|---|---|---|
| [Similarweb, State of Ecommerce 2026](https://www.similarweb.com/corp/reports/state-of-ecommerce-2026/) (in the register; undated "today", worldwide) | "Gen AI sends just 0.4% of retail ecommerce visits today", up 203% in a year | Check only |
| Kaiser and Schulze, Marketing Science (in the register; 973 stores, Aug 2024 to Jul 2025) | ChatGPT is under 0.2% of store traffic | Check only, and for the conversion low |
| Adobe (in the register) and Shopify, Q2 2026 (via [CMSWire](https://www.cmswire.com/digital-experience/does-ai-search-really-beat-organic-not-yet-shopify-says/)) | Growth and conversion only, no share of traffic | Conversion only |

Clicks undercount the questions, because most AI answers end without a click: Ahrefs finds ChatGPT has about 12% of Google's search volume but Google sends about 190 times more traffic. Turning a share of store visits into a count for a category also needs two more inputs, organic search's share of store visits and Google's click rate, and the 24% organic share circulating for Similarweb is not on Similarweb's page. As a check: 0.4% of store visits from AI against roughly a quarter from organic search is about 0.017 AI clicks per organic-search visit, under the low of 0.054 AI questions per search, as it should be if many AI answers are read without a click.

**Surveys: dropped.**

| Survey | Figure | Decision | Why |
|---|---|---|---|
| PYMNTS, Oct 2026 (in the register) | 23% name AI as their main starting point | Dropped (was the mid) | A share of people's stated starting point, not a count of questions. Turning it into questions per search assumes AI users ask as many questions as Google users do, which nothing measures. |
| Bain, Apr 2026 (in the register) | 44% mostly start in an LLM or split their search | Dropped (was the high) | Same, and "split their search" counts people who also use Google. |
| Smarty Marketing via [PPC Land, 21 May 2026](https://ppc.land/google-still-leads-shopping-searches-as-ai-falls-short-at-7/) | 7.3% start shopping searches in ChatGPT | Dropped (was a cross-check) | A vendor survey of starting points. Its implied 0.078 sits inside the new range, which supports it. |

### The client's own analytics: the preferred input

Once the client grants access, the brand's own AI-referred sales replace three inputs at once: searches, questions per search and purchases per question. The formula becomes:

**AI demand gap per month = the brand's AI-referred sales a month in the category ÷ the brand's share of AI picks in the category × half the leader's lead ÷ the brand site's share of the brand's online sales**

In plain words: if the brand earns $X a month from shoppers who click through from AI assistants while AI picks it in B% of answers, each point of AI pick share is worth $X ÷ B on its site. Half the leader's lead, in points, times that value is the gap on the brand's site. Dividing by the site's share of the brand's online sales adds the shoppers who buy the brand on Amazon and at other retailers after the same answer. It counts clicks only, so it is a floor, and it is the brand's own measured number.

**Proposed onboarding row (plain language)**

| Ask | What to grant | To whom | Which report | Why |
|---|---|---|---|---|
| AI-referred visits and sales | Viewer (read-only) access to the brand's Google Analytics 4 property for its US store. If the store runs on another analytics tool, a read-only seat or a monthly export of the same report | The IntoFocus account expert's work Google account, sent at kickoff | GA4: Reports > Acquisition > Traffic acquisition, by "Session source / medium", filtered to AI assistants (chatgpt.com, perplexity.ai, gemini.google.com, copilot.microsoft.com, claude.ai), last 90 days, with sessions, purchases and purchase revenue, plus the landing page so visits can be sorted by category | To measure what the brand already earns from AI recommendations, category by category, instead of estimating it |
| Online sales split | The share of the brand's US online sales made on its own site versus Amazon and other retailers, last 12 months | Same | A one-line answer from finance or e-commerce | To scale the brand-site figure to every place the shopper buys |

**How the readings are counted.** Only answers with status read count. Answers the reader has not read, or could not read (error text, failed), leave both the count and the total; they are never counted as a pick. In this window 90% of unbranded answers are read for both clients, so the dashboard's "named most" fallback for unread answers plays no part here. A rule-9 pick is the reader's counting step (the brand named most, at least twice as often as the next), not a sentence that recommends a brand, so it counts as "no clear pick" and stays in the total. Counting rule-9 picks as picks instead moves Fender's mid from $9.9K to $10.1K a month (+1.7%) and Ledlenser's from $1,002 to $966 (-3.6%). The one place it matters is Ledlenser's work-light head-to-head (W5R vs Milwaukee): 188 of its 276 read answers are rule-9 picks, nearly all Milwaukee. Under the proposed rule they are no clear pick, and Ledlenser's head-to-head share there is 37 of 276.

**Brand families.** Fender counts Fender, Squier, Jackson, EVH and Gretsch as one brand (the client's portfolio brands). Ledlenser counts Ledlenser and "Led Lenser".

**Categories.** The client's own question categories. Single-question groups join their product category: Fender's "first electric guitar" question and "Fender vs Yamaha for a beginner" join electrics; Ledlenser's kids headlamp question and its two brand head-to-heads (vs Petzl; vs Fenix and Nitecore) join headlamps, and the kids flashlight question joins flashlights.

## 3. Worked examples

Arithmetic: searches × questions per search × half the lead × purchases per question × price = dollars a month. "Lead" is in percentage points of read answers. The low uses each input's low, the high each input's high.

### Fender

| Category | Read answers (N of M) | Fender family picks | Leader's picks | Lead | Half the lead (target) | Head-to-head: Fender picks of read answers | Searches a month |
|---|---|---|---|---|---|---|---|
| Acoustics | 2,132 of 2,376 | 75 (3.5%) | Taylor 842 (39.5%) | 36.0 points | 18.0 points | 0 of 288 (CD-60S vs Yamaha FG800) | 91,910 |
| Electrics | 4,494 of 4,983 | 1,600 (35.6%) | PRS 766 (17.0%) | Fender leads | $0 | 49 of 837 | 56,800 |
| Basses | 1,834 of 2,049 | 742 (40.5%) | Yamaha 398 (21.7%) | Fender leads | $0 | 5 of 281 | 34,070 |
| Amps | 1,826 of 2,001 | 645 (35.3%) | Boss 450 (24.6%) | Fender leads | $0 | 13 of 553 | 22,070 |

**Acoustics, mid:** 91,910 searches × 0.070 AI questions per search = 6,396 AI questions a month. × 18.0 points = 1,151 more questions where AI would pick Fender at parity. × 2.47% purchases per question = 28.4 purchases. × $350 = **$9,949 a month**.

**Acoustics, low:** 91,910 × 0.054 × 18.0% × 1.74% × $350 = **$5,437 a month**. (Head-to-head credit takes nothing off: Fender won none of its 288 read comparisons.)

**Acoustics, high:** 91,910 × 0.12 × 18.0% × 3.31% × $350 = **$22,955 a month**.

**Fender total:** $5.4K / **$9.9K** / $23.0K a month; $65K / **$119K** / $275K a year. High ÷ low: 4.2.

**The lead at stake.** If the runner-up drew even with Fender in electrics, basses and amps, Fender would lose about $10K, $6K and $3K a month at the mid ($19K together). That is context for the trail, not a dollar to add, and those categories' prices are rough (section 6).

### Ledlenser

| Category | Read answers (N of M) | Ledlenser picks | Leader's picks | Lead | Half the lead | Head-to-head: Ledlenser picks of read answers | Searches a month |
|---|---|---|---|---|---|---|---|
| Headlamps | 1,032 of 1,176 | 184 (17.8%) | Petzl 318 (30.8%) | 13.0 points | 6.5 points | 11 of 807 (1.4%) | 37,000 |
| Flashlights | 1,342 of 1,470 | 109 (8.1%) | Olight 170 (12.7%) | 4.5 points | 2.3 points | 19 of 276 (6.9%) | 88,490 |
| Work lights | 816 of 882 | 96 (11.8%) | Milwaukee 181 (22.2%) | 10.4 points | 5.2 points | 37 of 276 (13.4%) | 33,940 |
| Lanterns | 537 of 588 | 96 (17.9%) | BioLite 138 (25.7%) | 7.8 points | 3.9 points | 93 of 269 (34.6%) | 10,610 |

**Headlamps, mid:** 37,000 × 0.070 = 2,575 AI questions. × 6.45 points (6.5 points less half of the 1.4% head-to-head credit) = 166. × 2.47% = 4.1 purchases. × $125 = **$513 a month**.

| Category | Low | Mid | High |
|---|---|---|---|
| Headlamps | 37,000 × 0.054 × 6.40% × 1.74% × $125 = $278 | $513 | 37,000 × 0.12 × 6.49% × 3.31% × $125 = $1,191 |
| Flashlights | 88,490 × 0.054 × 2.12% × 1.74% × $90 = $158 | 88,490 × 0.070 × 2.19% × 2.47% × $90 = $300 | $718 |
| Work lights | 33,940 × 0.054 × 4.51% × 1.74% × $48 = $69 | 33,940 × 0.070 × 4.86% × 2.47% × $48 = $136 | $336 |
| Lanterns | 10,610 × 0.054 × 2.56% × 1.74% × $90 = $23 | 10,610 × 0.070 × 3.23% × 2.47% × $90 = $53 | $148 |
| **Ledlenser total a month** | **$528** | **$1,002** | **$2,393** |
| **A year** | $6.3K | **$12.0K** | $28.7K |

High ÷ low: 4.5. Headlamps carry half of Ledlenser's gap: the lead is the widest (13 points) and the price is the highest of the four.

## 4. Overlap rules

The approved rules 1 to 8 (`docs/dollar-estimates-proposal.md` section 4) stay as they are. Proposed additions, in the same style:

9. **AI demand gap and lines 8 and 9 price one lever from two ends.** Lines 8 and 9 start from the brand's sales; the demand gap starts from shoppers' searches (or, once access is granted, from the brand's AI-referred sales). Both price how often AI recommends the brand. **Never add them.** The demand gap is the AI Search headline. Lines 8 and 9 stay in its trail as the sales-based check until the client's all-channel sales arrive (section 5).
10. **The demand gap sits beside still open and Phase 1, never in them.** Still open and Phase 1 are listing fixes on Amazon sales; the demand gap is position in AI answers. It is shown beside them, as MAP is, and never added to any listing-fix line (out of stock, Buy Box, splintered listings, specs, A+ content, bullets). If Brian later puts it into the measured total or Enterprise Potential in place of lines 8 and 9, the retailer share of AI sources is taken off first (rule 7), because listing fixes already carry the part of an AI answer that sends a shopper to a retailer page.
11. **Shares of the AI lines become shares of the demand gap, still never added.** Brand-site pages, Actuation and Roadmap dollars (rule 6) are today shares of lines 8 and 9. If the demand gap becomes the headline, they become the same shares of the demand gap, category by category, and are still never added. A category where the brand leads prices at $0, and its "lead at stake" figure is context only.

Low and high totals add the lows and the highs (rule 8).

## 5. Weak points and what would tighten them

1. **AI questions per Google search is still the widest input (2.2 times).** The low and mid rest on mid-2025 counts; AI use has grown since (AI referrals to stores up 203% in a year, Similarweb). The ChatGPT shopping share (2.1%) is read from the paper's figure, not its text. Messages and Google's "shopping times" are not exactly the same unit: a shopping conversation can run to several messages, and Google's count includes price checks and Lens. Both are worldwide and are applied to US searches. **Tighten:** the client's own analytics (section 2), which replace this input.
2. **One AI shopping question is treated as one store visit's worth of buying intent.** Store conversion rates measure visits, not questions. A shopper may ask several questions before one purchase (overstates), or buy offline after the answer (understates). **Tighten:** the client's analytics give the brand's real purchases per AI-referred visit.
3. **Three reasons the mid is probably low.** (a) Searches count only 5 to 10 head keywords per category and leave out the broadest term; a paid DataForSEO Labs pull ($0.58) to size the long tail returned mostly duplicates and off-topic keywords (car headlamps, jack-o'-lanterns) and was not used, and Google Ads hides some keywords ("tactical flashlight" and "kids headlamp" returned no volume). (b) The mid allows for no AI growth since July 2025. (c) Parity, not the full lead. **What would lift it on evidence:** a cleaned long-tail keyword set per category; a 2026 count of AI shopping questions when OpenAI or a panel publishes one; or the client's analytics.
4. **All-channel revenue should replace every Amazon-only base.** This formula has no Amazon base, but lines 8 and 9, its cross-check, still run on Amazon sales. At onboarding, the brand's all-channel sales by category (onboarding questions 1 and 3) replace the Amazon base of lines 8 and 9, and give a check on the demand gap: the brand's AI-recommended sales implied by this formula at its current pick share should be a believable share of its category sales. If the two differ by more than three times, purchases per question is reviewed first.
5. **Small question sets in some categories.** Ledlenser lanterns rest on 2 unbranded questions, work lights on 3. Fender acoustics rest on 10. **Tighten:** at least 5 unbranded questions per category in the next battery revision.
6. **Head-to-head questions do not always face the category leader.** Fender's acoustic comparison is against Yamaha, not Taylor; Ledlenser's lantern comparison is against Black Diamond, not BioLite. The credit is applied anyway, because it only narrows the range. **Tighten:** add one head-to-head against each category's leader.
7. **Catalog prices are list (MAP) prices, not prices weighted by what sells.** At the 25th-percentile price, Fender's mid would be $7.1K and Ledlenser's about $560. **Tighten:** sales-weighted average price by category from the client's own data.
8. **No ramp.** The figure is the gap today at parity. **Option for Brian:** if a "won in the first year" figure is wanted, a straight-line close over 12 months gives half the annual figure (Fender $60K, Ledlenser $6.0K at the mid).

**Could the range be tighter than 4 to 5 times?** Not honestly with public data: the two benchmark inputs each carry about a twofold spread. The client's analytics would replace both with the brand's own measured numbers, leaving the range to the head-to-head credit and a month-to-month swing in the readings.

## 6. Proposed register rows, label and tooltip (DRAFT; Brian owns wording)

### Benchmark-register rows

| ID | What it is | Low | Mid | High | Basis | Sources | Verdict | Last checked |
|---|---|---|---|---|---|---|---|---|
| ai_questions_per_search | AI shopping questions per Google shopping search (AI demand gap) | 0.054 | 0.070 | 0.12 | Published counts. Low: OpenAI messages × Purchasable Products share ÷ Google shopping times. Mid: low ÷ ChatGPT's share of AI assistant visits. High: Ahrefs | [OpenAI / NBER w34255, Sep 2025](https://cdn.openai.com/pdf/a253471f-8260-40c6-a2cc-aa93fe9f142e/economic-research-chatgpt-usage-paper.pdf); [Google, 15 Oct 2024](https://blog.google/products/shopping/google-shopping-ai-update-october-2024/); [Similarweb via The Decoder](https://the-decoder.com/chatgpts-web-traffic-share-dropped-from-78-to-54-in-one-year-as-gemini-quietly-tripled-its-reach/); [Ahrefs, 11 Feb 2026](https://ahrefs.com/blog/chatgpt-has-12-percent-of-googles-search-volume/) | Verified with correction: the 18B messages, Google, Similarweb (via The Decoder) and Ahrefs quotes were read; the 2.1% share is in a figure and was not checked | 9 Dec 2026 |
| ai_question_purchase_rate | Purchases per AI shopping question (AI demand gap) | 1.74% | 2.47% | 3.31% | Published sources: store conversion median × AI-referral uplift of none, 42% and 90% | [Shogun, 2026 to September](https://getshogun.com/benchmarks/ecommerce-conversion-rate); Kaiser and Schulze (no uplift, in the register); [Adobe via TechCrunch](https://techcrunch.com/2026/04/16/ai-traffic-to-us-retailers-rose-393-in-q1-and-its-boosting-their-revenue-too/); [Adobe via Small Business Trends](https://smallbiztrends.com/ai-driven-retail-traffic-surges-71-converts-90-better/) | Verified (Shogun is a vendor; its page shows no publication date) | 9 Dec 2026 |
| ai_parity_share | Share of the leader's lead the brand is credited with: even with the leader | 50% | 50% | 50% | IntoFocus assumption: the brand takes share from the leader until they are level | None (arithmetic) | n/a (no source) | 9 Dec 2026 |
| head_to_head_credit | Share of the brand's head-to-head pick share taken off the lead (AI demand gap) | 100% | 50% | 0% | IntoFocus assumption | None (measured shares; the credit is a judgment) | n/a (no source) | 9 Dec 2026 |
| ai_referral_context | Context for the AI demand gap: measured AI referrals to stores. No value enters the formula | n/a | n/a | n/a | Published sources; check only | [Similarweb, State of Ecommerce 2026](https://www.similarweb.com/corp/reports/state-of-ecommerce-2026/) ("0.4% of retail ecommerce visits"); Kaiser and Schulze (under 0.2%, ChatGPT); Shopify Q2 2026 via [CMSWire](https://www.cmswire.com/digital-experience/does-ai-search-really-beat-organic-not-yet-shopify-says/) (growth only) | Similarweb verified; CMSWire not opened | 9 Dec 2026 |

Three counting rules belong with these rows in the register text, not as values: only status read counts; rule-9 picks count as no clear pick; the broadest category keyword is left out of searches.

### Category demand bases (new table, like Brand sales bases)

Measured values, kept in each client's settings beside the keyword list, refreshed monthly. Replaced by the client's AI-referred sales once access is granted.

| ID | What it is | Searches a month | Price (catalog median) | Basis | Sources | Last checked |
|---|---|---|---|---|---|---|
| category_demand:fender:acoustics | US shopping searches, 9 keywords; Fender acoustic catalog | 91,910 | $350 | Measured | DataForSEO Google Ads; dealer catalog 8 Oct 2026 (115 models) | 8 Dec 2026 |
| category_demand:fender:electrics | 10 keywords | 56,800 | $1,080 (rough) | Measured | Same | 8 Dec 2026 |
| category_demand:fender:basses | 7 keywords | 34,070 | $1,150 (rough) | Measured | Same | 8 Dec 2026 |
| category_demand:fender:amps | 9 keywords | 22,070 | $1,370 | Measured | Same (Fender guitar amps, 56 models) | 8 Dec 2026 |
| category_demand:ledlenser:headlamps | 8 keywords | 37,000 | $125 | Measured | DataForSEO Google Ads; brand catalog 4 Nov 2026 (31 models) | 8 Dec 2026 |
| category_demand:ledlenser:flashlights | 7 keywords | 88,490 | $90 | Measured | Same (18 models) | 8 Dec 2026 |
| category_demand:ledlenser:work_lights | 8 keywords | 33,940 | $48 | Measured | Same (7 models) | 8 Dec 2026 |
| category_demand:ledlenser:lanterns | 6 keywords | 10,610 | $90 | Measured | Same (5 models) | 8 Dec 2026 |

Fender's electrics and basses prices are the Fender 25th percentile, a rough stand-in for the whole family (Squier medians are $450 and $500). They price nothing today because Fender leads, and are used only for the "lead at stake" context; they would be set properly before either category carries a gap.

### On-screen label and tooltip (DRAFT)

- **Title:** AI demand gap
- **Figure:** $10K a month · range $5K to $23K · analyst estimate
- **One line under it:** Sales a month the brand would add if AI recommended it as often as the category leader.
- **Tooltip:** US shopping searches in each category × AI questions per search × half the leader's lead in AI picks × purchases per question × your typical price. Counts read answers only. Opens to every input, source and keyword.
- **Trail per category:** searches with the keyword list; AI picks for the brand and the leader as N of M read answers; head-to-head picks as N of M; each benchmark with its link; the arithmetic line from section 3. A category the brand leads shows "Leads: $0" and the lead at stake. Once the client grants analytics access, the trail shows the brand's AI-referred sales instead of the three benchmark inputs.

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
- **Search volumes:** one DataForSEO Google Ads search-volume request (75 keywords, $0.09) and eight DataForSEO Labs keyword-suggestion requests ($0.58, not used; see weak point 3). Balance $50.76 before and $50.10 after: **$0.67 spent** of the $2 cap. Revision 1 made no new DataForSEO calls.
- **Revision 1 sources** were read on 9 Dec 2026: the OpenAI usage paper (PDF text), Google's Shopping post, Similarweb's State of Ecommerce page, The Decoder's Similarweb report and Ahrefs. Recomputed from the same readings and volumes as the first draft.
- **Prices:** catalog medians and quartiles from `command.fmic_dealer_catalog` (latest report, 8 Oct 2026) and `ledlenser.brand_catalog` (loaded 4 Nov 2026), MAP above $0.
- Nothing was written to the database.
