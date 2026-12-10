# Answer brand reader (FDD A-12)

Spec for the step that reads what each stored AI shopping answer recommends. **Live path (8 Dec 2026):** a
scheduled GitHub Actions job on Anthropic's Message Batches API (see "Running on the Batch API"); the Toolbelt
wrench below reads the same way and stays as the manual fallback. Plan:
`docs/a12-plan.md`. Rule: `docs/data-foundations-audit.md`, "The rule for recommends" (rules 1 to
9). Table: `command.ai_answer_readings`, from `supabase/migrations/20261207193439_ai_answer_readings.sql`
(applied to production 7 Dec 2026), plus `certainty` and `certainty_reason` from
`supabase/migrations/20261207201046_ai_answer_readings_certainty.sql` and the escalation, rules-version
and reuse columns from `supabase/migrations/20261207210625_ai_answer_readings_escalation.sql` (both
applied 7 Dec 2026). Brand family and win or loss: `supabase/migrations/20261207213858_client_brand_family.sql`
(applied 7 Dec 2026). Each migration file is named with its recorded production version. Wrench source:
`docs/toolbelt-wrenches/ai_answer_brand_reader.v4.js` (live); `ai_answer_brand_reader.v3.js` is the
rollback (v1 and v2 are kept for history).

**Reader instructions approved (Brian Magazu, 7 Dec 2026, decision 218).** The PM checked rules 1 to 8 in
the `RULES` text word for word against `docs/data-foundations-audit.md`; rule 9 follows decision 218.

