# 9. AI Search Visibility requirements

**A-01 CURRENT** · Launch

**Status source:** Explicit

- **Current:** Partial-run disclosure exists.
- **Desired:** Keep disclosure for internal/pilot; client-visible failed/empty runs move to A-09.
- **User value:** Partial is not mistaken for complete.
- **Acceptance:** Partial state labeled when shown.
- **Evidence:** Verified Oct 20/21 run still partial.
- **Open decision:** None.

**A-09 CURRENT** · Launch

**Status source:** Meeting / ADD-16

- **Current:** An engine that failed every call is left out of the win rate, the bar, and the result tile. The provider-error count stays. There is no IntoFocus alert.
- **Desired:** An engine that failed every call is not a client result. The provider-error count may stay. There is no IntoFocus alert.
- **User value:** Clients never see a broken engine as a score.
- **Acceptance:** No client tile for an all-error engine run.
- **Evidence:** Approved by Brian Magazu on 29 Oct 2026. Pull request 79, commit 021ba89. Published on main at 60afa6f.
- **Open decision:** None.

**A-02 CURRENT** · Launch

**Status source:** Explicit meeting

- **Current:** Collector v15 (3 Nov 2026): 3 repeats per question per engine on ChatGPT, Gemini, and Perplexity, which was 306 calls per run with fixed fact checks and 549 with the catalog rotation. Wave 2 (p38 to p67, applied 11 Nov 2026, pull request 155) makes 64 active prompts, 61 of them fixed: 819 calls per run with the catalog rotation from the 12 Nov 2026 run. The API job asks the same 61 fixed questions (915 calls at 3 repeats on 5 engines). Perplexity requests go one question at a time to stop its timeouts. ChatGPT model is still blank and reads "Not available*". Brian Watson's API job (openai_api, gemini_api, claude_api, grok_api, crescent_api) is published beside the search engines with an All · Without API · API only switch, All by default, on every AI Search tab. Ledlenser's API runs have the same views in its schema and the switch works for every client (pull request 184, migration 20261111222737, 11 Nov 2026). The map's AI Search figures are the published run plus its matching API run. An API run counts when it finished completed or partial, asked the battery's fixed questions, and has answers; only repeats 1 to 3 count. Rotating fact checks stay battery-only. Perplexity has been effectively down since about 8 AM ET on 3 Nov 2026.
- **Desired:** TARGET run volume: 3 calls per question per engine = 306 calls/run on current questions, ChatGPT, Gemini, Perplexity, one language. Record ChatGPT model. Add engines only with a cap: the question set times 3 repeats. Default month only after trustworthy recurring runs. Run Details compares like with like. Brian Magazu set 3 repeats on 3 Nov 2026. Results from Brian Watson’s API job (ChatGPT API, Gemini API, Claude API, Grok API, Crescent) are to be published beside the search engines, all shown by default with an All, Without API, and API only switch.
- **User value:** Consensus is stable enough to sell.
- **Acceptance:** Published runs meet volume or are marked Partial (below target); a missing model always reads “Not available*”.
- **Evidence:** Applied on production on 3 Nov 2026 (22:13 UTC) after run 8d6746f6 published; logged in pull request 115. Runs before it made 2,040 calls (20 repeats). Worker 21.8: pull request 129 (main 4fdcf7e) and pull request 134 (main 875cfd7), approved by Brian Magazu on 4 Nov 2026. The views come from migration 20261104160000, applied on production at 21:30 UTC on 4 Nov 2026 by the FenderTest agent after Brian's approval. The catalog rotation was switched on at 13:27 UTC on 4 Nov 2026 (log: pull request 126). 30 Nov 2026, Brian Magazu: a missing model reads "Not available*" (decision of 16 Nov 2026, PR 195, main 9f13a05), and runs below target are marked Partial; the Acceptance is reworded to match and A-02 is CURRENT. PR 305 (Worker 33.5, "not recorded") was closed unmerged. Worker 33.5's signed-in check of 30 Nov 2026 on both clients: the ChatGPT model is blank on every run, and every published run short of its expected calls carries a Partial tag (run state partial). A-02 is released from Brian's held list.
- **Open decision:** None.

**A-03 CURRENT** · Launch

