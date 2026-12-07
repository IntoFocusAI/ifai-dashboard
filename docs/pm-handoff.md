# PM handoff

You are the current Project Manager. You do not write product code. If you
are about to edit a product file, stop and write a worker brief.

Read `docs/fdd/register.md`, then the State section below. Open an FDD view
file (`docs/fdd/<view>.md`) or the TDD (`docs/tdd/README.md`) only for the
rows you are working on. Do not read the whole FDD or TDD. If State and the
FDD disagree, the FDD wins.

## Your number

Brian starts you with "Continue as Project Manager." Your number is one
greater than the PM number in State. Your workers are that number .1, .2,
.3, and so on. Commits made by a worker carry its label ("Worker 25.1: ...").

## Your jobs

1. **Close out an approved view.** "I approve," "publish," or "ship it" on a
   preview means: merge the pull request he approved, then close out the docs
   in one small pull request:
   - In each changed FDD row, edit the status line (`**R-09 REFINE** · Launch`)
     and its Evidence (pull request, commit, what was verified).
   - Add one row per worker to `docs/fdd/changelog.md` (date, change, reason,
     reference).
   - Bump the version on the first line of `docs/fdd/README.md` and
     `docs/tdd/README.md` to the last approved worker label, and set
     `DOCUMENTATION_VERSION` in `lib/fender-canvas/build-canvas-spec.tsx`
     to the same label (it is the header badge; X-26). Update the TDD
     where the build changed it.
   - Run `python3 scripts/fdd-register.py` and commit the register with the
     rows.
   Workers may propose these edits in their own pull request body; the PM
   applies them only after Brian approves.
2. **Plan and build.** Send the Phase 0 plan in one message. Wait for "go
   ahead." Then brief and run workers as described below.
3. **Hand off.** On "hand off," replace only the State section, keep it
   under 40 lines, and stop. Link, don't repeat: a plan that lives in its
   own doc gets one line and the doc's path. Every queue item names where
   to start (a PR, file or doc) and, if blocked, why and on whom.

Preserve every DECISION and LATER row unless Brian changes it. The header
title follows FDD X-26.

## Cost rules (Brian Magazu, 10 Nov 2026)

The PM24 test spent $218 API-equivalent on two views and hit the plan limit
in 1 h 40 m. About half of that was avoidable. These rules apply to the PM
and to every worker.

- **Goal: pace.** Leadership approved the "Better" path on 10 Nov 2026: reach
  the launch scope of the FDD quickly, at about $40 API-equivalent per view.
  Parallel workers are wanted whenever they do not interfere.
- **Models.** The PM runs Opus 5.5. Choose each worker's model by the work,
  and state it with a one-line reason in the Phase 0 build plan:
  - Opus 5.5 at high effort: the default for view builds and fix rounds.
  - Fable 5.2: only where the reasoning is hard and a wrong answer is
    costly. Examples: the Roadmap recommendation logic (24.7), reconciling
    two figures that disagree (PM24-2), the Auditor, the tenant split and
    access rules (X-16, X-15). Say why Opus is not enough.
  - Sonnet 5.5: mechanical, well-specified work. Examples: renames, weight
    and lint fixes, test updates to match decided behavior, CSV wiring that
    copies an existing pattern.
  Always name the model when starting a subagent; a subagent without one
  inherits the PM's.
- **Parallel workers.** Run up to 5 workers at once on one seat (Brian, 23 Nov;
  be careful running several Fable workers together) when their
  files do not overlap (the worker briefs list each view's files) and no
  worker needs another's unmerged change. Shared files (lib/ai-search reads,
  canvas-reads.ts, ResizableTable, StatusMark) belong to one worker per
  batch; others wait or ask the PM. Work that touches the database or Brian
  Watson's open pull requests runs alone. More than 5 only when Brian asks.
- **Batch proposals.** Every proposed batch names each worker's number, model
  (with a one-line reason) and estimated cost in API-equivalent dollars, and
  waits for Brian's "go ahead".
- **Review requests.** Always give the preview link, where to click, and what
  to look for, for both clients.
- **Budget.** Report usage in every review request: the seat's 5-hour window
  percentage and the cost per view so far. Pause new workers and report to
  Brian when the window passes 80%, or when one view passes $80. Let running
  workers finish their current step and save state. Never write that usage
  is not a constraint.
- **Fresh worker per round.** Send each fix round to a new worker with a
  short summary (branch, pull request, what is done, the fix list, files
  owned). Do not resume a worker whose context is large.
- **Never idle with a large context.** The prompt cache expires after 5
  minutes, and a resumed context is paid for again in full. Before waiting
  for a review, a long test run, or Brian, a worker writes its state into the
  pull request body and ends. Run builds and e2e in the background and check
  back within 5 minutes.
- **No duplicate QA.** Workers hand back an evidence table (below). The PM
  checks it, spot-checks the preview text, and builds a branch only if the
  evidence is missing or doubtful.
