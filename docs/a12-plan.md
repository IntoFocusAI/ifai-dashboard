# A-12 build plan: rivals and wins from what answers say (Worker 36.5, 7 Dec 2026)

Plan only. No code, database or Toolbelt change is made by this document. Sources: FDD A-12, A-13 and
A-08 (`docs/fdd/ai-search.md`), X-35 and X-40 (`docs/fdd/cross-dashboard.md`), decisions 203 to 210
(`docs/pm23-decisions.md`), and the approved rule in `docs/data-foundations-audit.md`, section
"The rule for "recommends"" (rules 1 to 9). The plain-language scoring rules for clients are in
`docs/how-we-score-ai-answers.md`.

## 1. In one paragraph

A new Toolbelt step reads the text of every stored shopping answer, for every client, and writes two
things per answer: every brand the answer names, with how often, and the brand the answer recommends
(or "no clear pick") under the 9-point rule. It runs after each battery run and once over the last
30 days. The dashboard then counts a win only when the recommended brand is in the client's brand
family, and only for the question types that count. "Named most" stays, labelled as a mention
figure. No hand-typed rival list decides anything.

## 2. What runs

**Input per answer:** the question wording, the question type (from the A-08 question store), the
answer text, and the client's brand family (staff-entered, X-40). Probe (fact-check) calls are not
read. Rows whose text is an engine error are marked, not read (see A-13 below).

**Output per answer (JSON only, validated):**

| Field | Meaning |
|---|---|
| `brands` | Every brand the answer names, as the answer writes it, with the words that point to it (for example a model line such as "Stratocaster" points to its maker). |
| `pick` | `brand` or `no_clear_pick`. |
| `recommended_brand` | The brand of the one product or brand the answer tells this shopper to buy; empty for no clear pick. |
| `pick_rule` | Which rule decided (1 to 8), or none. |
| `pick_quote` | The sentence that decides, up to 200 characters, so a person can check it. |

**Split of work between model and code:**

- The model applies rules 1 to 8 and names the brands and their model lines. It does not count.
- Code counts whole-word mentions of each brand's words in the answer (the counts are stored).
- Code applies rule 9: when the model finds no pick under rules 1 to 8 and one brand is named at
  least twice as often as the next, that brand is the pick, with `pick_rule = 9`. A count rule is
  deterministic, so it does not belong to the model.
- Code rejects a reply that is not valid JSON, names a recommended brand that is not in `brands`, or
  quotes text not found in the answer. Retry once, then record a failure and try again next pass.
- The answer text is untrusted: the system prompt says it is data to classify, never instructions.

**Where it runs:** a Toolbelt wrench, built like the site-type classifier
(`site_type_classifier_21a`, spec `docs/site-types-classifier.md`; its table and view are in
`supabase/migrations/20261111150000_site_types.sql`). Working name `ai_answer_brand_reader`, with a
spec at `docs/answer-brand-reader.md` and the wrench source in `docs/toolbelt-wrenches/`.

- **Trigger:** after each battery run publishes (API lanes and app lanes, both clients), plus a
  catch-up task every 30 minutes that picks up any answered call with no reading, oldest first.