**Status source:** Explicit meeting

- **Current:** Tab title is Run Details. The old simulations slug opens it. An empty model cell reads “Not available*”. Non-fact-check rows show “n/a” in the Fact check column, and Checked rows begin with the date rather than the word “checked”. The AI summary tab stays Run Summary.
- **Desired:** Rename Simulations → Run Details. Keep model column; show “Not available*” when absent. Use “n/a” when a Run Details row was not a fact check. Keep the main AI summary tab named Run Summary.
- **User value:** Operators know they are reading run evidence.
- **Acceptance:** No client-visible Simulations tab title.
- **Evidence:** Run Details and the simulations alias were desktop-verified 21 Oct 2026, commit 1fdbfc0 (PR 43). The Fact check and Checked cell cleanup was desktop-verified 22 Oct 2026 on commits 031d89c and 10ede0c (PR 44): shopping rows and their drawer show “n/a”; fact-check rows keep their actual result; timestamps have no “checked” prefix; sorting and row opening still work. “not recorded” is unit-tested; these passes did not open a live row whose stored model was blank. Model-column hover remains A-07 and was not decided. Run Summary was not renamed to Summary, so it does not collide with the hub.
- **Open decision:** None.

**A-04 CURRENT** · Launch

**Status source:** Explicit

- **Current:** Citation tables dense; raw/canonical inline.
- **Desired:** More table space; the canonical address sits in the cited link's tooltip (decision 175).
- **User value:** Evidence is readable.
- **Acceptance:** Primary columns fit without horizontal noise.
- **Evidence:** Verified Oct 20. Worker 34.2, PR 322 (main dd5f274), merged 1 Dec 2026: the inline grey "Canonical:" line is gone; the canonical URL shows in the link's custom tooltip on hover and keyboard focus when it differs from the cited URL (88% of Fender and 86% of Ledlenser rows in the first 1,525 loaded).
- **Open decision:** None.

**A-05 CURRENT** · Launch

**Status source:** Explicit meeting (was DECISION)

- **Current:** Product Fact Checks leads with one row: the catalog products checked figure, Accuracy beside it, then the question, its sentence, and the contradictions badge. There is no lower box (decision 42). How the products were chosen sits in a tooltip. Every non-fact-check question reads n/a. Fact checks count by catalog product once the collector’s rotation fills the probe columns; until then the counts are unchanged. On 3 Nov 2026 the collector (v15) moved to 3 repeats and a rotation across 180 in-scope guitar and bass models, 90 per run, with anchors p17 and p33.
- **Desired:** Keep Product Fact Checks. Reject the handful method. Results need defensible catalog coverage or a stated representative sample. In Fact Check, show “n/a” when the question was not a fact check.
- **User value:** Consensus checks are credible.
- **Acceptance:** Method statement on screen; n/a for non-fact-check rows.
- **Evidence:** Approved by Brian Magazu on 3 Nov 2026. Worker 20.4, pull request 106, main fff5dd2. Worker 24.4, pull request 151 (main f1df1f5), merged 10 Nov 2026: every engine choice keeps the rotating catalog fact checks its engines asked, Product Fact Checks leads with N of M catalog products checked, and tooltips name the engines covered. Worker 24.8, pull request 158 (main 77e4c7e), merged 10 Nov 2026: the one-row lead (PM24-3, decision 42).
- **Open decision:** None. Decided by Brian Magazu on 9 Nov 2026: every engine choice, All included, counts the rotating catalog questions and leads with N of M catalog products checked. Only ChatGPT, Gemini, and Perplexity ask the rotating questions; the tooltip says which engines a figure covers.

**A-06 CURRENT** · Launch

**Status source:** Explicit

- **Current:** AI Search Citations shows the share of cited links to brand-owned sites, answers that cited a brand-owned page, and cited links ranked by type of site, all from the published run.
- **Desired:** Owned vs earned visuals. Ranked share bars replace the citation pies. The IntoFocus-only checkboxes are dropped (decision 176).
- **User value:** Citation quality is obvious.
- **Acceptance:** Visuals use the published run only.
- **Evidence:** Live on main (CitationExecutiveGrid: owned share bars and the source-mix ranked bars). Brian Magazu closed it on 1 Dec 2026 with no build (decision 176). Which sites count as owned comes from each client's settings (PR 311).
- **Open decision:** None.

