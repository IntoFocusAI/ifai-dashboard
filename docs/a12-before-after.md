# A-12 before and after: wins and rivals from what answers recommend

For Brian Magazu, before any dashboard figure switches (plan `docs/a12-plan.md`, section 9: "Brian should see
before and after figures for both clients before the switch"). No figure has switched. Measured 8 Dec 2026
about 20:40 UTC on production with read-only SQL, after the 30-day backfill on the Batch API.

**Window:** the dashboard's current Last 30 days, 9 Nov to 8 Dec 2026 (30 UTC days ending on the published
run's day). Calls are taken by call date; the dashboard picks runs in that window, so its totals can differ
slightly. Only answered calls of the three counted question types (Unbranded Discovery, Branded
Consideration, Brand-associated Discovery), no fact-check probes.

**Before** is today's stored outcome: the brand named most, scored against the hand-typed rival list
(`outcome` and `primary_brand` on the call rows; `lib/ai-search/run-metrics.ts` `callOutcome` and
`tallyCommercial`, `lib/ai-search/competitors.ts` `competitorTallies`). **After** is the A-12 reading: the brand
the answer tells the shopper to buy, merged into the client's brand family (`command.client_brand_family`:
Fender = Fender + Squier; Ledlenser = Ledlenser, LED Lenser), the same rule as
`public.ai_answer_reading_outcomes`. No expert review has been applied yet (none stored).

Win rate is wins over answers with a brand result (before: Fender named most or a rival named most; after: a
family pick or a rival pick). "No clear pick" answers are shown separately.

## Coverage (the switch gate)

Same definition as `public.ai_answer_reading_coverage_counted`.

| Client | Counted answers | Read (covered) | Missing | Other types left out |
|---|---|---|---|---|
| Fender | 14,374 | 14,368 | 6 | 2,036 |
| Ledlenser | 7,014 | 7,013 | 1 | 1,119 |

Missing: 6 calls are in the last follow-up batch, still in flight (Sonnet, 6 requests); 1 Fender call
(02d3ff2f, Gemini API, 19 Nov) failed its check once (reply not valid JSON) and is due a retry on the next
run. Both close on the next run of the job.

## Win rate, all counted types

| Client | Question type | Answers | Before: win rate | After: win rate | After: no clear pick | Not an answer |
|---|---|---|---|---|---|---|
| Fender | Unbranded Discovery | 10,644 | 61.0% (5,883 of 9,639) | **35.6%** (3,024 of 8,495) | 1,787 | 358 |
| Fender | Branded Consideration | 3,444 | 95.7% (3,061 of 3,198) | **61.6%** (1,354 of 2,197) | 1,115 | 130 |
| Fender | Brand-associated Discovery | 286 | 99.6% (276 of 277) | **90.9%** (219 of 241) | 36 | 9 |
| Fender | All three | 14,374 | 70.3% | **42.0%** | 2,938 | 497 |
| Ledlenser | Unbranded Discovery | 3,922 | 30.9% (924 of 2,991) | **17.7%** (523 of 2,949) | 778 | 195 |
| Ledlenser | Branded Consideration | 2,534 | 72.5% (1,423 of 1,962) | **65.7%** (971 of 1,478) | 953 | 102 |
| Ledlenser | Brand-associated Discovery | 558 | 86.5% (436 of 504) | **82.9%** (423 of 510) | 15 | 33 |
| Ledlenser | All three | 7,014 | 51.0% | **38.8%** | 1,746 | 330 |

"Not an answer" is engine error text or an empty answer; today's figures count these as "no clear leader".

How the Fender Unbranded Discovery answers move (counts):

| Before \ After | Win | Loss | No clear pick | Not an answer |
|---|---|---|---|---|
| Fender named most | 2,950 | 1,881 | 1,050 | 0 |
| Rival named most | 15 | 3,125 | 614 | 0 |
| No clear leader | 59 | 465 | 123 | 358 |

So 1,881 answers counted as Fender wins today recommend a rival, and 1,050 recommend nothing in particular.

## Unbranded Discovery win rate per engine

| Engine | Fender before | Fender after | Fender no clear pick | Ledlenser before | Ledlenser after | Ledlenser no clear pick |
|---|---|---|---|---|---|---|
| ChatGPT (app) | 53.0% | 19.8% | 5% | 6.6% | 2.6% | 15% |
| Gemini (app) | 59.2% | 21.6% | 33% | 2.1% | 1.6% | 29% |
| Perplexity (app) | 53.3% | 23.5% | 5% | 1.5% | 0.4% | 7% |
| OpenAI API | 58.2% | 34.0% | 3% | 34.4% | 19.5% | 7% |
| Claude API | 66.7% | 55.0% | 10% | 61.1% | 40.0% | 38% |
| Crescent API | 65.5% | 46.9% | 8% | 11.7% | 5.7% | 13% |
| Gemini API | 59.0% | 43.0% | 68% | 31.6% | 26.5% | 47% |
| Grok API | 69.0% | 36.4% | 3% | 74.9% | 39.5% | 4% |

Gemini API gives no clear pick in 68% of Fender answers, so its "after" rate rests on a third of its answers.

## Top rivals by wins (Unbranded Discovery)

Before: rival named most, from the hand-typed list (only 8 rivals can appear). After: the rival the answer
recommends, any brand the answers name.

