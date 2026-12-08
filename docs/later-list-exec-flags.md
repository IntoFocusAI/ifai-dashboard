# LATER list with exec team flags (1 Dec 2026)

Brian Magazu uploaded this file to PM35 on 3 Dec 2026, after an exec team
meeting with Michaelene Cadiz and Marc Savy. Marks in the text:
"(HIGH)" = high priority; "***MC" = flagged by Michaelene/Marc.
The list itself is PM34's, kept verbatim below. The FDD wins where they differ.

Where the flagged items went (as of 3 Dec 2026):
- D-12+ (HIGH): see the D-12 row in docs/fdd/ai-readiness.md.
- X-30 (HIGH, ***MC): split into X-37 Shopify, X-38 Google Shopping, X-39 TikTok Shop (decisions 196, 198, 199).
- C-05 (HIGH, ***MC): spec merged, docs/c05-head-to-head-spec.md (decisions 193, 200, 201); build waits on A-12.
- S-03 (***MC): Done-estimate table applied (decision 194); see the S-03 row in docs/fdd/roadmap.md.

---

```text
INTOFOCUS CONSENSUS CONTROL LATER ITEMS

LATER LIST: plain-language explainer (PM34, 1 Dec 2026)
Each item: what it is / why it matters / what it needs / my suggested phase.
Phases: P1 = before or at launch, P2 = first months after launch, P3 = later or only if a client asks.

ALREADY MOVING
- D-12+ Miscategorization for any brand (HIGH)
  - What: flag listings Amazon files under the wrong product type, with no per-client rule file.
  - Why: every new client works on day one; Fender's rule file doesn't scale.
  - Needs: Worker 34.4's method proposal (running), then your approval, then an Opus build (~$40).
  - Suggested: P1
- X-26 Version badge off the title
  - What: clients stop seeing "33.20"; staff still see it.
  - Status: PR 325 waits on your staff check.
  - Suggested: P1

DATA AND SOURCES
- X-30 Google and TikTok Shop as default stores (HIGH) ***MC
  - What: track the brand on Google Shopping and TikTok Shop, not only Amazon.
  - Why: AI assistants cite more than Amazon; today's view is Amazon-shaped.
  - Needs: new collectors (Watson/Toolbelt), then views.
  - Suggested: P2
- H-09 Ledlenser's real US sales figure
  - What: replace the $11M placeholder behind every Ledlenser dollar estimate.
  - Why: every Ledlenser dollar figure scales off it.
  - Needs: ask the client. No build.
  - Suggested: P1 (just an ask)
- H-09 Fender sales base for the tracked catalog
  - What: use a base that matches the products we track (option: $250M, about a quarter of $1B) instead of all of Fender's $1B.
  - Why: today's base may overstate Fender dollar estimates.
  - Status: you declined it 30 Nov (decision 152).
  - Suggested: P2, revisit with real Fender data
- R-16 Catalog and MAP upload
  - What: an admin uploads the client's catalog and MAP price list.
  - Why: onboarding without an engineer; needed once clients 3+ arrive.
  - Needs: upload screen plus checks (Watson for storage).
  - Suggested: P2

PRICE
- R-20 Price erosion for brands with no MAP
  - What: compare Amazon price, and who sells at it, with the brand's list price.
  - Why: a brand like Durvet has no MAP, so today it gets no price view at all.
  - Needs: list prices at onboarding, plus a formula you approve.
  - Suggested: P3, build when a no-MAP client signs

COMPETITORS
- C-05 Head-to-head competitor comparison (HIGH) ***MC
  - What: "us vs Taylor" on questions picked for that matchup, not only today's general question set.
  - Why: executives ask "why them, not us?"
  - Needs: new questions in the AI runs (collector change, Watson), then views.
  - Suggested: P2
- C-06 Battlecard avatars or podium
  - What: brand logos on a 1-2-3 podium per category.
  - Why: visual polish only.
  - Suggested: P3

DOLLARS AND PLAN
- N-03 Dollar figure per action item, with editable assumptions
  - What: each fix shows its own $ uplift; the user can change inputs.
  - Why: helps the client pick what to fix first.
  - Partly done: per-item analyst estimates already show (decision 111). The editable part is what's LATER.
  - Suggested: P2
- User-editable assumptions (general)
  - What: clients tweak inputs such as conversion rate and see the figures change.
  - Risk: clients can talk the numbers into anything; this needs guard rails.
  - Suggested: P3
- Chart of gap closed since tracking began (Action Items)
  - What: one line showing how much of the estimated $ gap is fixed over time.
  - Why: the proof-of-value story for renewals.
  - Needs: enough tracking history.
  - Suggested: P2
- S-03 Roadmap Progress tab ***MC
  - What: what got done in each 30-60-90 window.
  - Why: same proof-of-progress story as the chart above.
  - Note: the traceability table still lists S-03 as a DECISION.
  - Suggested: P2, possibly merged with the chart above
- Seller type changes scores?
  - What: should Partner-led vs Amazon-led brands be scored differently, instead of against the assigned model?
  - Why: fairness of scores across business models.
  - Needs: your decision, then a formula.
  - Suggested: P3

EXPERIENCE
- X-06 Mobile layout
  - What: usable on a phone; maybe a native app shell later.
  - Why: executives check on phones.
  - Size: large; touches every view (do after X-36's one layout rule).
  - Suggested: P2
- X-24 Bubble pulse
  - What: a map bubble pulses if its figure changed since your last visit.
  - Why: "what's new?" at a glance. Sign-in now exists, so it's buildable.
  - Suggested: P3
- Guided viewing order
  - What: a suggested path through the six home answers.
  - Why: helps first-time viewers. Waits until those answers are solid.
  - Suggested: P2
- N-09 "Ask IntoFocus" box in Minimal
  - What: type a question and get an answer from the client's data.
  - Why: strong demo; also fits experts in the loop.
  - Needs: AI answer service plus guard rails.
  - Suggested: P2
- X-10 Excel and PDF exports
  - What: beyond today's CSV downloads.
  - Why: executives forward PDFs.
  - Suggested: P2
- Deep-dive density
  - What: denser detail pages, like the Durvet example, beyond what's approved.
  - Needs: your design direction first.
  - Suggested: P3
- N-06 Gamification
  - What: points or streaks for fixes completed.
  - Suggested: P3, low value for an enterprise buyer
```