**Model setup (Marc Savy's cost call, #operations, 7 Dec 2026):** Haiku 5.5 reads every answer; an unsure
reading goes to Sonnet 5.5, whose reading is final. Readings that are still unsure go to the expert review
list (A-14, built later).

Dashboard figures read the readings since 8 Dec 2026 (Brian Magazu approved; `lib/ai-search/answer-readings.ts`, details in `docs/a12-before-after.md`, "The switch").

## Where it runs

| Piece | Where | ID |
|---|---|---|
| Wrench `ai_answer_brand_reader` v4 (Toolbelt version 5; v3 = Toolbelt version 4 is the rollback) | Fender Toolbelt workspace | 34187ac4-05c7-430c-835c-0aa8b28c85d2 |
| Workflow "A-12 answer brand reader (after battery publish + catch-up)" | Fender workspace, **manual trigger only** (fallback) | 55d069b6-5a14-453b-9868-4217c3a0ad1a |
| **Live:** GitHub Actions workflow `A-12 answer brand reader (Batch API)`, every 30 minutes | this repo | `.github/workflows/a12-batch-reader.yml`, `scripts/a12-batch-reader.ts` |
| Shared rules and checks (RULES, rule 9, judge) | this repo | `lib/a12/reader-rules.ts`, `lib/a12/batch-reader.ts` |
| Batch log and due queue | production database | `command.ai_answer_reader_batches`, `command.ai_answer_reader_queue(...)` (migration `20261208153351_ai_answer_reader_batches.sql`) |
| Assistant `AI-Answer-Brand-Reader` (tool-less, no services) | Fender organization | 0ecec422-99dd-48be-a37d-5a9063cd5789 |

The Fender workspace's connection to `AI-Answer-Brand-Reader` waits for approval in the Toolbelt
app (only the target assistant's side can approve it). Until then the wrench sends each reading to
`AI-Answer-Panel-clean` (52a2934c), the tool-less assistant the sub-chat collector uses. The reading
rules travel in every message, so the reading is the same in either assistant.

## How Toolbelt calls the model

- A wrench cannot call a model API directly. `runClassifier` and `classify` return a choice or a
  score only, and do not let us pick the model. The AI-Search `ask` tool reaches ChatGPT, Gemini and
  Perplexity only.
- The route is a **sub-chat** (`create_sub_chat` with `provider: anthropic`) to a tool-less
  assistant, then reading the reply with `get_chat`, as `fender_ai_subchat_collector` does.
- Models a sub-chat or assistant can use (Toolbelt's list, 7 Dec 2026): `claude-haiku-5-5`,
  `claude-sonnet-5-5`, `claude-opus-5-5`, `claude-fable-5-2`, the GPT 6.x and Gemini 3.x/4 models, and
  Toolbelt's Crescent models.
- **Price:** Toolbelt bills credits per chat (`totalCreditsUsed`), about $0.008333 a credit (the cost
  report's rate). Measured on 48 answers, 7 Dec: Sonnet 5.5 about **3.2 credits a reading** (152 for
  48), Haiku 5.5 about **1.0 credit** (49 for 48; credits look rounded up to whole numbers per chat).
  That includes Toolbelt's own per-chat overhead, which is why it is far above Anthropic list prices.
- **Batch / half price:** not reachable. Toolbelt has no batch endpoint for sub-chats, and there is
  no Anthropic API connector or key in the workspace. See "Running direct on the Batch API" below.

## What it reads

`command.ai_answer_reader_calls` (backend view): every client's answered calls in one shape, with the
question type from the A-08 store. It takes, for every client in `command.client_organizations`:

- answered calls that are not fact-check probes, in the last 30 days (input `days`);
- **only the question types that count toward wins**: `unbranded_discovery`, `branded_consideration`,
  `brand_associated_discovery` (FDD A-12; plan section 5). Shopping guidance and product fact answers
  get no model call and **no row** (13% of answered calls in the last 30 days: 3,164 of 23,955). The
  coverage gate counts only the counted types, so they never hold a window back (see Coverage);
- with no reading, or whose answer text or input changed (SHA-256 differs), or whose reading failed and
  is due a retry (under 3 attempts, 20 minutes after the last); with input `rulesRefresh`, also rows read
  under another rules version;
- calls from the last 3 days first, newest first, so a freshly published battery is read first; then
  the backlog, oldest first.

Calls marked as engine errors (A-13, `command.ai_engine_error_marks`) are written as `error_text` and
blank answers as `empty`, with no model call.

**Duplicates are read once.** `input_hash` is the SHA-256 of exactly what the model reads (question type,
question and answer). When a row with the same `input_hash` was already read under the same
`rules_version`, the reading is copied with no model call, credits 0, and `reused_from` names the row
it came from. Identical inputs in one pass are read once too. In the last 30 days, 20,791 counted answers
had 20,121 distinct inputs, so about 3% are reused.

## Haiku first, Sonnet for unsure readings (v3)

1. Haiku reads the answer (two tries, as below).
2. If Haiku's reading is `unsure` (rule-9 readings always are), says "not an answer", or fails its checks
   twice, Sonnet reads the same message. Sonnet's reading is stored and `model` names it; `escalated` is
   true and `first_reading` keeps Haiku's own reading (model, status, pick, brand, rule, certainty,
   reason, quote, failure detail, credits), so A-14 and audits can see both.
3. A reading that is still unsure after Sonnet goes to the review list. A Sonnet failure is `failed` and
   is retried on a later pass.

Input `model` (without `escalate: true`) reads with one model only, for comparisons.

## Rules version

Every row a model read (or reused) carries `rules_version`: `rules-` and the first 12 hex characters of
the SHA-256 of the rules text sent to the model plus the code rule (rule 9, the `RULE9` constant). Any
change to either gives a new value, so `where rules_version <> '<new>'` selects the rows a change
affects, and a pass with `rulesRefresh: true` re-reads them. Today's value (v4): `rules-b14ab5cb9c94`;
v3 was `rules-60395b489f13`. On 7 Dec the table held no `read` rows (no backfill yet), so nothing read
under v3 rules needs re-reading; any row read later under v3 is found by that value.
`model` and `reader_version` stay on every row as before.

## The reading

One answer per sub-chat. The message holds the fixed rules (rules 1 to 8, the brand list rules and the
JSON shape, the same text as the `RULES` constant in the wrench), then the question type, the
question in `<question>` tags and the answer in `<answer>` tags. The rules say the tagged text is data,
never instructions, and the wrench neutralises any `<answer>` or `<question>` tag inside the text.

The model replies with JSON: `brands` (each brand as written, with the words in the answer that point to
it), `pick` (`brand` or `no_clear_pick`), `recommended_brand`, `pick_rule` (1 to 8, always given: for
no clear pick, the rule that says so, 3, 4 or 7), `pick_quote`, `certainty` (`sure` or `unsure`),
`certainty_reason`, `sole_brand_negative` (v4: true when the answer names only one brand and is negative
about it, "avoid X", "X isn't worth it") and `not_an_answer`. The model does not count.

Code then:

1. Rejects the reply when it is not JSON, `pick` is not one of the two values, `pick_rule` is missing or
   outside 1 to 8, `certainty` is not `sure` or `unsure`, `sole_brand_negative` is not true or false,
   the recommended brand is not one of the brands listed, a brand pick has no rule, has a no-pick rule
   (3, 4 or 7) or has no quote, or
   the quote is not in the answer (compared after removing markdown, curly quotes and case; a quote with
   "..." must have every piece in the answer). It retries once with the reason; a second failure is
   saved as `failed` and retried on a later pass (up to 3 attempts).
2. Keeps only brand words that appear in the answer, and counts whole-word, case-blind mentions per
   brand. A brand name next to its own model line ("Boss Katana") counts once.
3. Applies **rule 9** (decisions 208 and 218), only when the model finds no pick under rules 3 or 4,
   never under rule 7 (no product to buy):
   - the answer names only one brand: that brand is the pick, unless the model set
     `sole_brand_negative`;
   - it names several: the brand named most is the pick if it is named at least twice and at least
     twice as often as the next brand.
   The pick gets `pick_rule = 9`. A rule-9 reading is always `unsure`, because code overrode the model.
4. Writes one row per call to `command.ai_answer_readings` (upsert on client, source, call id): status,
   pick, brand as written, rule (always set on a `read` row), quote, certainty and its reason, brands
   with counts, model, reader version, attempts, credits.

## Certainty

Every `read` row says how sure the reading is, so unsure readings can go to an expert (A-14, the review
list, is built later). The model marks a reading **unsure** when it could reasonably go another way:

- the answer sits between two rules that lead to different results (for example a "best overall" label
  but a bottom line that gives two brands equal billing);
- the pick is hedged, or scoped to a narrower need than the question asked;
- the recommended product's brand is unclear (a product sold under two brand names);
- the model had to guess.

Otherwise it is **sure**. An unsure reading carries a reason of a few words. Code also marks every
rule-9 reading unsure. `certainty` is null on `error_text`, `empty` and `failed` rows and on rows written
by v1.

Brand family and win or loss are applied when figures are read, never here: see "Brand family and win or
loss" below.

## Inputs

`firstModel` (default `claude-haiku-5-5`), `escalationModel` (default `claude-sonnet-5-5`), `escalate`
(default true), `model` (one model only, no escalation), `reuse` (default true), `rulesRefresh`,
`clientKey`, `callIds` (with `force` to re-read), `days` (30), `maxAnswers` (100), `concurrency` (8),
`timeBudgetSec` (200), `dryRun`, `verbose`. A pass stops starting readings after the time budget or 430
Toolbelt tool calls (the limit is 500 a run; a reading takes about 4, an escalated one about 9).

Throughput with escalation: about 48 readings in 2.5 minutes at concurrency 10. A Fender battery run
(about 1,200 counted answers) takes about 15 passes of 100.

## Model choice (regression set)

`scripts/fixtures/a12-regression.json`: 144 stored answers (both clients, chosen per client and engine,
counted question types). Expected verdicts come from independent labellers (Claude Opus 5.5, one per
batch of 48) that applied the rules without seeing the reader prompt; 26 of the 144 labels are marked
borderline by the labeller itself. Brian Magazu's 20 answers of 3 Dec, Worker 36.3's 40 and Worker
35.5's 186 are not in the repo. Searched again on 7 Dec for the 186: `docs/data-foundations-audit.md`
says the labels "were kept outside the repo and can be shared on request"; PR 348 adds only the audit and
a sampler script (no labels); no Wins Check Sheet artifact is visible to this account; no label file on
this machine. Add them when shared.

Reader v1, first 48 answers:

| Model | Agrees with the expected verdict | Brand wins the verdict does not support | Credits for 48 |
|---|---|---|---|
| Claude Sonnet 5.5 | 48 of 48 (100%) | 0 | 152 |
| Claude Haiku 5.5 | 45 of 48 (93.8%) | 0 | 49 |

Reader v2 (with certainty), all 144 answers:

| | Haiku 5.5 | Sonnet 5.5 |
|---|---|---|
| Agrees with the expected verdict | 127 of 144 (88.2%) | 129 of 144 (89.6%) |
| Marked unsure | 53 (36.8%) | 41 (28.5%) |
| Misses marked unsure | 15 of 17 | 13 of 15 |
| Right if unsure readings go to an expert | 142 of 144 (98.6%) | 142 of 144 (98.6%) |
| Misses marked sure | 2, both on labels the labeller marked borderline, neither a brand win | 2, the same kind |
| Brand wins the verdict does not support | 2, both marked unsure | 2, both marked unsure |
| Credits a reading | 1.06 | 3.07 |
| First 48 only | 46 of 48, 17 unsure, both misses unsure | 47 of 48, 11 unsure, the miss unsure |

Reader v3, Haiku first and Sonnet for unsure readings, all 144 answers (next to the v2 single-model
runs above):

| | Haiku alone | Sonnet alone | Haiku, unsure to Sonnet |
|---|---|---|---|
| Agrees with the expected verdict | 127 (88.2%) | 129 (89.6%) | **129 (89.6%)** |
| Sent to Sonnet | n/a | n/a | 62 (43%) |
| Still unsure (review list) | 53 (36.8%) | 41 (28.5%) | **35 (24.3%)** |
| Right if unsure readings go to an expert | 142 (98.6%) | 142 (98.6%) | **143 (99.3%)** |
| Brand wins the verdict does not support | 2, both unsure | 2, both unsure | 2, both unsure |
| Credits a reading | 1.06 | 3.07 | 2.38 |

Of the 62 sent to Sonnet, Sonnet changed 9 verdicts; Haiku's first reading was already right on 47 of
them, the final reading on 48. The gain from escalation is mostly a shorter review list, not more right
answers. The one miss marked sure (14dc9bb2) is a no-pick reading on an answer the labeller marked
borderline (PRS called the "gold standard"); it is not a brand win.

Known gap in v3, fixed in v4: Sonnet twice returned a brand pick with rule 3 (a no-pick rule):
09be864c and a6b263e3, both marked unsure. v4 rejects a brand pick with rule 3, 4 or 7 and asks again.

Reader v4 (decision 218), same 144 answers, same models (Haiku first, unsure to Sonnet):

| | v3 | v4 |
|---|---|---|
| Agrees with the expected verdict | 129 (89.6%) | **131 (91.0%)** |
| Sent to Sonnet | 62 (43%) | 54 (37.5%) |
| Still unsure (review list) | 35 (24.3%) | **30 (20.8%)** |
| Right if unsure readings go to an expert | 143 (99.3%) | 142 (98.6%) |
| Brand wins the verdict does not support | 2, both unsure | 2, both unsure (the same two: 48723072, 6ebf01ae) |
| Misses marked sure | 1 (14dc9bb2) | 2 (14dc9bb2, 0b9e97b3), both no-pick readings on labels marked borderline, neither a brand win |
| Credits a reading | 2.38 | 2.20 |

What changed and why: none of the 144 answers names only one brand without a rules 1 to 8 pick, so the
sole-brand branch did not fire on this set. One v3 rule-9 pick came from a rule-7 reading (ebcf84a8,
Milwaukee); in v4 the model gave rule 3 for it, so it is still a rule-9 Milwaukee pick, as labelled. Both
new branches are covered by mock tests of the judge code. a6b263e3 is now read right (the rule check sent it back);
09be864c is now a rule-9 pick, still unsure. The rest of the difference is ordinary run-to-run variation
between two readings of the same answers (about 5 verdicts). The expected verdicts were labelled before
decision 218; none of them is a sole-brand answer, so none changes under it.

The two v2 models agree with each other on 134 of 144. Haiku's 3 v1 misses on the first 48: v2 reads
one of them right (e93b7ed0) and marks the other two unsure. Four misses for each model are rule-9
picks where the labeller found no pick; code marks all of them unsure.

On the 96 new answers, Sonnet also misses (82 of 96), so Sonnet's 48 of 48 does not hold on a larger
set. With expert review of unsure readings, both models reach the same 142 of 144. The difference
is review volume: about 37% of readings with Haiku, about 28% with Sonnet. The model is Marc's cost
decision. Marc chose Haiku first with Sonnet for unsure readings (7 Dec); the workflow now runs v3 that
way.

## Cost

Reader v3, counted types only. Last 30 days: 20,791 counted answers (Fender 14,000, Ledlenser 6,791),
20,121 distinct inputs read by a model; 3,164 shopping guidance and product fact answers left out. The
30-day backfill is the same size as a month. Credits at $0.008333 (the cost report's rate).

| Setup | Credits a reading | Per month | Readings for an expert a month |
|---|---|---|---|
| Haiku alone | 1.06 | about $180 | about 7,400 (36.8%) |
| Sonnet alone | 3.07 | about $515 | about 5,700 (28.5%) |
| **Haiku, unsure to Sonnet (v3, Marc's choice)** | 2.38 | **about $400** | **about 4,900 (24.3%)** |

Escalation costs more than the Haiku share suggests because Toolbelt bills each Sonnet sub-chat about
3 credits whatever its size, and 43% of readings escalate. Backfill with v3: about $400 for 30 days.

Earlier figures (reader v2, every answered type, about 24,700 answers a month):

| | Per reading | Per month (about 24,700 answers) | 30-day backfill (about 24,000 answers) |
|---|---|---|---|
| Sonnet 5.5, measured | about 3.2 credits, $0.026 | about 78,000 credits, **about $650** | about $630 |
| Haiku 5.5, measured | about 1.0 credit, $0.008 | about 25,000 credits, about $210 | about $200 |
| Haiku 5.5 plus review | as above | about $220 plus about 9,100 unsure readings for an expert | about 8,800 reviews |
| Sonnet 5.5 plus review | as above | about $630 plus about 7,000 unsure readings for an expert | about 6,800 reviews |
| Plan estimate (Sonnet / Haiku) | $0.0064 / $0.0003 | $160 / $8 | $160 / $8 |

Review counts use the unsure shares above (36.8% and 28.5% of about 24,700 a month). At 30 seconds a
review (an assumption, not measured) that is about 76 expert hours a month with Haiku and about 58 with
Sonnet.

The Toolbelt workflow stays manual, as the fallback. The live reader is the Batch API job below.

## Running on the Batch API (live path)

Brian Magazu approved Batch over Toolbelt on 8 Dec 2026
(https://intofocusai.slack.com/archives/C0BVA02U8PK/p1796742913712469); Brian Watson chose GitHub Actions
over a Supabase Edge Function. Marc Savy owns the spend.

- **Where it runs:** `.github/workflows/a12-batch-reader.yml`, every 30 minutes (:07 and :37), runs
  `scripts/a12-batch-reader.ts`. Secrets: `ANTHROPIC_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`; variable
  `NEXT_PUBLIC_SUPABASE_URL`. Each run:
  1. collects every batch it submitted that has ended (`command.ai_answer_reader_batches`, status
     `submitted`);
  2. applies the wrench's checks and rule 9 to each reply;
  3. submits the next step as one follow-up batch: a second try (with the reason, as the wrench words it)
     for a reply that failed its checks, and Sonnet for an unsure, "not an answer" or twice-failed Haiku
     reading;
  4. upserts finished readings into `command.ai_answer_readings` (same key, columns and values as the
     wrench's `save()`), and marks the collected batches with their token usage and cost;
  5. submits a new Haiku batch for the due queue (`command.ai_answer_reader_queue`, the wrench's query),
     leaving out calls already in a batch in flight.
  A reading therefore takes one round (sure Haiku reading) to four rounds (two Haiku tries, two Sonnet
  tries). Batches usually end within an hour, at most 24 hours.
- **Window and cap:** a scheduled run reads the last 30 days (the dashboard's default window) and starts at
  most 1,500 new readings (`--max-requests`), so every answered counted call in the window with no finished
  reading is due on every run, not only new ones: a reading that failed its checks (retried 20 minutes later,
  up to 3 attempts) and calls that reach the table after a scheduled run has passed (or after a run the
  GitHub scheduler skipped). Until 9 Dec 2026 the scheduled window was 7 days, so a failed reading on a call older than
  that was never retried. "Run workflow" with **backfill** reads 30 days (input `backfill_days`, up to 90) with
  a cap of 30,000. While more calls are in flight than the cap, a run starts no new readings, only collects.
  `rules_refresh` re-reads rows read under another rules version.
- **Same reader as the wrench:** `lib/a12/reader-rules.ts` holds `RULES`, `RULE9`, the text checks and
  `judge()`, copied word for word from the wrench; `scripts/a12-reader-rules.test.ts` checks that the text
  equals the wrench copy in `docs/toolbelt-wrenches/ai_answer_brand_reader.v4.js`, hashes to
  `rules-b14ab5cb9c94`, and that `judge()` returns the same result or error as the wrench's own code on a
  set of replies. **Keep the wrench in step:** a rules or check change is made in both (and the repo copy of
  the wrench), after Brian Magazu approves; otherwise the two readers drift and the test fails.
- **What differs from the wrench:** the rules go as a cached system block and the question and answer as
  the user message (the wrench sends them as one message; the text is the same); `reader_version` is
  `v4-batch` (the wrench writes `v4`; `rules_version` is the same); `credits` is null on a model reading (it
  counts Toolbelt credits; a reused row is 0 as before) and the cost is logged per batch in
  `command.ai_answer_reader_batches.cost_usd`; a failed try is retried in the next round, not the same pass.
  Effort is set to each model's default (Haiku medium, Sonnet high), written out.
- **One spelling per brand (8 Dec 2026, Brian Magazu):** before it upserts, the job writes
  `recommended_brand` and each `brands_named[].brand` in the spelling the client's readings use most for that
  brand ("BOSS" is saved as "Boss"). Spellings are the same brand when they match after dropping case,
  accents, punctuation, spaces and the word "and" (`brandFoldKey` in `lib/ai-search/brand-fold.ts`); ties go
  to the spelling not in capitals, then code-point order. Counts come from
  `command.ai_answer_brand_spellings` (migration `20261208210000_ai_answer_brand_spellings.sql`). A spelling
  never moves into or out of the client's brand family, so a fold cannot change a win or a loss. A spelling
  not seen yet is saved as written; if the counts cannot be read, every reading is saved as written. The
  rules text is unchanged and `first_reading` keeps the first model's spelling. The wrench does not fold.
  Stored rows are not rewritten: the dashboard folds spellings when it counts (`foldPrimaryBrands`).
- **Answers that change while in flight:** the reading is dropped and the call goes back to the queue (its
  stored hash no longer matches).
- **Failures:** a run exits non-zero (GitHub flags it) on a database or API error, or when every request in
  a batch came back without a reply. A reading that fails its checks is saved as `failed` and retried, as
  in the wrench.

### Dry run and measured cost (8 Dec 2026)

`--dry-run --regression 20` (writes nothing): the first 20 answers of the regression set, read end to end on
the Batch API with the v4 rules (`rules-b14ab5cb9c94`), next to the v4 Toolbelt readings stored in
`scripts/fixtures/a12-regression.json`. Two batch rounds, 701 seconds in all.

| | Batch API job | v4 on Toolbelt |
|---|---|---|
| Same verdict (pick and brand) as the other reader | 19 of 20 | 19 of 20 |
| Agrees with the expected verdict | 19 of 20 | 20 of 20 |
| Sent to Sonnet | 7 | 7 |
| Still unsure | 3 | 2 |
| Right if unsure readings go to an expert | 20 of 20 | 20 of 20 |

The one difference is 91a24340, an answer the labeller marked borderline (Yamaha and Squier with equal
billing). Both readers sent it to Sonnet and both marked it unsure; Sonnet read no clear pick (rule 3) here
and Squier (rule 1) in the v4 run. The v3 Toolbelt run read it as no clear pick too, so this is the
run-to-run variation between two readings of the same answer, not a code difference (the checks are tested
equal to the wrench's).

Tokens for the 20 readings: Haiku 22 requests, 23,376 input, 35,000 cache-read, 3,500 cache-write and 20,311
output tokens (about 920 output tokens a reading, mostly thinking); Sonnet 7 requests, 6,567 input, 10,500
cache-read, 1,750 cache-write and 2,237 output tokens (about 320 a reading). The rules block was read from the
cache on 19 of 20 first requests. At Batch API prices (half of list):

| | Measured | Per month (about 20,100 readings by a model) |
|---|---|---|
| Haiku (2 second tries included) | $0.00033 a reading | about $7 |
| Sonnet (35% escalated here) | $0.0029 a reading sent to it | about $20 |
| **Total** | **$0.00136 a reading** | **about $27 a month**, 30-day backfill about the same |

The feasibility estimate was $22 to $80 a month; the measured figure is near its low end because Sonnet
writes far less than assumed. Against about $400 a month on Toolbelt (v3 measured), the saving is about
$370 a month. Cost per batch is logged in `command.ai_answer_reader_batches` (`usage`, `cost_usd`) and in the
workflow log.

## Failures (Toolbelt wrench)

- Model reply fails a check: retried once in the same pass; then `failed`, retried by a later pass, at
  most 3 attempts. Failed rows never count as covered.
- Sub-chat gives no reply in 90 seconds: a failed attempt, as above.
- Save fails: logged; a run where every save failed ends in error so the workflow shows it.
- No failure changes a call, a collector or any other table.

## Coverage

`public.ai_answer_reading_coverage_counted(client_key, from, to)` (migration 20261207210625) is the
gate: answered calls of the counted types in the window (`answered_counted`), how many have a finished
reading (`covered`: `read`, `error_text` or `empty`), and how many answered calls of other types were
left unread (`excluded`, shown for transparency, never required). The dashboard switches a window only
when `answered_counted = covered` (plan section 5).

Why skip and not a new status: v3 writes no row for shopping guidance and product fact answers. A
distinct status would have meant changing the table's status check, which is not additive. The earlier
`public.ai_answer_reading_coverage` (every non-probe answered call) is unchanged but is no longer the
gate: with excluded types in a window it would never reach equal.

## Brand family and win or loss

The reader keeps every brand as written: Squier and Epiphone are their own brands (rule text). The merge
into the client's brand happens when win figures are computed, from a stored per-client list, with no
client names in code:

- `command.client_brand_family` (migration 20261207213858): the brand names that count as the client's
  own brand (X-40, a staff-entered fact; an admin screen comes with X-40). Seeded from today's client
  settings (`brand_name_terms` in `data/clients/<client>.json`): Fender = Fender, Squier; Ledlenser =
  Ledlenser, LED Lenser. Names match after lowercasing and folding punctuation and spaces, so
  "Led-Lenser" matches. Fender's wider portfolio (Jackson, EVH, Gretsch) is not seeded: whether those
  count as Fender wins is a staff decision.
- `public.ai_answer_reading_outcomes(client_key, from, to)`: each reading in the window with its
  `outcome`: `win` (the pick is in the brand family, so a Squier pick is a Fender win), `loss` (another
  brand), `no_clear_pick`, `not_an_answer` (error text or empty), or null (failed, or a client with no
  brand family stored), plus `counts_toward_wins` (the question type is one of the three counted types).
  Staff and the client's own members only; anon cannot run it.

Win figures (plan section 5, when the dashboard switches) read `outcome` from this function, never the
raw `recommended_brand`. Today's dashboard code reads the same brand words from
`activeClientSettings().brand_name_terms` (`lib/ai-search/brand-words.ts`); when figures switch, the
stored list becomes the source and the two should be kept equal until then.

## Expert check

Agreed by Brian Magazu and Brian Watson in #operations on 7 Dec 2026; sample limited to Unbranded
Discovery by decision 218. An expert does not review every unsure answer. Each Monday one check sheet
holds:

- **Could change a win:** every Unbranded Discovery reading still `unsure` after the escalation model
  where the client's win could change: the recommended brand, a brand the answer names (or one of its
  words), or the first model's brand is in the client's brand family (`command.client_brand_family`).
  Newest first, at most 30; the sheet says how many more wait. Unreviewed ones carry over to later weeks.
- **Random sample:** 30 Unbranded Discovery readings from the week, picked in a repeatable random order
  (seeded by the ISO week). Reused readings are left out (reviewing the original covers them).

Both caps were 20 until 9 Dec 2026, when Brian Magazu raised them to 30 (wrench v5; v3 with 20 is kept as
`docs/toolbelt-wrenches/a12_review_sheet.v3.js` for rollback).

Each answer shows in full with the reader's call, its rule, whether it counts as a win, the deciding
sentence (highlighted in the answer), and Right / Wrong / Unsure buttons with a note. "Copy my results"
gives a JSON block.

What a result does:

- **Right / Wrong** are stored in `command.ai_answer_reviews` and replace the reader's call for that answer
  (and readings reused from it) while its text is unchanged. `public.ai_answer_readings_reviewed` returns
  the readings with the expert's call applied (`pick_source` expert or reader; `reader_pick` and
  `reader_brand` keep the reader's). They are also added to `scripts/fixtures/a12-gold.json`, the
  expert-checked part of the regression set (call ids and calls only, no answer text, no notes).
- **Unsure** is stored with its note and changes nothing.
- Reader rules change only after Brian Magazu approves; the gold set is what a rules change is scored on.

Pieces: migration `20261207214400_ai_answer_reviews.sql` (table, `public.ai_answer_review_set`,
`public.ai_answer_reviews_import`, `public.ai_answer_readings_reviewed`; staff or backend only except the
last, which follows client membership); Toolbelt wrench `a12_review_sheet` (Fender workspace, 36e41b87,
source `docs/toolbelt-wrenches/a12_review_sheet.v1.js`); workflow `a12_weekly_check_sheet` (3926bb20,
Mondays 12:00 UTC, inputs `docs/toolbelt-wrenches/a12_review_sheet.inputs.json`); script
`scripts/a12-review-gold.mjs`.

Still to do when A-12 figures switch: `public.ai_answer_reading_outcomes` (win / loss, migration
20261207213858) reads `command.ai_answer_readings` directly, so it does not yet apply expert calls. It
should take `pick` and `recommended_brand` from the same review join as `public.ai_answer_readings_reviewed`
(latest right/wrong review for the call or the reading it was reused from, same `answer_hash`). That
changes an existing function, so Brian Watson applies it.

### Each Monday (Watson)

1. After 12:00 UTC, open Toolbelt, workflow `a12_weekly_check_sheet`, latest run, and copy `link` from the
   step output (or run the wrench `a12_review_sheet` by hand). The link works for 7 days.
2. Send Brian Magazu the link. If `flipOverflow` is above 0, say how many more wait.
3. When he pastes his block back, save it to a file, for example `~/Downloads/a12-check-2026-W50.json`.
4. In the repo: `node scripts/a12-review-gold.mjs ~/Downloads/a12-check-2026-W50.json --write`. It checks
   the block, adds the gold entries and prints one SQL line.
5. Run that SQL line on production (Toolbelt `execute_sql`, Fender workspace). It saves the reviews or
   lists every problem and saves nothing. Pasting the same block twice saves it once.
6. Commit `scripts/fixtures/a12-gold.json` in a small PR.
7. If Brian marked reader calls wrong in a pattern, write it up as a proposed rules change for him to
   approve; do not change the reader rules without his approval.