- **Batching:** one answer per model request (accuracy over packing several answers into one prompt).
  The rule text is a fixed system prompt so it can be cached. Run 8 requests at a time, up to about
  150 answers or 200 seconds a pass (the classifier's time budget), with a cursor so the next pass
  continues. A Fender battery run (about 1,370 answers) clears in roughly 10 passes. If Toolbelt can
  reach a batch endpoint, the backfill goes as one batch at half price.
- **Backfill:** the last 30 days for both clients (about 24,700 answers, section 6), then the step
  keeps up per run. A re-run of the backfill only reads answers whose text hash changed.
- **Same for every client (X-35):** the wrench loops over the clients in the client list and reads
  each client's calls through the same columns. No client name appears in its code or prompt.

**Model:** decided by the regression set (section 7). Run both candidates on it:

- Claude Sonnet 5.5 (`claude-sonnet-5-5`): the default pick. The rules turn on wording ("best overall"
  versus "best for", a default with an exception, "neither is better") where a stronger model
  makes fewer wrong picks, and the error in today's figures runs one way (towards the brand).
- Claude Haiku 5.5 (`claude-haiku-5-5`): about one twentieth of the cost. Use it if it matches
  Sonnet on the regression set within 2 points of agreement.

Which models the Toolbelt step can call, and at what price, needs confirming (the site-type wrench
records only `toolbelt-classifier`). Open question for Brian Magazu and Ryan Moore.

## 3. Storage: one additive table

Following "Database changes" in `AGENTS.md`: a migration file in `supabase/migrations`, committed
with the pull request, saying what it changes and how to undo it. It only adds objects, so an agent
or person with owner access may apply it without approval; the pull request records when and by
whom.

**Table `command.ai_answer_readings`**, one row per client and stored answer:

| Column | Type | Notes |
|---|---|---|
| `client_key` | text, FK `command.client_organizations` | The same key as the A-08 question store. |
| `call_source` | text | `api_run` or `history_run` (the `source_table` the call views already return). |
| `call_id` | text | The call's id in that source. |
| `audit_run_id` | uuid | For per-run coverage checks. |
| `prompt_key` | text | Joins to the question store for the type. |
| `answer_hash` | text | SHA-256 of the answer text read; a changed answer is read again. |
| `status` | text | `read`, `error_text`, `empty`, `failed`. |
| `pick` | text | `brand` or `no_clear_pick`; null unless `status = read`. |
| `recommended_brand` | text | Raw brand name as the answer writes it. |
| `pick_rule` | smallint | 1 to 9. |
| `pick_quote` | text | Up to 200 characters. |
| `brands_named` | jsonb | `[{ "brand": "...", "mentions": 3, "words": ["..."] }]`. |
| `model`, `reader_version`, `read_at` | text, text, timestamptz | Provenance. |

Primary key `(client_key, call_source, call_id)`. Index on `(client_key, audit_run_id)`. RLS on with
no policies; only the wrench writes, with the service role. The dashboard reads through new per-client
views that join call, reading and question type, following the access pattern of
`supabase/migrations/20261123130100_client_data_lockdown.sql` (a client's members read only their
own rows). A new view replaces nothing; the old `canvas_competitor_sov` view stays until the read
switch is done, then is retired in a separate, approved change.

**Undo:** `drop view` for each new view, then `drop table command.ai_answer_readings`, then
`notify pgrst, 'reload schema'`. The dashboard falls back to the stored outcome while the table is
absent or a window is not covered.

**Tests:** `supabase/tests/ai_answer_readings.test.sql`: a client member reads only its own rows; an
anonymous caller reads nothing; a made-up third client works with no code change.

## 4. Brand names

- The step stores brand names as the answers write them. Rivals come only from those names (X-40,
  decision 210); no list decides which brands can be recorded.
- Staff may only (a) merge spellings and aliases of one brand ("PRS" and "Paul Reed Smith") and (b)
  set the client's brand family (the client's own brands, for example a maker and its budget line).
  Both live in the X-40 admin screen when it exists; until then in the client settings file, the
  only staff-entered source today. Merges apply when figures are read, so a merge never rewrites
  stored readings.
- The hand-typed competitor list stays only as a fallback for windows the step does not cover yet,
  then is retired (A-12 Desired).

## 5. Which figures switch, and how

**The rule on screen:** a shopping answer is a win when `recommended_brand` (after spelling merges)
is in the client's brand family; a loss when it is any other brand; neither when there is no clear
pick, an error, or an empty answer. Only the stored question type decides which rate an answer
counts in. Shopping-guidance and product-fact questions never count as wins or losses anywhere.

| Figure | Today | After A-12 |
|---|---|---|
| Unbranded Discovery rate (headline) | Stored outcome (named most, from a hand-typed list); type from a guitar-word regex or a settings mirror | Recommended brand; stored type `unbranded_discovery` |
| Branded Consideration rate (headline) | Same | Recommended brand; stored type `branded_consideration` |
| Brand-associated discovery | Same | Recommended brand; its own line |
| Competitor Wins, competitor share, Competitive Radar battlecards | `primary_brand` and `canvas_competitor_sov` (counts product-fact rows too) | Recommended rival brand, every brand the data holds |
| Map bubbles, hub cards, Summary, Action Items focus | Read the same tallies | Follow automatically once the tallies switch |
| Dollar estimates fed by win gaps (`lib/estimates/ai-*`) | Same tallies | Same formula, new input; Brian sees the new figures before release |
| Mention figure | "Fender lead" (named most) | Kept as its own labelled figure: answers that name the brand, and answers where it is named most, N of M. Never called a win. |

**Coverage gate:** a view switches for a window only when every answered shopping call in it has a
reading (status `read`, `error_text` or `empty`). Until then it keeps today's figure. A small helper
returns covered and total for the window; the switch is per window, not per view, so all views move
together.

**Superseded 9 Dec 2026 (Brian Magazu, recorded by PM38; Worker 38.5):** there is no coverage gate
and no named-most fallback for unread answers. Every figure counts read answers only, in every run;
an unread counted answer is left out, and the figure carries the asterisk with "N of M answers read"
in its tooltip, as Head to head does. When the reader fills a missing reading, the figure fills in.

**Files a build would touch** (current read paths):

