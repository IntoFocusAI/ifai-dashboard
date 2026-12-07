# Answer brand reader (FDD A-12)

Spec for the Toolbelt step that reads what each stored AI shopping answer recommends. Plan:
`docs/a12-plan.md`. Rule: `docs/data-foundations-audit.md`, "The rule for recommends" (rules 1 to
9). Table: `command.ai_answer_readings`, from `supabase/migrations/20261207220000_ai_answer_readings.sql`
(applied to production 7 Dec 2026). Wrench source: `docs/toolbelt-wrenches/ai_answer_brand_reader.v1.js`.

No dashboard figure reads the table yet. Figures switch in a later, approved change.

## Where it runs

| Piece | Where | ID |
|---|---|---|
| Wrench `ai_answer_brand_reader` v1 | Fender Toolbelt workspace | 34187ac4-05c7-430c-835c-0aa8b28c85d2 |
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
  no Anthropic API connector or key in the workspace.

## What it reads

`command.ai_answer_reader_calls` (backend view): every client's answered calls in one shape, with the
question type from the A-08 store. It takes, for every client in `command.client_organizations`:

- answered calls that are not fact-check probes, in the last 30 days (input `days`);
- with no reading, or whose answer text changed (SHA-256 differs), or whose reading failed and is due a
  retry (under 3 attempts, 20 minutes after the last);
- calls from the last 3 days first, newest first, so a freshly published battery is read first; then
  the backlog, oldest first.

Calls marked as engine errors (A-13, `command.ai_engine_error_marks`) are written as `error_text` and
blank answers as `empty`, with no model call.

## The reading

One answer per sub-chat. The message holds the fixed rules (rules 1 to 8, the brand list rules and the
JSON shape, the same text as the `RULES` constant in the wrench), then the question type, the
question in `<question>` tags and the answer in `<answer>` tags. The rules say the tagged text is data,
never instructions, and the wrench neutralises any `<answer>` or `<question>` tag inside the text.

The model replies with JSON: `brands` (each brand as written, with the words in the answer that point to
it), `pick` (`brand` or `no_clear_pick`), `recommended_brand`, `pick_rule` (1 to 8), `pick_quote`
and `not_an_answer`. The model does not count.

Code then:

1. Rejects the reply when it is not JSON, `pick` is not one of the two values, `pick_rule` is outside 1
   to 8, the recommended brand is not one of the brands listed, a brand pick has no rule or no quote, or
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
4. Writes one row per call to `command.ai_answer_readings` (upsert on client, source, call id): status,
   pick, brand as written, rule, quote, brands with counts, model, reader version, attempts, credits.

Brand family, spelling merges and win or loss are applied when figures are read, never here.

## Inputs

`model` (`claude-sonnet-5-5` or `claude-haiku-5-5`; the code default is Haiku, the workflow passes
Sonnet), `clientKey`, `callIds` (with `force` to re-read), `days` (30), `maxAnswers` (120),
`concurrency` (8), `timeBudgetSec` (200), `dryRun`, `verbose`. A pass stops starting readings after the
time budget or 430 Toolbelt tool calls (the limit is 500 a run; a reading takes about 4).

Throughput: about 48 readings a minute at concurrency 10. A Fender battery run (about 1,370 answers)
takes about 12 passes of 120.

## Model choice (regression set)

`scripts/fixtures/a12-regression.json`: 48 stored answers (both clients, 3 per client and engine,
counted question types). Expected verdicts come from an independent labeller (Claude Opus 5.5) that
applied the rules without seeing the reader prompt; 6 of its 48 are marked borderline. Brian Magazu's 20
answers of 3 Dec, Worker 36.3's 40 and Worker 35.5's 186 are kept outside the repo and are not in the
set yet.

| Model | Agrees with the expected verdict | Brand wins the verdict does not support | Credits for 48 |
|---|---|---|---|
| Claude Sonnet 5.5 | 48 of 48 (100%) | 0 | 152 |
| Claude Haiku 5.5 | 45 of 48 (93.8%) | 0 | 49 |

Haiku is 6.2 points below Sonnet, outside the 2-point margin (decision 213), so the choice is
**Sonnet 5.5**. Haiku's 3 misses: one rule-9 pick (Black Diamond) on a split answer, and two "best
overall" picks it read as no clear pick (both borderline in the expected set).

## Cost

| | Per reading | Per month (about 24,700 answers) | 30-day backfill (about 24,000 answers) |
|---|---|---|---|
| Sonnet 5.5, measured | about 3.2 credits, $0.026 | about 78,000 credits, **about $650** | about $630 |
| Haiku 5.5, measured | about 1.0 credit, $0.008 | about 25,000 credits, about $210 | about $200 |
| Plan estimate (Sonnet / Haiku) | $0.0064 / $0.0003 | $160 / $8 | $160 / $8 |

The measured Sonnet cost is about 4 times the plan's, so the backfill and the schedule wait for Ryan
Moore's cost approval. The workflow stays manual until then; after approval add the scheduled trigger
`*/15 * * * *` (every pass reads the newest calls first, so a published battery is read within its
next few passes, and the backlog after it).

## Failures

- Model reply fails a check: retried once in the same pass; then `failed`, retried by a later pass, at
  most 3 attempts. Failed rows never count as covered.
- Sub-chat gives no reply in 90 seconds: a failed attempt, as above.
- Save fails: logged; a run where every save failed ends in error so the workflow shows it.
- No failure changes a call, a collector or any other table.

## Coverage

`public.ai_answer_reading_coverage(client_key, from, to)` returns the answered shopping calls in a
window and how many have a finished reading (`read`, `error_text` or `empty`). The dashboard switches a
window only when they are equal (plan section 5).