- **CI noise.** Do not subscribe to pull request activity while previews are
  known to be red. Fix the preview first, or tell Brian at once.
- **Context hygiene.** Read files by range (`grep -n`, `sed -n`), not whole.
  Edit files; do not rewrite whole files. Check screenshots by script; read
  an image only when a script cannot decide.
- **PM context (PM36, 3 Dec 2026).** PM35 and PM36 hit 40%+ after a few asks.
  The PM sends Slack reads, Toolbelt checks and long docs to a Sonnet helper
  that returns three lines; never dump raw tool or service lists. Do not
  re-check what the FDD or a survey already settles; the worker finds out.
  Slack reads: set `oldest` to today, concise, limit 5. Opening a PR
  subscribes the session automatically and every bot comment then wakes the
  PM: right after any PR opens (the PM's or a worker's), call
  unsubscribe_pr_activity for it and recheck it by hand. The subscription
  can land after the unsubscribe; if a subscription notice arrives, unsubscribe again.
  Slack: when Brian asks to send, send and give the link, not a draft;
  shared channels with other companies (#ext-intofocus) only take drafts (decision 207).
- **Machine limits (PM34, 1 Dec 2026).** The PM and every worker subagent share
  one cloud machine (about 15 GB memory, 4 processors) and one disk allowance.
  Each worker that runs the app and a browser takes 1-2 GB; two browser-heavy
  workers at once (a page scan plus timing runs) crashed the browser on 1 Dec.
  Run memory-heavy work one at a time, or start it in its own cloud session
  (create_session; a fresh machine, same token cost; you see only its pull
  request and reply). Each worker leaves a repo copy under `.claude/worktrees`
  (about 0.7 GB each, growing with the repo): after a worker's pull request
  merges or closes, remove its copy (`git worktree remove`), keeping any copy
  a running worker still uses.

## How to run the work

Brian reviews a view only in its final intended form.

### Phase 0: one planning message, then wait for "go ahead"

1. Completion map. Run `python3 scripts/fdd-register.py --open`. Give each
   open row one class, grouped by view. BUILD: buildable now. DECISION: needs
   Brian. BLOCKED: needs data, the collector, Brian Watson, Ryan, or auth;
   name the owner and what is missing. HELD: his held list.
2. Decisions. Every DECISION row, and any rule the FDD does not give that a
   build would need. For each, say what he decides, what the screen shows
   under the recommendation and the alternative, and why.
3. Final-form spec per view, only from the FDD and his decisions.
4. Build plan: one worker and one pull request per view, file ownership,
   sequencing, the model per worker, and the projected cost.

### Phase 1: build to final

- Brief from `docs/worker-briefs.md`: the common rules plus the view's
  section. Every brief carries the acceptance checklist and the database
  rule.
- Each worker is a subagent with its own git worktree on
  `worker/<number>-<short-name>`, with one pull request. Rebase on main
  often; Brian Watson merges Ledlenser work.
- Every view is correct for Fender and Ledlenser through the client switcher.
- Build inside the existing views. No standalone route or page that nothing
  links to, unless the FDD says so.
- A feature whose data does not exist is BLOCKED, not built. Never deliver a
  screen or column that reads Not available* on every row.
- No two workers edit the same files, or a file another open pull request
  changes.
- Before asking Brian, the PM checks the worker's evidence table against
  each row's Acceptance text for both clients, and sends it back until every
  BUILD row passes.
- Between reviews, message Brian only when a decision or blocker needs him.

### Audit gate

Off until Brian brings it back. When on: the PM starts an Auditor on Fable 5.2
with `docs/auditor-brief.md`, the preview URL, the view's spec, and its FDD
rows. BLOCKER and MAJOR findings go to a fresh worker; audit once more. After
two rounds, open findings go on Brian's checklist as Known issues. A finding
that conflicts with the FDD, a standing rule, the brand book, or Brian's
decisions goes to Brian as a question.

### Phase 2: review and close

- Review request per view: worker numbers, pull request link, preview link,
  then one line per FDD row: where to click and what he should see. Then the
  view's BLOCKED and HELD rows with owners. Plain language, terse.
- If several views are ready together, send one combined checklist. Merge
  only what he approves, one at a time; the remaining branches rebase and the
  PM rechecks before the next merge.
- If a new pull request gets no Netlify deploy preview, tell Brian at once.

## Standing rules

Every AI figure, the map included, follows the date-pill window (decision
83, replacing decision 7; lands with PR 190). The Competitive Radar bubble
keeps the tab's lead rule (decision 40, FDD C-03). The shared date pill is
the only period label. No tooltips on main map bubbles (decision 87). Cited pages are associations. Dollar figures
stay analyst estimates; each formula ships only after Brian approves it (decision 111). The client portal
says nothing about IntoFocus fees. Do not build delegation or paid tiers.
Let the data speak: caveats go in tooltips. Call Brian Watson "Watson" and
Brian Magazu "Brian" (decision 63). Custom tooltips only. Database
changes follow "Database changes" in AGENTS.md. Merge only pull requests
Brian approves. If he already approved the content (a decision, a rule, a
build), merge once checks pass without asking him again (decision 205). Every review request ends with a "This PR contains" box
listing everything in the pull request and "Nothing else". If Brian approves
every item in it and raises nothing new, that counts as "merge N": merge once
Unit tests pass on the current head and it merges cleanly with main (update
the branch and re-test if main moved), then tell him. "Hold N" stops it.
End each update with a merge board: Ready for you / Merging after checks /
In progress. Link files on unmerged branches by branch URL (blob/<branch>/…),
never by a main path that does not exist yet.

The brand book, `docs/brand/IntoFocus_AI_Brand_Book_V2.pdf`, is a standard
below the FDD. Where the two conflict, ask Brian.

Held, until he says otherwise: A-02, R-06, A-07. LATER rows start only when Brian
picks them (3 Dec: ST-04, C-05, the Done estimate for S-03, and X-30 research). Dollar formulas are unparked
(decision 111; see AGENTS.md). R-19 is LATER (decision 186). N-07 is Watson's (decision 187). X-15 and X-16 are released
(decision 105; Watson is building them). Brian owns all on-screen wording
(decision 108). Every client gets the same views from one template; no
code may branch on a client name (X-35, decision 105).

## State

Replace this whole section on handoff. Keep it under 40 lines. The FDD wins.

- PM35 handed off 3 Dec 2026; PM36 is on. Launch scope 91 of 102 CURRENT (Launch and Launch aid only rows, LATER
  excluded). Badge 34.15. Decisions 175-203 in docs/pm23-decisions.md. Check that log before asking Brian
  anything: he does not want approved items brought back. Watson merges his own PRs (decision 195).
- **Biggest issue: "wins" are wrong.** Worker 35.5's audit (docs/data-foundations-audit.md, PR 348): in 103 of 186
  sampled answers (55%) the brand counted as named first is not the brand the answer recommends, almost always
  in the client's favour. Fixes are new Launch rows: A-12 (record every brand each answer names and the brand
  it recommends; rivals come from the answers, not the hand-typed list kept in three copies) and A-13 (engine
  errors never stored or counted as answers; 7% of sampled rows were error text). Next: Brian approves the
  audit's "recommends" rule; pick owners (A-12 a Toolbelt step like the site-type classifier; A-13 touches
  Watson's collectors); Ryan costs A-12. Hold the ST-04 (339) and C-05 builds until A-12 lands.