**A-10 CURRENT** · Launch

**Status source:** Meeting / ADD-18

- **Current:** Citation Ecosystem opens on a chain: shopping answers, answers that showed sources (with the no-sources remainder), links, and links to Fender-owned sites, each a share of the step before. A top cited sites chart ranks sites by answers citing them, with a toggle to cited links, and each row opens that site’s links. A category filter narrows the chain, the chart, and the tables, and filtered figures carry an asterisk.
- **Desired:** Lead with the few sources that matter most; filter by category.
- **User value:** Effort goes where it pays.
- **Acceptance:** Top sources first; category filter works.
- **Evidence:** Approved by Brian Magazu on 3 Nov 2026. Worker 20.6, pull request 107, main a1080b4. Workers 26.15, 27.4, 27.7 and 27.9, PR 195 (main 9f13a05), approved 16 Nov 2026: Citation Ecosystem engine chips with presets and Custom, (search)/(API) labels, one question control (decision 86); Ledlenser API engines counted (decision 89); shopping-only asterisk and trend breaks (decision 90); Battlecards drop categories with no unbranded discovery questions (decision 93); tables fit at 1264 px with scrollbars.
- **Open decision:** None.

**A-07 CURRENT** · Launch

**Status source:** Inferred

- **Current:** Simulations title and model-column hover unsettled.
- **Desired:** Superseded in part by A-03 Run Details. Remaining: model-column hover copy.
- **User value:** Clarity in Run Details.
- **Acceptance:** Hover copy approved or omitted.
- **Evidence:** Omitted. Brian Magazu decided on 11 Nov 2026 to drop the model-column hover; the Run Details model column has none (checked 11 Nov 2026, PM26).
- **Open decision:** None. Decided by Brian Magazu on 11 Nov 2026: no hover text (decision 81).

**A-08 CURRENT** · Launch

**Status source:** Explicit

- **Current:** Staff add and edit every client's questions in the same Prompts editor and Battery Builder, from one versioned question store with no client-name code; clients see a view-only list with a Type column.
- **Desired:** Versioned client-editable prompt library (governed).
- **User value:** Questions stay controlled and current.
- **Acceptance:** Edits versioned; history compares like with like. In the Builder, staff set each question's type when they enter it (unbranded shopping, branded consideration, brand-associated, shopping guidance, product fact), for every client. The Prompts bubble shows each question's type; an IntoFocus admin can edit an existing question's wording and type there (decision 209).
- **Evidence:** Worker 24.4, pull request 151 (main f1df1f5): the Prompts screen shows each prompt's stored change history through the read-only function public.ai_prompt_edits_list (migration 20261109233000), applied to production on 10 Nov 2026 with Brian Magazu's approval and checked live that day. Decision 99 (16 Nov 2026): every client gets the same view-only Prompts list (search, N of M, CSV); edits and history are off the client screen; prompt building is staff-only. Workers 27.10 and 27.12, PR 206 (main c518c2f); view ledlenser.canvas_ai_prompts applied 16 Nov by PM27. A-08 build, 7 Dec 2026 (decisions 206 and 209), PR (watson/a08-question-store): one question store for every client, command.client_questions with a version row per change (migration 20261207160000, additive, applied to production 7 Dec by the A-08 worker for Watson). Fender's 68 questions (64 asked) and Ledlenser's 32 copied in with their types; each client's question-set hash equals its old one. Only IntoFocus staff can write (database functions check the staff flag); a client's own members read its list; a Fender-only user reads 0 Ledlenser rows. The Prompts bubble reads every client's list from the store and shows each question's type; staff get Edit (wording, type, category, stop or resume asking, change history). The Battery Builder works for every client from its own categories, with a type picked per question, typed questions, and a head-to-head that states the shopper's need. A changed wording starts a new version; AI Search history already keeps answers to different wordings apart. Tests: supabase/tests/client_questions.test.sql and scripts/question-store.test.ts (a made-up third client with no code change). Collector edits for the Fender and Ledlenser batteries and sub-chat collectors are in docs/toolbelt-wrenches/*.a08-edit.diff, not yet saved to Toolbelt; the first Ledlenser battery run from the store follows that save. 7 Dec 2026 (Brian Watson approved): the four AI collectors read questions from the shared store command.client_question_battery (PR 368), saved as Fender battery v22, Fender sub-chat v15, Ledlenser battery v6 and Ledlenser sub-chat v4; each battery run keeps the questions it asked and the store hash in its metadata. First Ledlenser battery from the store: run 5a60087a (7 Dec 17:38 UTC), metadata question_set_hash equals command.client_question_set_hash('ledlenser'). Code and rollback copies in docs/toolbelt-wrenches. 8 Dec 2026: the first Ledlenser battery from the shared question store (run 5a60087a) published at 01:00 UTC; Brian Magazu approved CURRENT on 7 Dec once it published (https://intofocusai.slack.com/archives/D0BTDQQDVJB/p1796673325847929).
- **Open decision:** None. Decided by Brian Magazu on 9 Nov 2026: the Prompts screen shows each prompt's change history through one additive database read, applied after approval. Ledlenser's prompt list stays read-only. Reversed 3 Dec 2026 (decision 206): every client's question list is staff-editable through the same Prompts editor and Battery Builder, with no client-name branches (X-35). Owner: Watson (offered in #operations 3 Dec), plus a first Ledlenser battery.

