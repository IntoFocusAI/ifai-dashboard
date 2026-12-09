# Certainty meter: proposal for Brian

Worker 38.8 (PM38), 9 Dec 2026. Decision 111. **Nothing here is built.** No code, benchmark register, FDD or UI file changes with this doc. It proposes how every dollar figure gets a certainty grade by rule, and how the grade shows on screen.

**Brian Magazu's answers, 9 Dec 2026** (decision 249; recomputed by Worker 38.17).

1. The AI-forward share is **20% within 24 months** (low 15%, high 30%; PM38 set the low and high in proportion to the mid). Its swing is now (30% - 15%) ÷ 20% = 75% of the mid, still more than a quarter, so the input matters and the grade stays IntoFocus view. No other grade changes.
2. The grading rule is approved: the weakest input that matters sets the grade (more than a quarter of the mid).
3. The AI-forward figure replaces the 12-month projection on screen. The projection stays in the trail, graded Low.

It builds on `docs/ai-demand-gap-proposal.md` revision 4 (same pull request) and on `docs/dollar-framework-proposal.md` (PR 448), whose display pattern Brian approved. The grade replaces the hand-set "Confidence" column in that doc's inventory.

## 1. Answer first

1. **Four grades, set by where an input comes from.** High = the client's own data. Medium = a published measurement. Low = an industry benchmark. IntoFocus view = our assumption.
2. **A figure with mixed inputs takes the grade of its weakest input that matters.** An input matters when moving it from its low to its high moves the figure by more than a quarter of its mid. Targets that define the figure (such as "even with the leader") are named in the label and are not graded.
3. **On screen:** one word and a three-step meter after "analyst estimate". The reason sits in the tooltip.
4. **Today no figure is High.** Every sales base is a third-party estimate of the client's sales, and every lift is a benchmark or our assumption. A figure reaches High when the client's own sales records and observed results after a fix (ST-10) replace them. That is the same path the dollar framework sets out.
5. **AI demand gap and AI lead at risk: Medium. Amazon assistant gap: Low. Every AI-forward figure: IntoFocus view.**

## 2. The four grades