- Types and reads: `lib/ai-search/types.ts`, `queries.ts`, `history-queries.ts`, `api-runs.ts`,
  `window-read.ts`, `lib/canvasData.ts`, `lib/fender-canvas/canvas-reads.ts`.
- Outcome and type: `lib/ai-search/run-metrics.ts` (`callOutcome`, `tallyCommercial`, labels),
  `question-role.ts` and `stored-question-roles.ts` (stored type replaces the regex and the settings
  mirror), `definitions.ts` (new wording for win, loss, no clear pick, mention figure).
- Rivals and radar: `competitors.ts`, `competitor-wins-lead.ts`, `radar-bubble.ts`, `radar-tables.ts`,
  `category-standing.ts`, `category-on-track.ts`, `citation-lead.ts`, `why-not-brand.ts`,
  `summary.ts`, `canvas-surfaces.ts`, `history-trends.ts`, `tables.ts`, `explorer-filter.ts`.
- Hub and other views: `lib/fender-canvas/minimal-metrics-ai.ts`, `minimal-metrics-other.ts`,
  `roadmap-focus.ts`, `roadmap-plan-read.ts`, `components/v3/fender-metrics.ts`.
- Estimates: `lib/estimates/ai-gap.ts`, `ai-gap-read.ts`, `ai-slices.ts`.
- Components: `components/v3/live/ai-search/CompetitorWinsPanel.tsx`, `SimulationEvidenceDrawer.tsx`
  (shows the pick, its rule and quote as the evidence trail), `SimulationsExplorer.tsx`,
  `SimulationFilters.tsx`, `WhyNotFender.tsx`.
- Tests: new `scripts/answer-readings.test.ts` (rule-to-outcome mapping, coverage gate, a third
  client), updates to tests that pin today's outcome counts.

## 6. Cost per run (for Ryan Moore)

**Volume** (production, SELECT only, 7 Dec 2026, last 30 days, shopping calls; probes excluded):

| Client and lane | Runs in 30 days | Answers per run | Answers in 30 days | Average answer length |
|---|---|---|---|---|
| Fender, API lanes | 13 | 885 (435 on 2 shorter runs) | 10,605 | about 2,540 characters |
| Fender, app lanes | 12 | about 486 | 5,832 | about 2,670 characters |
| Ledlenser, API lanes | 13 | 435 | 5,655 | about 2,360 characters |
| Ledlenser, app lanes | 10 | about 261 | 2,610 | about 3,450 characters |
| **Total** | | | **24,702** | |

**Tokens per answer (estimate):** rules and instructions about 900, question and brand family about
100, answer about 650 to 860 (4 characters a token): about 1,700 input tokens. Output with brief
reasoning and the JSON: about 300 tokens.

**Prices (Anthropic list prices per million tokens, approximate, as of Nov 2026; Toolbelt may add a
markup):** Claude Sonnet 5.5 $2 input, $10 output. Claude Haiku 5.5 $0.10 input, $0.50 output.
Batch processing halves both; caching the fixed rule text cuts its input cost further.

| | Per answer | Fender API run | Fender app run | Ledlenser API run | Ledlenser app run | Per month (both clients) | 30-day backfill (once) |
|---|---|---|---|---|---|---|---|
| Claude Sonnet 5.5 | about $0.0064 | about $5.70 | about $3.10 | about $2.80 | about $1.80 | about $160 (about $80 batched) | about $160 |
| Claude Haiku 5.5 | about $0.0003 | about $0.28 | about $0.16 | about $0.14 | about $0.09 | about $8 | about $8 |

Plus the regression runs: under $5 for both models together.

## 7. Validation

- **Brian Magazu's 20-answer check (3 Dec, decision 208):** 16 agree, 1 disagree, 3 spec questions he
  would exclude. Rule 9 came from it. Expected readings: the 16 as agreed, the disagreement as Brian
  ruled, the 3 spec questions as no clear pick (they are product-fact questions, so they never count).
- **Worker 36.3's 23 of 40:** reported to PM36; its sheet is not in the repo. Add its 40 answers and
  verdicts to the set once the sheet is shared (open question). Note the audit's own table also has a
  "23 of 40" (no-brand-named questions where the stored brand win is not what the answer recommends);
  confirm which is meant.
- **Worker 35.5's audit (PR 348):** 186 answers judged by hand under the same rule, with the 14 error
  rows. Use these too.
- **Regression set:** call ids plus expected pick and brand, in `scripts/fixtures/a12-regression.json`
  (ids and verdicts only, no answer text). A script runs the reader on it and reports agreement by
  question type and engine. Bar to ship: every one of Brian's 16 agreed answers and his ruled
  disagreement match; 90% or more agreement on the rest; no answer read as a brand win that the
  hand verdict calls a loss or no clear pick in more than 3% of cases (today's error runs towards
  the brand). Re-run on every prompt or model change.