**A-11 CURRENT** · Launch

**Status source:** Explicit (Brian Magazu, 12 Nov 2026)

- **Current:** The site-type classifier flags labels it is unsure of (confidence under 0.7), but no screen shows them.
- **Desired:** A staff-only Sites to review list, linked from the user menu for IntoFocus staff only, lists the client's flagged domains that its own answers cite, with the classifier's type, confidence and reason, answers citing it in the date-pill window, and a control to confirm or change the type. A staff answer is saved as an override the classifier never changes. A client user never sees the menu item; a forwarded link shows "This page is for IntoFocus staff".
- **User value:** Wrong site labels are corrected before they feed owned-versus-earned charts and scores.
- **Acceptance:** Only staff can read or save; each client's list holds only domains its own answers cite; a saved type sticks.
- **Evidence:** Workers 26.12 and 27.1, pull request 189 (main 8e8cb99), approved and merged by Brian Magazu 13 Nov 2026. Database functions site_types_to_review and site_type_override applied to production 12 Nov 2026 by PM26 after Brian Magazu approved. Fender lists 14 cited sites (14 of 14 rows); Ledlenser reads "No sites need review for Ledlenser."; counts use the last 30 days; client users see no menu item and a forwarded link shows "This page is for IntoFocus staff". Staff view verified by e2e and local screenshots only, since previews have no sign-in; recheck as staff, including saving a type, once Watson restores sign-in.
- **Open decision:** None.

**A-12 TARGET** · Launch

**Status source:** Brian Magazu, 3 Dec 2026 (decision 203)

