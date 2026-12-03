# 12. Action Items requirements

**N-01 CURRENT** · Launch

**Status source:** Explicit

- **Current:** Urgent Interventions opens on Fixes in priority order: a full-width list of the current findings, each as N of M with a status word and color, its action, and a link to its evidence. The priority rule is in the title's tooltip. Dollar recovery per item is a later pass and appears only where the dashboard already computes an analyst estimate.
- **Desired:** Each Urgent Interventions item is one current finding and states the action for that finding. No stale demo.
- **User value:** The queue is the work list.
- **Acceptance:** Every item traces to a current finding id.
- **Evidence:** Approved by Brian Magazu on 29 Oct 2026. Pull request 84, commits 6d87cee and a189b3f. Published on main at d91bffa. Worker 21.5, pull request 122 (main 9e83004), approved by Brian Magazu on 4 Nov 2026. Worker 31.3/32.2/32.3/32.5, PR 268 (main 2ef2c07), 23 Nov 2026: Urgent Interventions orders Critical, then At risk (each only at 5% or more of its common base, SEVERITY_FLOOR), then the rest by AI-answer/listing reach, monthly estimate dollars, effort (decisions 130, 135, 136, 138, 140); each row shows one count and a data-line reason with effort in words (decision 137). scripts/priority-rank.test.ts floor tests at 4.9/5.0/5.1%, scripts/one-count.test.ts; signed-in preview 3a74d20, both clients; unit 1,242 pass. PR 288 (main 7266b15, 30 Nov 2026): the brand-site spec item counts listings, one item per gap, figure N equals reason N (decision 143). Worker 33.1, PR 300 (main 0653719), 30 Nov 2026, dollar lift: the 3 action items with the largest monthly estimate always sit in the first 10 of the central ranking (liftLargestDollars in priority-rank.ts); each displaces the lowest-ranked item there that is not lifted, the first 10 keep their normal order, and displaced items lead the rest. Fender's Buy Box item ($29.5K a month) moved from rank 16 to 10. Every list reads this order. Worker 33.6, PR 307 (main e5328bf): any Priorities item can be set aside or marked done.
- **Open decision:** None.

**N-07 CURRENT** · Launch

**Status source:** Explicit meeting (replaces DIY/DWY/DFY)

- **Current:** Every Priorities card, Action Items fix row and Roadmap item has a "Need help?" button that sends a conversation request to #operations; no tier system.
- **Desired:** Done-Together replaces Done-for-You and Done-with-You. Brand inputs always required. Ownership is contractual. Each action has “Need help?” requesting a conversation. No in-product assignment toggle.
- **User value:** Help is available without fake ownership switches.
- **Acceptance:** Need help? opens a conversation request; no DIY/DWY/DFY toggles.
- **Evidence:** Live 3 Dec 2026 (PR 345 merged, main e1368547). Tested on the deploy preview 3 Dec 2026 16:26 ET by Brian Watson: the request reached #operations with client, sender, action, link and note. Email fallback built but not switched on (no Resend account yet). CURRENT approved by Brian Magazu 3 Dec 2026 (https://intofocusai.slack.com/archives/C0BVA02U8PK/p1796333270209209?thread_ts=1796311140.700149&cid=C0BVA02U8PK). 1 Dec 2026: ST-07 (story-layer.md) is the expert card and the naming rule that extend this row. 3 Dec 2026: released from the held list; Brian Watson owns the whole feature. Requests go to #operations through a Slack webhook, with an email to the account expert as fallback (Brian Magazu for now) (decision 187). Built in draft PR 345 (branch watson/n07-need-help), 3 Dec 2026: a "Need help?" button on every Priorities card, Action Items fix row and Roadmap item opens a short form with an optional note. The server action `requestHelp` (lib/need-help/need-help-action.ts) checks the sign-in and that the login may open the client, then posts the client, the person's name and email, the action's title and dashboard link, and the note to #operations through the Slack webhook in `NEED_HELP_SLACK_WEBHOOK_URL`, with an email to the account expert as fallback (Resend: `NEED_HELP_FALLBACK_EMAIL`, `NEED_HELP_EMAIL_FROM`, `RESEND_API_KEY`). One request per action per person every 5 minutes. No owner or tier toggles are added. Unit tests: scripts/need-help.test.ts. Not live until the webhook is set in Netlify and tested on a deploy preview.
- **Open decision:** None.

**N-02 CURRENT** · Launch aid only

**Status source:** Explicit

- **Current:** Local owner chips on Priorities.
- **Desired:** May remain as a local aid until N-07 ships; not a system of record.
- **User value:** Pilot triage still works.
- **Acceptance:** Chips do not claim contractual ownership.
- **Evidence:** Verified Oct 20.
- **Open decision:** None.

**N-08 CURRENT** · Launch

**Status source:** Meeting / ADD-15. Set-aside direction from the 2 Nov 2026 meeting. Done kept as its own status by Brian Watson on 3 Nov 2026.