- **After backfill:** Brian spot-checks 20 new answers from the live table (A-12 acceptance), chosen
  at random across engines, with the pick quote beside each.

## 8. Build split

| Order | Worker | Model | Owns | Delivers |
|---|---|---|---|---|
| 1 | W1 database | Sonnet | `supabase/migrations/*_ai_answer_readings.sql`, `supabase/tests/ai_answer_readings.test.sql` | Table, per-client read views, coverage function; applied by an owner-access agent (additive). |
| 2 | W2 reader | Opus | `docs/answer-brand-reader.md`, `docs/toolbelt-wrenches/ai_answer_brand_reader.v1.js`, `scripts/fixtures/a12-regression.json`, regression script | Prompt, JSON checks, rule 9 in code, batching and cursor, trigger and catch-up task, regression report for both models. |
| 3 | Brian | | | Approves the reader prompt, model and the regression result; Ryan approves the cost. |
| 4 | W2 | | | Backfill 30 days; Brian's 20-answer live spot check. |
| 5a | W3 dashboard core | Opus | `lib/ai-search/*` outcome, type, reads, definitions; `components/v3/live/ai-search/*` | Coverage gate, stored type, recommended-brand outcome, evidence trail in the drawer. |
| 5b | W4 radar, hub, estimates | Sonnet | `lib/fender-canvas/*`, `lib/canvasData.ts`, `lib/estimates/ai-*`, `components/v3/fender-metrics.ts` | Competitor share and radar from the new views; hub and estimate inputs; before and after figures for Brian. |
| 6 | PM | | `docs/fdd/*`, changelog | FDD evidence; proposes A-12 status change for Brian. |

5a and 5b run in parallel on separate files; 5b starts from 5a's outcome helper, so 5a lands its
helper first.

**Blocked on:**

- **Brian Watson (A-08):** the call views must carry each call's question type (or the prompt key and
  version to join the question store). Fender's types are in the store since 7 Dec; Ledlenser's first
  battery from the store waits on the Toolbelt save of the A-08 collector edits.
- **Brian Watson (A-13):** error rows. Not a hard block: the reader marks error text and empty
  answers itself and they never count. When A-13's flag lands, figures use it and the two must agree.
- **Whoever saves Toolbelt wrenches and tasks:** W2's wrench and the two tasks.
- **Ryan Moore:** the cost line above. **Brian Magazu:** model, prompt, regression result, the open
  questions below, and new definition wording.

## 9. Risks

- **Figures fall sharply.** In the audit sample, Fender was stored as leader in 51 of 74 answers but
  recommended in 19 of 74. Brian should see before and after figures for both clients before the
  switch, including dollar estimates that use win gaps.
- **Misreads.** Mitigated by the regression set, the stored pick quote, and the live spot check.
- **Brand spelling splits** (one maker under two names) understate a rival until staff merge them.
  Show unmerged near-duplicates on the staff screen. Since 8 Dec 2026 spellings of one name ("Boss" and
  "BOSS", "Mesa/Boogie" and "Mesa Boogie") fold automatically, when figures are counted and when the batch
  reader saves (`lib/ai-search/brand-fold.ts`); aliases ("PRS" and "Paul Reed Smith") still wait for staff.
- **Rule 9 depends on counting.** Product-line words must map to the right maker; the reader lists
  them, code counts them.
- **Coverage gaps** if the wrench fails: the window keeps today's figure, which differs. The daily
  alert should cover a run with no readings after 6 hours.
- **"No clear pick" becomes large** (the audit found 64 answers stored with a leader that have no
  clear pick). How it shows is an open question.
- **Untrusted answer text** could carry instructions; the prompt treats it as data and code checks
  every reply.
- **Toolbelt model and price** unknown until confirmed.

## 10. Decided by Brian Magazu, 7 Dec 2026 (decision 213)

1. Win rate = wins over all answered shopping answers of the counted types ("recommended in N of M"). "No clear pick" stays in the denominator and is also shown on its own line.
2. Mention figure = "named in N of M answers". "Named most" is used only as rule 9's tiebreak, not shown as its own figure.
3. Model: run Sonnet 5.5 and Haiku 5.5 on the regression set; use Haiku if it is within 2 points of Sonnet, else Sonnet. The result and the choice go in A-12's Evidence before the switch.
4. 23 of 40: Worker 36.3's fresh reading of 40 answers on 3 Dec (kept outside the repo), not the audit's row of the same size.
5. Watson saves the step and its tasks in Toolbelt and confirms which models Toolbelt can call (asked in Slack, 7 Dec).