- **Current:** Since 8 Dec 2026 every win, win rate, rival ranking and rival list on the client dashboard (AI Search tabs, Competitive Radar, hub and map, Action Items focus, briefing deck, dollar estimates, CSV exports) counts the brand each answer recommends, from the A-12 readings, for every read answer in every run (both clients). Rivals are any brand the answers recommend. "No clear pick" is its own group, shown as N of M. The question type comes from the A-08 store. Since 9 Dec 2026 (Brian Magazu, recorded by PM38) a counted answer not read yet, including every answer before 9 Nov, is left out of every win figure instead of counting the stored brand named most: the figure carries the asterisk, whose tooltip gives "N of M answers read", as Head to head does, and it fills in when the reader catches up. Only a failed read of the readings or the question store keeps a run on the brand named most. The win rate is still wins over answers with a brand pick (Fender Unbranded Discovery 35.6%, Branded Consideration 61.6%; Ledlenser 17.7% and 65.7%, 9 Nov to 8 Dec), not yet over all answered counted answers as decision 213 asks. No mention figure ("named in N of M") yet. Expert calls (A-14) do not override figures yet.
- **Desired:** Rivals come from the answers: every brand any answer names is recorded, whether it leads or not, plus the brand the answer recommends ("no clear pick" when it recommends none or several equally). Every "named first" or "wins" figure counts the recommended brand. The hand-typed list stays only as a fallback until the stored brands cover it.
- **User value:** Win rates and rival lists match what AI actually tells shoppers, for every client.
- **Acceptance:** A step reads stored answer text and writes the recommended brand and all named brands per answer (additive table, no collector change), for both clients, backfilled 30 days and run after each battery run. Brian approves the "recommends" rule (docs/data-foundations-audit.md, PR 348) before it ships. A person spot-checks 20 answers against the step's reading (done 3 Dec: Brian Magazu agreed with 16 of 20, disagreed with 1, and 3 were spec questions; rule 9 added, decision 208). Every win figure on every view (headline rates, Competitive Radar, competitor share) uses the stored question type, so fact and shopping-guidance questions never count as wins. The win rate is wins over all answered shopping answers of the counted types (no clear pick stays in the denominator); the mention figure is "named in N of M answers". Before the switch, Sonnet 5.5 and Haiku 5.5 are both run on the regression set and the cheaper one is used only if within 2 points; the result is recorded here. Before-and-after figures, dollar estimates included, go to Brian Magazu before the switch (decision 213; plan docs/a12-plan.md). Figures switch only when the step covers the window.
- **Evidence:** Worker 35.5 audit, PR 348 (3 Dec 2026). Decisions 200, 201, 203. 8 Dec 2026 (Brian Watson, PR watson/a12-switch): before-and-after figures in docs/a12-before-after.md (from PR 425); Brian Magazu approved the switch on 8 Dec ("Yes for A-12, but I'm going to explore Branded Consideration", https://intofocusai.slack.com/archives/D0BTDQQDVJB/p1796670985409909). Switch built in lib/ai-search/answer-readings.ts: the three AI snapshot loaders read public.ai_answer_reading_outcomes per run and switch a run only when every answered counted call has a finished reading (the rule of public.ai_answer_reading_coverage_counted, applied per run); tests scripts/answer-readings.test.ts. Coverage on 8 Dec: Fender 14,368 of 14,374, Ledlenser 7,013 of 7,014; per run, every run from 9 Nov is fully read except Fender's 19 Nov API run (779 of 780, one failed reading due a retry), which keeps the old figure until the reader's next pass. Why Branded Consideration fell, with examples: docs/a12-before-after.md. 9 Dec 2026 (Worker 38.5, PR worker/38.5-a12-read-only): the whole-run coverage gate and its named-most fallback removed; unread answers are left out with the asterisk. Default Last 30 days on production (review account), before and after: Fender (Nov 7 to Dec 6) Unbranded Discovery 37.4% (3,082 of 8,242) to 35.2%* (2,797 of 7,952), Branded Consideration 66.4% (1,533 of 2,309) to 61.5%* (1,270 of 2,064), Yamaha 17.8% to 18.2%; 12,748 of 13,199 answers read (the 7 Nov runs, 0 of 471, and the 19 Nov API run, 756 of 757, no longer count named most). Ledlenser (Nov 9 to Dec 8) unchanged, every answer read: 17.7%, 65.7%, Petzl 11.2%; its 9 Dec runs (0 of 591 read on 9 Dec) would be left out with the asterisk until read. Tests scripts/answer-readings.test.ts. Gaps before CURRENT (proposed to Brian Magazu, not set): win-rate denominator per decision 213 (Fender Branded Consideration would read 41%), the mention figure, expert overrides (A-14), and the reader job's 30-minute schedule, which had not fired on 8 Dec.
- **Open decision:** Stack: Toolbelt or a scheduled job on Anthropic's Message Batches API (Brian Magazu; cost write-up in docs/answer-brand-reader.md). The two rule-9 choices and the reader's instructions (Brian Magazu, PR 383). Decided 7 Dec 2026: Brian Watson builds the step (Brian Magazu, DM); cost owner Marc Savy, who chose Haiku for every counted shopping answer with Sonnet re-reading only "unsure" ones, fact and shopping-guidance questions not read (#operations); Brian Magazu agreed the combined plan, with a weekly check sheet (about 20 sampled answers plus still-unsure answers that would flip a client win, capped at 20) instead of reviewing every unsure answer.

**A-13 CURRENT** · Launch

**Status source:** Brian Magazu, 3 Dec 2026 (decision 203)

- **Current:** 14 of 200 sampled stored answers (7%) are API error text ("no credits remaining", "maximum concurrent chats") saved as answers, all on the API lanes, counted as "no clear leader". They pad every total.
- **Desired:** An engine error is never stored or counted as an answer. Collectors save it as an error call, the dashboard leaves error calls out of every count, and existing error rows are marked so figures drop them.
- **User value:** Totals and shares count only real AI answers.
- **Acceptance:** A guard rejects or flags any stored answer whose text matches known error patterns, for both clients; a daily check alerts #data-alerts if any slips through; a test covers the dashboard excluding error calls; existing error rows in the last 90 days are found and excluded.
- **Evidence:** Worker 35.5 audit, PR 348 (3 Dec 2026). Worker A-13 (7 Dec 2026): one pattern list in command.ai_engine_error_patterns (migration 20261207120000, applied to production 7 Dec 2026). In the last 90 days 1,591 stored answers were engine errors: Fender 1,151 (1,068 on the API lanes, 8 Gemini app errors, 75 empty answers on 29 Sep), Ledlenser 440 (413 on the API lanes, 27 Gemini app errors); the pull request has the per-day table. All are marked in command.ai_engine_error_marks; the answer rows are unchanged. The dashboard reads each client's canvas_ai_error_calls view and counts marked calls, and any loaded answer text that matches, as error calls in every figure and run total (scripts/engine-errors.test.ts). Daily check: wrench ai_engine_error_check (f949de6a) in workflow 985ced2d, 13:10 UTC, marks new slips and alerts #data-alerts; silent when clean. Collector guards for the two API-lane collectors and both batteries are written (docs/toolbelt-wrenches) and wait for Brian Watson to activate. 7 Dec 2026 (Brian Watson approved): the collector guard from PR 365 is live in all four AI collectors (Fender battery v22, Fender sub-chat v15, Ledlenser battery v6, Ledlenser sub-chat v4). A reply that matches command.ai_engine_error_patterns is saved as an error call and asked again, never as an answer. Code and rollback copies in docs/toolbelt-wrenches. CURRENT 7 Dec 2026 (Brian Magazu approved in DM): guard live in all four AI collectors (PR 375), past error answers marked and left out of every figure (PR 365), daily #data-alerts check live. Past error cells are not re-run (about 3,200 credits for little change).
- **Open decision:** Whether past error cells are re-run (pull request has the cost estimate).

**A-14 TARGET** · Launch

**Status source:** Explicit (Brian Magazu, 7 Dec 2026, decision 216; idea from Marc Savy)

- **Current:** The A-12 reader makes one call per answer and nobody reviews the calls it is unsure of.
- **Desired:** The reader still makes its best call on every answer, and that call counts at once. It also stores how sure it is and which rule decided. Haiku reads every counted answer; Sonnet re-reads Haiku's unsure ones. The expert reviews a weekly sample of about 20 plus any answer still unsure after Sonnet that would flip a client's win (capped near 20 a week, overflow counted), not every unsure answer (28-37% unsure would be 7,000-9,100 a month). Until the admin review list exists, a Monday check sheet is sent to the expert by Slack DM (decision 217). The expert's call replaces the model's for that answer, stored with name and date, and figures update. Every reviewed answer joins the regression set. The expert may propose a new rule or example with the call; it enters the reader's instructions only after Brian Magazu approves it, and applies from then on.
- **User value:** An expert owns the loop: uncertain AI readings get a human call, and the rules improve from it.
- **Acceptance:** For both clients, unsure readings appear in the list with the answer, the model's call and the deciding sentence; an expert's call overrides the figure and is stored with who and when; reviewed answers are in the regression set; a proposed rule changes nothing until approved. Built right after A-12. Before Marc Savy picks A-12's model, "Haiku plus review" is measured against Sonnet alone (share of answers sent for review, accuracy after review, monthly cost).
- **Evidence:** Not started. Watson asked on 7 Dec to store the reader's certainty with each A-12 reading and to measure "Haiku plus review".
- **Open decision:** None.
