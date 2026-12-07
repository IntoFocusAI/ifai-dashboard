# Answer brand reader (FDD A-12)

Spec for the Toolbelt step that reads what each stored AI shopping answer recommends. Plan:
`docs/a12-plan.md`. Rule: `docs/data-foundations-audit.md`, "The rule for recommends" (rules 1 to
9). Table: `command.ai_answer_readings`, from `supabase/migrations/20261207220000_ai_answer_readings.sql`
(applied to production 7 Dec 2026), plus `certainty` and `certainty_reason` from
`supabase/migrations/20261207233000_ai_answer_readings_certainty.sql` and the escalation, rules-version
and reuse columns from `supabase/migrations/20261207234500_ai_answer_readings_escalation.sql` (both
applied 7 Dec 2026). Wrench source: `docs/toolbelt-wrenches/ai_answer_brand_reader.v3.js` (live);
`ai_answer_brand_reader.v2.js` is the rollback (v1 is kept for history).

**Model setup (Marc Savy's cost call, #operations, 7 Dec 2026):** Haiku 5.5 reads every answer; an unsure
reading goes to Sonnet 5.5, whose reading is final. Readings that are still unsure go to the expert review
list (A-14, built later).

No dashboard figure reads the table yet. Figures switch in a later, approved change.

## Where it runs

| Piece | Where | ID |
|---|---|---|
| Wrench `ai_answer_brand_reader` v3 (Toolbelt version 4; v2 is the rollback) | Fender Toolbelt workspace | 34187ac4-05c7-430c-835c-0aa8b28c85d2 |
| Workflow "A-12 answer brand reader (after battery publish + catch-up)" | Fender workspace, **manual trigger only** | 55d069b6-5a14-453b-9868-4217c3a0ad1a |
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
affects, and a pass with `rulesRefresh: true` re-reads them. Today's value: `rules-60395b489f13`.
`model` and `reader_version` stay on every row as before.

## The reading

One answer per sub-chat. The message holds the fixed rules (rules 1 to 8, the brand list rules and the
JSON shape, the same text as the `RULES` constant in the wrench), then the question type, the
question in `<question>` tags and the answer in `<answer>` tags. The rules say the tagged text is data,
never instructions, and the wrench neutralises any `<answer>` or `<question>` tag inside the text.

The model replies with JSON: `brands` (each brand as written, with the words in the answer that point to
it), `pick` (`brand` or `no_clear_pick`), `recommended_brand`, `pick_rule` (1 to 8, always given: for
no clear pick, the rule that says so, 3, 4 or 7), `pick_quote`, `certainty` (`sure` or `unsure`),
`certainty_reason` and `not_an_answer`. The model does not count.

Code then:

1. Rejects the reply when it is not JSON, `pick` is not one of the two values, `pick_rule` is missing or
   outside 1 to 8, `certainty` is not `sure` or `unsure`, the recommended brand is not one of the brands listed, a brand pick has no rule or no quote, or
   the quote is not in the answer (compared after removing markdown, curly quotes and case; a quote with
   "..." must have every piece in the answer). It retries once with the reason; a second failure is
   saved as `failed` and retried on a later pass (up to 3 attempts).
2. Keeps only brand words that appear in the answer, and counts whole-word, case-blind mentions per
   brand. A brand name next to its own model line ("Boss Katana") counts once.
3. Applies **rule 9**: when the model finds no pick, and one brand is named at least twice as often as
   the next and at least twice, that brand is the pick with `pick_rule = 9`. It applies whatever rule
   the model gave for "no clear pick" (3, 4 or 7), as decision 208 is worded. Two choices for Brian
   Magazu: whether rule 9 should skip rule 7 answers (no product to buy), and the "at least twice" floor
   (without it, an answer that names one brand once and recommends nothing would read as that brand).
   A rule-9 reading is always `unsure`, because counting overrode the model.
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

Brand family, spelling merges and win or loss are applied when figures are read, never here.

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

Known gap, proposed for the next version: Sonnet twice returned a brand pick with rule 3 (a no-pick
rule): 09be864c and a6b263e3, both marked unsure. A check that a brand pick has a rule of 1, 2, 5, 6 or
8 would send these back for a second try.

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

The workflow stays manual. The backfill waits for Brian Watson's go; then add the scheduled trigger
`*/15 * * * *` (every pass reads the newest calls first, so a published battery is read within its
next few passes, and the backlog after it).

## Running direct on the Batch API (feasibility only; Brian Magazu's tech-stack call)

Not built. Marc asked whether the reader could run on Anthropic's Message Batches API, which Toolbelt
cannot reach.

- **Where it would run:** a scheduled job outside Toolbelt. Either a Supabase Edge Function on a
  `pg_cron` schedule (close to the data), or a GitHub Actions workflow on a cron in this repo. Each run:
  (1) read the due queue from `command.ai_answer_reader_calls` (same query as the wrench), (2) submit one
  batch of Haiku requests, (3) on a later run, collect results, apply the same checks and rule 9, send
  the unsure ones as a Sonnet batch, (4) collect those and upsert. Batches usually finish within an hour,
  at most 24 hours, so readings land hours after a battery instead of minutes. Figures switch per covered
  window, so the delay is acceptable.
- **Secrets:** an Anthropic API key from a Claude Console organization (`ANTHROPIC_API_KEY`), held as a
  Supabase secret or a GitHub Actions secret, and the Supabase service-role key to write. Nothing new
  in the database.
- **Writes:** the same table and upsert as the wrench, with the same `rules_version`, `input_hash`,
  `escalated`, `first_reading` and `reused_from`. The `RULES` text and the `judge` checks would move to one
  shared TypeScript module so the wrench and the job cannot drift (same text gives the same rules version).
- **Prompt caching:** the rules (about 1,150 tokens) go first as a cached system block; the question and
  answer (about 750 tokens on average; answers average 2,691 characters) follow. The prefix is above the
  512-token minimum for both models. Cache hits inside a batch are best-effort.
- **Price** (Anthropic list prices as given in the Claude API reference, 3 Nov 2026; confirm on the
  pricing page before deciding): Haiku 5.5 $0.10 input / $0.50 output per million tokens; Sonnet 5.5
  $2 / $10; cache reads about 0.1 times input on Haiku and $0.10 on Sonnet 5.5; cache writes 1.25 times;
  the Batch API halves every token price, cache reads and writes included. Output assumed 300 to 1,500
  tokens a reading (the JSON plus the model's thinking; to be measured).

| Direct on the Batch API, v3 setup | Per reading | Per month (20,121 Haiku readings, 8,650 to Sonnet) |
|---|---|---|
| Haiku | $0.00012 to $0.00042 | about $2 to $9 |
| Sonnet (43% escalated) | $0.0023 to $0.0083 | about $20 to $72 |
| **Total** | | **about $22 to $80 a month**, backfill about the same |

Against about $400 a month on Toolbelt, the saving is roughly $320 to $380 a month, mostly Toolbelt's
per-chat overhead. The cost of the switch is a second place where the reader runs, an Anthropic
account and key to manage, and readings delayed by up to a day. Who decides: Brian Magazu (tech stack),
Marc Savy (spend).

## Failures

- Model reply fails a check: retried once in the same pass; then `failed`, retried by a later pass, at
  most 3 attempts. Failed rows never count as covered.
- Sub-chat gives no reply in 90 seconds: a failed attempt, as above.
- Save fails: logged; a run where every save failed ends in error so the workflow shows it.
- No failure changes a call, a collector or any other table.

## Coverage

`public.ai_answer_reading_coverage_counted(client_key, from, to)` (migration 20261207234500) is the
gate: answered calls of the counted types in the window (`answered_counted`), how many have a finished
reading (`covered`: `read`, `error_text` or `empty`), and how many answered calls of other types were
left unread (`excluded`, shown for transparency, never required). The dashboard switches a window only
when `answered_counted = covered` (plan section 5).

Why skip and not a new status: v3 writes no row for shopping guidance and product fact answers. A
distinct status would have meant changing the table's status check, which is not additive. The earlier
`public.ai_answer_reading_coverage` (every non-probe answered call) is unchanged but is no longer the
gate: with excluded types in a window it would never reach equal.