- **Current:** Priorities and six checks have Done and Set aside, stored per client with an audit row (worker 18.5).
- **Desired:** Done and Set aside are separate statuses. Done means the issue was fixed or handled. It needs the person’s name, and a note on what was done is optional. Set aside means come back to review it later, or leave it on purpose for a stated reason. It needs a reason from an editable list, starting with Come back to review, and the person’s name. Both record the date and apply to one check on one item: a priority, an Amazon listing, or a fender.com page. Neither clears a listing on every check. Both are stored per client and written to the audit log. Reopen updates the same record. Each check lists its done, set-aside, and reopened items. Until login ships, the person types a name that the browser remembers. Done and set-aside rows stay in the counts and are marked. The same record holds R-12 approved MAP exceptions.
- **User value:** Reviewed work is auditable and shared across viewers.
- **Acceptance:** No Done without a name, and no set-aside without a reason and a name. Reopen changes the same record. Every Done, set-aside, and reopen is in the audit log.
- **Evidence:** Worker 18.5, pull request 101 (commits 48ef87e, 80afb62, and 7bad907), merged to main on 3 Nov 2026 (merge a4560fe). Done was added beside Set aside in 7bad907. Built on Priorities, Amazon Specs, Brand-Site Specs, Listing Content, Suppressed Listings, and MAP. Out of Stock is registered and not yet wired. Worker 33.6, PR 307 (main e5328bf), 30 Nov 2026: Priorities writes and reads every Done and Set aside record through queueItemKey (lib/set-aside/keys.ts), so every to-do can be set aside or marked done; before, the database check rejected ids other than Buy Box and MAP. Priorities and the Roadmap share one record per item. Signed-in e2e priorities-set-aside.
- **Open decision:** The reason list is a placeholder: Discontinued, No better category exists, Approved exception, Not sold on this channel, Fix already in progress, and Other. Approved exception and Other need a note. It is edited as data, not code.

**N-03 LATER** · Launch

**Status source:** Explicit

- **Current:** No per-item recovery dollar with editable assumptions.
- **Desired:** Per-item dollars only after approved formulas (R-06/R-09/SC). User-editable assumptions are LATER. Brian approves formulas; anyone may view versions.
- **User value:** Upside is defensible.
- **Acceptance:** No client-editable assumptions in launch.
- **Evidence:** Open for which assumptions later.
- **Open decision:** None. Moved to LATER on 9 Nov 2026 by Brian Magazu: no client-editable assumptions in launch.

**N-04 CURRENT** · Launch

**Status source:** Explicit

- **Current:** Urgent Interventions shows an explicit line when nothing needs action, and the fix list is generated from the findings and decision 21 actions.
- **Desired:** Always a true maintenance item or explicit empty state.
- **User value:** The spoke never looks abandoned.
- **Acceptance:** Empty state copy when no maintenance items.
- **Evidence:** Worker 25.6, pull request 170 (main 0526fab), approved 11 Nov 2026; empty state unit-tested.
- **Open decision:** None.

**N-05 CURRENT** · Launch

**Status source:** Explicit meeting (was DECISION omit)

- **Current:** Action Items tabs are Urgent Interventions and Revenue Estimates. The Current findings tab is removed because it repeated Summary Briefing; old links land on Urgent Interventions. Revenue Estimates opens on its figures, then a table of how the estimates were reached, with Not available\* where a step is not documented. Interactive ROI is gone.
- **Desired:** Action Items tells the client exactly what to fix, in priority order, later with dollar recovery estimates where they apply.
- **User value:** Recent change is visible without a fake model.
- **Acceptance:** No Interactive ROI tab. Current findings shows the five Summary Briefing shares as the current N of M.
- **Evidence:** Approved by Brian Magazu on 29 Oct 2026. Pull request 80, commit 457f790. Published on main at b2aa735. Rewritten 4 Nov 2026: worker 21.5, pull request 122 (main 9e83004), approved by Brian Magazu. A chart of how much of the estimated gap has closed since tracking began is LATER. 19 Nov 2026: the Urgent Interventions Estimate column and Revenue Estimates mids show in the status green (worker 30.5, PR 258, main 247e2c3, decision 127); the estimate explanation dialog opened from the Estimate column wraps its inputs table (workers 30.6 and 30.7, PR 259, main 805c9f1). 1 Dec 2026: the LATER chart of how much of the estimated gap has closed is carried by ST-09 (story-layer.md).
- **Open decision:** None.

**N-06 LATER** · After launch

**Status source:** Explicit

- **Current:** No gamification layer.
- **Desired:** Gamification and old delegation-tier workflows stay parked. Done-Together is N-07, not a game layer.
- **User value:** Launch stays a briefing.
- **Acceptance:** No points/badges/quotas in launch.
- **Evidence:** Verified absent.
- **Open decision:** None.

**N-09 LATER** · Launch

**Status source:** Meeting

- **Current:** Ask IntoFocus prompt mentioned for Minimal view.
- **Desired:** Include the Ask IntoFocus prompt in Minimal placeholders. Do not invent its capabilities.
- **User value:** Sales has a natural question box without overclaiming.
- **Acceptance:** Prompt present; capabilities list only what is approved.
- **Evidence:** Open. 1 Dec 2026: ST-08 (story-layer.md) proposes the four capabilities that would reopen this row.
- **Open decision:** None. Moved to LATER on 9 Nov 2026 by Brian Magazu: no Ask IntoFocus capabilities are approved.