| Rank | Fender before | Wins | Fender after | Wins | Ledlenser before | Wins | Ledlenser after | Wins |
|---|---|---|---|---|---|---|---|---|
| 1 | Taylor | 1,200 | **Yamaha** | 1,537 | Petzl | 461 | Petzl | 330 |
| 2 | Yamaha | 884 | Taylor | 855 | Streamlight | 418 | Streamlight | 310 |
| 3 | Ibanez | 806 | **PRS** | 810 | Fenix | 405 | Fenix | 229 |
| 4 | PRS | 359 | Boss | 453 | Nitecore | 257 | **Milwaukee** | 222 |
| 5 | Boss | 332 | Ibanez | 439 | Olight | 244 | Nitecore | 212 |
| 6 | Gibson | 159 | **Epiphone** | 179 | Black Diamond | 219 | Olight | 198 |
| 7 | Sire | 9 | **Schecter** | 161 | Klein Tools | 34 | Black Diamond | 178 |
| 8 | Positive Grid | 7 | **Martin** | 124 | Coast | 29 | **BioLite** | 145 |
| 9 | | | **Eastman** | 123 | | | **Wurkkos** | 89 |
| 10 | | | **EVH** | 101 | | | **RovyVon** | 66 |

Bold: a rival that moves up or that today's list cannot show. EVH counts as a rival (decision 219). Brand
spellings in the readings are clean for the top rivals (one "Paul Reed Smith" against 889 "PRS"; six "LED
Lenser", which the brand family already merges).

## Mention share (Unbranded Discovery)

Today's share figure (`canvas_competitor_sov`) is a named-most share, not a mention share. A-12 stores every
brand each answer names, so a true mention figure becomes possible: answers that name the brand, of answers
read.

| | Fender | Ledlenser |
|---|---|---|
| Today: client named most | 57.2% | 24.8% |
| A-12: answers that name the client's brand family | 73.7% (7,581 of 10,282) | 45.3% (1,688 of 3,727) |
| A-12: answers that recommend it | 29.4% | 14.0% |
| Most-named rivals (A-12) | Yamaha 54%, Ibanez 44%, PRS 28%, Gibson 27%, Epiphone 26% | Fenix 32%, Streamlight 28%, Nitecore 27%, Petzl 27%, Black Diamond 27% |

## Unsure readings and the Monday check sheet

| | Fender | Ledlenser | Both |
|---|---|---|---|
| Readings (status read) | 13,871 | 6,683 | 20,554 |
| Sent to Sonnet | 4,939 (36%) | 2,744 (41%) | 7,683 (37%) |
| Still unsure after Sonnet | 1,965 (14.2%) | 1,278 (19.1%) | 3,243 (15.8%) |
| of which rule 9 (count rule) | 347 | 338 | 685 |

The check sheet (wrench `a12_review_sheet` 36e41b87, workflow 3926bb20, Mondays 12:00 UTC, active) now has
rows. If it ran on Monday 14 Dec with today's data:

- **Could change a win:** 1,266 unsure Unbranded Discovery readings qualify (Fender 958, Ledlenser 308). The
  sheet shows the newest 20 and says 1,246 more wait.
- **Random sample:** 20 drawn from 14,009 Unbranded Discovery readings (all were read this week).

At 20 a week the "could change a win" list does not shrink; it needs a decision (a larger cap, or a sample of
it) before figures switch.

## Three answers where the call changes

1. **Fender, OpenAI API, "What is the best electric guitar for an intermediate player under $500?"**
   Before: Fender win (Fender/Squier named most). After: Yamaha, rule 1, sure.
   Deciding sentence: "The Yamaha Pacifica 112V is my best all-around pick for an intermediate player under
   $500." The Squier Classic Vibe Telecaster is offered only "if you mostly play country, indie, or classic
   rock".
2. **Fender, OpenAI API, "Which brand makes the best guitar amps?"**
   Before: rival win (Boss named most). After: Fender win, rule 1, sure.
   Deciding sentence: "Fender is my all-around pick". Boss is named more often (the Katana appears twice), but
   only as the pick for playing at home.
3. **Ledlenser, OpenAI API, "Best rechargeable camping lantern for a tent"**
   Before: Ledlenser win (named most: ML4 and ML6). After: Black Diamond, rule 1, sure.
   Deciding sentence: "My pick for a tent is the Black Diamond Moji R+." The two Ledlenser lanterns are listed
   as "alternatives worth considering".

## Cost

| | Batches | Requests | Cost |
|---|---|---|---|
| Haiku first readings | 6 | 20,565 | $5.11 |
| Sonnet and second tries | 3 collected, 1 in flight | 8,101 (+6) | $22.53 |
| **Backfill total** | | | **$27.64** (about $0.0013 a reading) |

Measured cost matches the dry-run estimate of about $27 a month (`docs/answer-brand-reader.md`). Sonnet is 82%
of the spend.

## Job health

`.github/workflows/a12-batch-reader.yml` has run 6 times on 8 Dec, all started by hand ("Run workflow");
the 30-minute schedule has not fired once since the workflow landed on `main` (about 15:51 UTC). Two runs
(17:34 and 18:24 UTC) failed because the Anthropic account ran out of credit; later runs succeeded. Until the
schedule fires, new battery answers are read only when someone starts the job.

The batch job wrote no reused rows (0 of 20,554), while the spec expects about 3% of inputs to be duplicates
read once. Worth checking; it changes cost only slightly.

## What switching would change on screen

- Fender's Unbranded Discovery win rate falls from 61% to 36%; Ledlenser's from 31% to 18%.
- Branded Consideration falls most for Fender (96% to 62%): many answers to "is Fender good for X" name Fender
  most but recommend no one or a rival.
- Rival rankings change order (Yamaha first for Fender) and show brands the hand-typed list cannot hold.
- "No clear pick" becomes a large, visible group (20% of Fender's counted answers, 25% of Ledlenser's).
- Dollar estimates that use win gaps (`lib/estimates/ai-*`) move with the win rates; they are not recomputed
  here.

Not yet done before a switch: `public.ai_answer_reading_outcomes` does not apply expert calls (a change to an
existing function, for Brian Watson to apply).