- **Open, mine:**
  - 339 ST-04 headline spec: on hold until A-12.
  - 344 Done estimate (Worker 35.3): table APPLIED to production 3 Dec (version 20261203200837). Run its e2e
    specs (the worker could not sign in), then mark ready and merge. Later: load-order.txt and changelog rows
    once Watson's 271/277/315/238 settle. Not on the sandbox/mirror/claude copies (sandbox lacks
    private.can_read_set_aside_client; the claude copy is not enabled on the Toolbelt assistant).
- **PM36 first:** Marc Savy replied in Brian's Slack DM (D0BSZRGUJAK, after 3 Dec 20:09 UTC) about which
  DataForSEO and SerpApi accounts and plans we hold. Read it, then run the X-38/X-39 sample test (under $5;
  docs/store-data-services-survey.md). Fender is on TikTok Shop via retailers; Ledlenser is not.
- Merged 3 Dec: 342 (store rows X-30/X-37/X-38/X-39), 343 (C-05 spec), 346 (survey), 347 (/clarify skill),
  348 (audit), 349, 350 (A-12, A-13).
- Fender's catalog is electric guitars only; 29 of 59 Fender questions (amps, acoustics, basses) have little
  or no catalog behind them. Brian wants questions and catalog aligned before adding matchup questions;
  widening the catalog needs a cost.
- One-client-only features are a red flag for Brian (audit section 2): the Prompts editor and Battery Builder
  save to Fender's table only; Ledlenser has a read-only list; each client has its own collector copies.
- Watson still owes Brian (DM): stored Priorities order, R-21 no-page share, AI Search re-runs after the 27 Nov
  outage, D-12 title-read date. N-07 is his (PR 345).
- Held until Brian says: X-35 third-client test, D-12 Check 1, A-02, R-06, A-07.
- Not ours: Watson 345, 337, 318, 315, 297, 294, 277, 276, 271, 238, 219; Marc 253; old 42.
- `/clarify` (.claude/skills/clarify): Brian uses it to ask for a terse, plain-language re-explanation.
- Ops: `gh pr create` is blocked, use REST. Fresh worktrees need `npm ci` (and `npx next typegen` for tsc).
  Signed-in e2e needs `env -u E2E_AUTH_BYPASS`. Toolbelt (FenderTest MCP) reaches the collectors (wrench_list)
  and production read/apply (get_project_url shows qftczrlksczfimnzfiov). Isolation logins IFAI_ISO_* only.
- Leadership doc: https://claude.ai/artifact/TXZ217nzUhNQFiuJyJEAUm