| Grade | An input earns it when | Examples in use today |
|---|---|---|
| **High** | It is the client's own data: the client's records (sales, analytics, catalog prices), or a state the dashboard reads directly on the client's listings or AI answers (in stock or not, Buy Box held or not, bullets counted, which brand an answer picks) | AI picks of read answers; out-of-stock days; catalog prices; MAP prices |
| **Medium** | It is a published measurement: someone measured the thing itself and says how (a peer-reviewed study, a company's disclosed count, a panel with a stated sample). Third-party estimates of the client's own listings count here | SmartScout and Keepa sales by listing; Google search volumes; the shopper studies behind `brand_loss_share`; OpenAI's and Google's disclosed counts; the 2026 study of what one AI recommendation does |
| **Low** | It is an industry benchmark: a published figure for something near the thing, used as a stand-in. That includes a ceiling ("up to 8%"), a figure from another market, a forecast, and a value we set from or bounded by such a figure | Amazon's "up to" A+ lift; `splintered_lift` (bounded by a review study); `map_volume_kept` (bounded by one study of one maker); the 12-month growth rate |
| **IntoFocus view** | It is our assumption: no cited figure sizes it, or it is a view of where the market is going | The AI-forward share (20% in 24 months); `spec_lift_*`; `miscategorized_lift`; `ai_recommendation_conversion`; `brand_site_first_year_capture` |

The register's Basis column already holds most of this. "Published source" maps to Medium or Low by the test above. "IntoFocus assumption" maps to Low when the row cites a figure that sizes or bounds the value, and to IntoFocus view when its sources give direction only or there are none.

## 3. The rule for a figure with mixed inputs

**The weakest input that matters decides.**

1. Grade every input by section 2.
2. Leave out targets and caps. They define what the figure prices and are named in its label or one-line description: "even with the leader", "the runner-up draws even", the 30% content cap, the 100% relative-gap cap.
3. An input **matters** when moving it from its low to its high, with the others at mid, moves the figure by more than 25% of the mid. An input with one fixed value matters when it multiplies the figure directly.
4. The figure takes the lowest grade among the inputs that matter. Order: High, Medium, Low, IntoFocus view.
5. **A rollup** (Phase 1, still open, a spoke total) takes the lowest grade among the lines that each make up more than a quarter of its mid. It is worked out per client each time the page loads.
6. **A slice** takes the grade of its parent line, or lower if the slice adds a weaker input.
7. **A scenario** (AI lead at risk) carries the grade of its dollar inputs and the word "scenario". The grade says how well the amount is known if the event happens. It says nothing about how likely the event is.
8. **An observed result after a fix** (ST-10) reads "observed after the fix" and is High.

**Why this rule and not the other two considered**

| Rule | Result | Verdict |
|---|---|---|
| Weakest input of any size decides | Almost every line becomes IntoFocus view, because almost every line has one small assumption in it | Rejected: the meter would say the same thing everywhere |
| The input with the largest effect on the range decides | Close to the recommended rule. It differs on two lines (section 4): Buy Box drops to Low, and lines 8 and 9 rise to Low | A fair alternative. It lets one wide input hide a weaker one that still moves the figure by half |
| **Weakest input that matters decides** | Grades spread across Medium, Low and IntoFocus view, and each can be explained in one sentence | **Recommended** |

## 4. Every approved dollar line, graded

Inputs first. "Swing" is (high minus low) ÷ mid. Values are from `docs/benchmark-register.md` as of 9 Dec 2026.

| Register ID | Basis in the register | Swing | Matters | Input grade | Why |
|---|---|---|---|---|---|
| brand_loss_share | Published source | 38% | Yes | Medium | Shopper studies that measured what people do when an item is out of stock |
| buy_box_lost_share | IntoFocus analyst assumption (Brian, 23 Nov 2026) | 25% | No (not more than a quarter) | Low | Set near an industry estimate (about 82% of Amazon sales go through the Buy Box) |
| map_volume_kept | IntoFocus assumption; high supported by one study | 67% | Yes | Low | Bounded by one peer-reviewed study of one manufacturer |
| splintered_lift | IntoFocus assumption | 167% | Yes | Low | Bounded by a review study that is a ceiling and not about Amazon |
| spec_lift_below_70, 70_to_84, 85_to_99 | IntoFocus assumption | 150% to 167% | Yes | IntoFocus view | Sources are context only |
| miscategorized_lift (held) | IntoFocus assumption, no credible source | 133% | Yes | IntoFocus view | The one case found showed no effect |
| aplus_lift | Published source (Amazon, "up to") | 100% | Yes | Low | A ceiling from Amazon's own data, method not published |
| bullet_lift_per_missing | IntoFocus assumption: Amazon's A+ lift ÷ 5 | 100% | Yes | Low | Derived from the A+ benchmark |
| content_lift_cap | IntoFocus assumption | Fixed | Cap, not graded | n/a | |
| keepa_monthly_sold_multiplier | IntoFocus calibration, proposed | 67% | On no approved line yet | Medium when used | Our own measurement on 14 listings |
| ai_unbranded_share, ai_branded_share | IntoFocus assumption (decision 112) | 213% | Yes | Low | Set from ten cited figures (an Amazon disclosure as floor, surveys, forecasts) |
| ai_recommendation_conversion | IntoFocus assumption | 100% | Yes | IntoFocus view | Sources give direction only |
| ai_relative_gap_cap | IntoFocus assumption | Fixed | Cap, not graded | n/a | |
| brand_pages_source_share | IntoFocus assumption (plan target) | Fixed, multiplies the figure | Yes | IntoFocus view | A target we chose; the sources give a different, lower figure |
| brand_site_first_year_capture | IntoFocus assumption | 150% | Yes | IntoFocus view | The source shows an effect and does not size it |
| family_page_credit | IntoFocus assumption (Brian, 30 Nov 2026) | Fixed | Yes, on the exact-pages slice | IntoFocus view | No source |
| online_sales_share | Published source for low and mid | 140% | Yes | Medium | US Census measurement; the high is ours |
| brand_revenue:fender, brand_revenue:ledlenser | Public placeholder | Fixed, multiplies the figure | Yes | Low | A public figure standing in for the client's own |
| rank_curve:* | IntoFocus calibration on SmartScout data | n/a | Yes, where a listing has no SmartScout sales | Medium | Our own measurement on the client's listings |
| Listing sales (SmartScout), out-of-stock and Buy Box days (Keepa) | Measured | One value | Yes | Medium for sales; High for days and states | A third-party estimate of sales; a direct reading of state |
| AI picks (`command.ai_answer_readings`) | Measured | One value | Yes | High | The dashboard's own readings |

**The lines**

| Line | Inputs that matter | Grade | With the "largest effect on the range" rule |
|---|---|---|---|
| 1. Out of stock (R-17) | Listing sales (Medium), days (High), `brand_loss_share` (Medium) | **Medium** | Medium |
| 2. Buy Box withheld (R-06) | Sales per day with the Buy Box (Medium), days (High). `buy_box_lost_share` swings exactly 25%, so it does not matter | **Medium** | Low |
| 3. MAP, beside the total (at risk) | Gap and units (Medium), `map_volume_kept` (Low) | **Low** | Low |
| 4. Splintered listings | `splintered_lift` (Low) | **Low** | Low |
| 5. Missing Amazon specs | `spec_lift_*` (IntoFocus view) | **IntoFocus view** | IntoFocus view |
| Fill all five Amazon bullets | `bullet_lift_per_missing` (Low) | **Low** | Low |
| 6. Miscategorized (held) | `miscategorized_lift` (IntoFocus view) | **IntoFocus view** | IntoFocus view |
| 7. A+ content | `aplus_lift` (Low) | **Low** | Low |
| 8. Unbranded Discovery gap | AI share (Low), `ai_recommendation_conversion` (IntoFocus view), AI picks (High), sales base | **IntoFocus view** | Low |
| 9. Branded Consideration gap | Same | **IntoFocus view** | Low |
| Exact official pages slice (item 2) | Parent lines 8 and 9, `brand_pages_source_share`, `brand_site_first_year_capture` | **IntoFocus view** | IntoFocus view |
| Outreach slice (item 5) | Parent lines 8 and 9, the 85% left after brand pages | **IntoFocus view** | IntoFocus view |
| Phase 1, monthly potential, still open, Catalog Health and AI Readiness spoke totals | Rollup of lines 1, 2, 4, 5, 7 and bullets | **Worked out per client** (rule 5). Low or IntoFocus view, depending on which lines are large | Same |
| Measured total, AI Search spoke total | Rollup that includes lines 8 and 9 | **Worked out per client.** IntoFocus view wherever lines 8 and 9 are more than a quarter of it | Worked out per client; Low at best |
| Enterprise Potential | `brand_revenue:*` (Low), `online_sales_share` (Medium), lines 8 and 9 | **IntoFocus view** | Low |
| Won back to date | The estimate each Done item carried | **The grade of each line when it was marked Done**, rolled up by rule 5 | Same |
| Observed result after a fix (ST-10, later) | The client's own before and after | **High**, labeled "observed after the fix" | High |

**Proposed in `docs/ai-demand-gap-proposal.md` revision 4 (not in the register)**

| Figure | Inputs that matter | Grade |
|---|---|---|
| AI demand gap (base) | Searches (Medium), AI questions per search (Medium, swing 60%), visits per recommendation (Medium, swing 77%), engine weights (Medium), AI picks (High), price (High). Purchases per visit swings 24% and does not matter | **Medium** |
| AI lead at risk (base) | Same inputs | **Medium**, shown as a scenario |
| Amazon assistant gap (base) | Amazon sales on listings with a gap (Medium), share the assistant adds (Medium at the low, a company disclosure; swing 79%), share a listing with a gap misses (Low: set from two industry studies of what the assistant recommends; swing 100%) | **Low** |
| 12-month projection | Growth 35% / 71% / 130%: last year's measured rate and a forecast, used as next year's | **Low** |
| AI demand gap, AI lead at risk, Amazon assistant gap (AI-forward) | The AI-forward share, 15% / 20% / 30% | **IntoFocus view** |

**One judgment call to flag.** The share a listing with a gap misses (25% / 50% / 75%) is listed in revision 3 as an IntoFocus assumption with two industry studies as support. This doc grades it Low because those studies bound it: the assistant almost never recommends a listing that is out of stock (1.6%) or has no Featured Offer (1.9%). If Brian reads it as direction only, the Amazon assistant gap becomes IntoFocus view. Brian accepted showing the line with a Low grade; the rule supports that reading.

## 5. On screen

**The form.** After "analyst estimate": one word, then a small three-step meter. The word is always shown. The meter repeats it and is hidden from screen readers.

| Grade | Word on screen | Meter | Tooltip (DRAFT; Brian owns wording) |
|---|---|---|---|
| High | High | Three of three steps filled | "Certainty: High. Built on your own data." |
| Medium | Medium | Two of three | "Certainty: Medium. Built on a published measurement: {input}, {source}, {date}." |
| Low | Low | One of three | "Certainty: Low. Built on an industry benchmark: {input}, {source}, {date}." |
| IntoFocus view | IntoFocus view | None filled, outline only | "IntoFocus view. Built on our assumption: {input}. Click for the reasoning and sources." |

**Examples (DRAFT)**

- $13.4K a month · analyst estimate · Medium
- $5.6K a month at risk · scenario · analyst estimate · Medium
- $9.5K a month · analyst estimate · Low · inside listing fixes
- AI-forward: $82K a month · analyst estimate · IntoFocus view

**Rules for the build**

- The grade is computed from the register, never typed by hand. Each register row gains one field, its input grade. A test keeps the grade on screen equal to the rule, as a test keeps the register equal to the code today.
- The tooltip names the one input that decided the grade, with its source and date. The Calculation trail lists every input with its own grade.
- "analyst estimate" stays on every dollar. The grade never replaces it.
- One ink color for the meter. No red or green: a Low grade is not an error.
- The meter uses the project's own tooltip component (`.cursor/rules/custom-tooltips.mdc`).
- "Not available*" figures show no grade.
- The grade is a required label, like "analyst estimate". It states what the figure is built on. It is not a qualifier that says what the figure is not, so it fits the "let the data speak" rule.
- No competitor of IntoFocus is named in any tooltip. Source names in tooltips are the publisher of the study or count.

## 6. How a grade improves

| From | To | What does it |
|---|---|---|
| Medium (sales estimated by a third party) | High | The client's own sales records for the listing (Seller Central or Vendor Central), and an observed result after the fix in place of the benchmark (ST-10) |
| Low or IntoFocus view (a lift) | Medium, then High | Results from confirmed fixes replace the benchmark: pooled across clients, unnamed (Medium); the client's own results (High). The replacement rule is in `docs/dollar-framework-proposal.md` section 4 |
| Medium (AI demand gap) | High | The client's AI-referred sales from its own analytics (`docs/ai-demand-gap-proposal.md` section 9), once a category has 30 AI-referred purchases in 90 days |
| IntoFocus view (AI-forward) | Stays IntoFocus view | It is a view of the future by design. Its inputs are re-read each quarter |

## 7. Decisions for Brian

| # | Decision | Recommendation | Alternative |
|---|---|---|---|
| 1 | The four grades as defined in section 2 | Approve | |
| 2 | The mixed-input rule: the weakest input that matters decides; "matters" is more than a quarter of the mid. **Approved by Brian Magazu, 9 Dec 2026** | Approved | The input with the largest effect on the range decides. It changes two lines (section 4) |
| 3 | Third-party sales estimates (SmartScout, Keepa) grade Medium, not High | Approve. It keeps High for the client's own records and makes sharing them worth something | Grade them High. Then Buy Box (line 2) is High today, and out of stock stays Medium |
| 4 | An IntoFocus assumption set from or bounded by a cited figure grades Low; one with direction-only sources grades IntoFocus view | Approve | Every IntoFocus assumption grades IntoFocus view. Then lines 3, 4, 7 and bullets also become IntoFocus view |
| 5 | Amazon assistant gap grades Low (the judgment call in section 4) | Approve | IntoFocus view |
| 6 | Rollups take the lowest grade among lines over a quarter of the total, per client | Approve | Show no grade on rollups; grades on lines only |
| 7 | The on-screen form: word plus three-step meter, reason in the tooltip | Approve. Brian owns the wording | Word only, no meter |
| 8 | `buy_box_lost_share` sits exactly on the 25% line | Leave the rule as it is. Line 2 is Medium | Change "more than a quarter" to "a quarter or more". Line 2 becomes Low |

No client fees or IntoFocus pricing appear anywhere.
