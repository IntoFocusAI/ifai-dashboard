# 19. Story layer requirements (LATER)

Added 1 Dec 2026 by Brian Magazu's decision to capture every story-layer idea as LATER rows for PM35 to prioritise. Source: the Story Layer Plan brief (https://claude.ai/artifact/6NnqSXeXyJmNLMUQWSwBvA) and Brian Magazu's answers of 1 Dec 2026. Marc Savy's mockup is a source of ideas only. Every row is LATER, milestone After launch, and starts after the 15 Dec launch scope closes (D-236).

Phases are a planning order for PM35, not milestones. Phase 1 needs no new data. Phase 2 adds the buyer-group dimension and history. Phase 3 needs rival data and the assistant.

| Phase | Rows | Needs |
|---|---|---|
| 1 | ST-01, ST-04, ST-07 | Brian's template approvals; a layout spike before ST-01 builds |
| 2 | ST-03, ST-02, ST-05, ST-09, ST-10 | Additive migrations (agent, after Brian approves); Ryan on run size; 60 days of history before ST-02 shows; client sales (SP-API) for ST-10's sales stage |
| 3 | ST-06, ST-08 | Rival listing data (Ryan to cost); Watson on tenant isolation; Brian's capability sign-off |

Amendments to existing rows when these land: N-09 Open decision points to ST-08's capability list; C-05 Evidence notes ST-06 as its first slice; N-05 Evidence and S-03 Evidence point to ST-09 for the gap-closed figure; N-07 Evidence notes ST-07 as the card and naming rule.

**ST-01 TARGET** · Launch

**Status source:** Planning with Brian Magazu, 1 Dec 2026 (Story Layer Plan brief); decisions 224, 226, 227, 232

- **Current:** On Balanced, the left column is the story column (Worker 37.6, PR 427). At load it shows the Summary story; hover or focus on Catalog Health, AI Readiness, AI Search Visibility or Competitive Radar swaps it to that spoke's story, and leaving the spoke returns it to Summary. Label "This week", with no date window in the eyebrow. Each story: a headline with no figures that says "AI recommends" or "recommended" (not "named first") and uses the client's primary brand word; 2 or 3 evidence rows as N of M with a status mark; at most one analyst-estimate dollar figure that opens its trail (P1 spoke totals; Summary's ledger: won back to date and still open; the Competitive Radar story shows no dollar card, because the outreach range of $138K to $2.76M is too wide, decision 232); the top action; a Why link; and the expert row (Brian Magazu for now). Summary's still-open figure carries the same asterisk as Roadmap Progress. No figure repeats across stories or a visible map hero. The open column and the map fit at 1280x720 with no scroll by panning the map; viewers can fold the column to a "This week" pill, remembered per viewer.
- **Desired:** The column is open at load with a Summary Today: the headline sentence (ST-04); 2 to 4 buyer-group chips (ST-03; product categories until groups exist), each with share, N of M and trend chip (ST-02); the dollar ledger (ST-09); the top action; the expert card (ST-07). Hover or focus on a data bubble swaps the column to that bubble's Today: the same X-22 picks, each voiced as a sentence first (ST-04) and ending in one "Why" link (ST-05). A card may explain a satellite's figure (what it counts, why it matters, who it hurts) but never prints it again as a hero; a number the sentence needs appears once, inline, with its N of M. Hover behaviour and the slide stay exactly as X-22 ships them. At rest the map is framed clear of the column by panning, never by zooming out. Below a width to be set (candidate 1366 px) the column starts collapsed to a "Today" pill carrying the headline sentence and opens on click. The viewer can collapse the column on any screen, remembered per viewer.
- **User value:** The hub tells the story at a glance with no hover, and a hover clarifies instead of repeating.
- **Acceptance:** A layout spike comes first and is approved by Brian from screenshots: rest, hover on a left bubble, hover on a right bubble, at 1280 by 720 and 1920 by 1080, Fender and Ledlenser. At rest no bubble or satellite sits under the column and text size is unchanged from today. No figure appears both as a visible satellite hero and as a card hero. X-22 picks, status marks and words, "Red never alone" and the 1280 by 720 no-scroll rule are unchanged. No client-specific code (X-35).
- **Evidence:** Story Layer Plan brief. Brian Magazu, 1 Dec 2026: Summary Today at load; cards explain rather than repeat; keep the slide because left-side satellites overlap the column and the map is already small on smaller screens. Decisions 224, 226, 227 (8 Dec 2026). Spec: docs/st01-story-spec.md (PR 421). Build: PR 427, unit tests scripts/st01-story.test.ts, signed-in screenshots and script checks docs/screenshots/st01-build/. Approved by Brian Magazu on 9 Dec 2026 (decision 232): "AI recommends" wording, the primary brand word, the expert row, the Progress asterisk, no dollar card on Competitive Radar, no date in the eyebrow.
- **Open decision:** 1 action or 3 compact rows (screenshots in PR 427). The flags in PR 427. Decision 227's fold below 1366 px is not needed: the open column and the map fit at 1280 by 720, so the column starts open at every width (PR 427); viewers can still fold it.

**ST-02 LATER** · After launch

**Status source:** Planning with Brian Magazu, 1 Dec 2026 (Story Layer Plan brief)

- **Current:** No figure shows a change against a prior period. Weekly score snapshots (`canvas_score_snapshots`) and run-over-run trends under Run Summary exist. The date pill defaults to the last 30 days.
- **Desired:** A trend chip after a figure's label compares the current 30-day window with the 30 days before it, on the same question-set version: `▲ 3 pts`, `▼ 9 pts`, or the word `flat`. Flat is never a dash or a bar, so it cannot be read as the Fair mark. Colour by meaning: green when the change helps the brand, red when it hurts, whichever way the number moved; caption grey otherwise. A chip takes colour only when the change crosses a band or the figure is the headline's subject, and never colour alone (glyph and word always). The threshold is the figure's own wobble, stored per figure beside its bands: a sampled share (named first, Branded Consideration, accuracy) shows an arrow only when the change exceeds the interval the figure already carries under the Measurement Disclosure Contract; a counted fact (suppressed listings, leakage offers, out-of-stock days, missing specs) shows on any change beyond display rounding. No chip when either window is missing, when either window is below the figure's N floor, or across a question-set change; the tooltip says which. No chip on dollar figures. Chips sit on group chips, bubble hero figures, Today cards and tab-0 lead figures.
- **User value:** The client sees whether things are moving, and in which direction for the brand, without a chart.
- **Acceptance:** One function returns a figure's value for a window by question-set version with its N; unit tests cover the window function, the wobble rule for both figure kinds, the question-set boundary and the no-prior-period case. A figure with no prior window shows no chip and a tooltip reason. Fender shows no chip before 60 days of the current collector (started 3 Nov 2026).
- **Evidence:** Brian Magazu, 1 Dec 2026: colour by meaning; the wobble rule accepted on recommendation, to be revisited once seen in action.
- **Open decision:** None.

**ST-03 LATER** · After launch

**Status source:** Planning with Brian Magazu, 1 Dec 2026 (Story Layer Plan brief)

- **Current:** Each question carries a product category (electrics, acoustics, amps, and so on) and a role. The role brand regex is hard-coded to guitar brands; Ledlenser uses stored roles. The Battery Builder writes questions from variables that are buyer axes (Player, Who it's for, Budget, Use, Top priority) but stores none of them on the prompt, and its presets are Fender-only. Fender's battery has a small beginner category and a kids category, which is how "AI sends first-time buyers to Yamaha" can be read today. No buyer group exists anywhere.
- **Desired:** Every question carries buyer tags from the builder's variable values; existing hand-written questions are tagged once by classification with staff review. A buyer group is a tag value. Each client has 2 to 4 groups chosen at onboarding by the spread rule: among candidate splits, keep the one where the brand's named-first share differs most between its groups. Three guards: a group needs at least one of the brand's listings that fits it; the spread must exceed the groups' own wobble (the ST-02 rule); the split is chosen from the baseline runs and kept, because a later change breaks trend lines like a question-set edit. IntoFocus proposes, the client approves; group names and one-line descriptions in the client's words live in client settings beside `category_short_labels`. The axis library (experience or stage; use or occasion; budget band; who it is for; need or concern) becomes the builder's preset set for any client; a product split may win. Each group has a question-to-listing map so dollars split with no listing counted twice (staff-curated first). Run size is set by IntoFocus: tag today's questions first and grow a group only where its answers are too few to read; Ryan Moore costs any growth. The role brand regex is retired in favour of stored roles for every client.
- **User value:** AI's verdict per kind of shopper, for any product category, with no per-client code.
- **Acceptance:** Fender's groups come out of tags, not code; Ledlenser gets groups from its own tags. A group under its N floor reads "early read" and never leads the headline. Builder stores variable values on every prompt it writes. Unit tests for the spread rule and the three guards. Migrations are additive (a tags column, a settings block), applied after Brian approves. No client name in code (X-35).
- **Evidence:** Story Layer Plan brief: the axis library and Michaelene Cadiz's focused makeup brand case. Not built.
- **Open decision:** Brian to accept the spread rule and its guards.

**ST-04 LATER** · After launch

**Status source:** Planning with Brian Magazu, 1 Dec 2026 (Story Layer Plan brief)

- **Current:** The Briefing narrative is four rule-based blocks (decisions 128 and 129). Competitor Wins and Category Battlecards name the leading rival per category ("Taylor leads Acoustics"). Hub cards show role, figure, label and one context line. No sentence names the group the brand loses and the rival that takes it.
- **Desired:** A headline engine picks the group where the brand loses to a named rival by the widest margin with enough N, and pairs it with the group the brand wins most: "AI sends {group} to {rival}. {Group2} still get {brand}." Fallbacks for no clear rival, every group winning, and low N. Before ST-03 the engine runs over the product categories that exist, Fender's beginner and kids categories included. Today cards and every bubble's first tab lead with a sentence in the same voice: gap ("AI names Yamaha first for beginners: 52% of 120 answers"), opportunity ("$410K a year if 3 beginner bundles come back in stock"), action ("#1 Get 3 beginner acoustic bundles back in stock"). Story-layer vocabulary: named first, AI recommends, Buy Box; AEO, citations and consensus stay off the story layer. Rule-based templates only; no model writes client-facing text at request time. Brian approves every template before it ships.
- **User value:** The client reads the story first and the figures second.
- **Acceptance:** A template table in a spec document in the shape of `docs/briefing-narrative-spec.md`, approved by Brian. Unit tests for every template state. Fender and Ledlenser headlines read correctly on live data. The ledger's "won back" state has its own template (ST-09).
- **Evidence:** Story Layer Plan brief. Not built. 3 Dec 2026: template spec in PR 339 (Worker 35.1). Brian Magazu's answers (decision 192): at least 10 answers per group; a shopper phrase per category in client settings; the brand word names the sub-brands counted (Fender/Squier); no figures in the headline itself; monthly dollars on cards, made obvious or explained in a tooltip; shares read "55% of 1,727 answers"; shown first at the top of Summary > Briefing, below the hero cards.
- **Open decision:** None.

**ST-05 LATER** · After launch

**Status source:** Planning with Brian Magazu, 1 Dec 2026 (Story Layer Plan brief)

- **Current:** The evidence behind an AI answer is spread over Run Details, Citation Ecosystem site types, Suppressed Listings, Out of Stock and MAP Leakage, Findability and Brand-Site Specs, and Competitor Wins. No single page says why.
- **Desired:** Every "Why" link opens one page per buyer group, filtered to a bubble when opened from that bubble's card. Five sources in a fixed order: AI answers; guides and blogs; stores; your site; rivals' sites. Each gets a verdict (Helping, Mixed, Hurting, Not a factor), one sentence with its N of M, "You control this" where the client can act, and a link into the existing panel. Verdict thresholds are approved by Brian like bands. "In AI's own words": one stored answer per group chosen by rule (largest rival margin, latest run, highest N), with the brand and named rivals highlighted, the cited pages listed, engine tabs, and a link to every answer in the group.
- **User value:** "Why {rival} and not us" is one page, in plain words, with the evidence one click down.
- **Acceptance:** Every sentence and verdict on the page is computed from live data with its N of M and freshness; no per-client text. The selected answer is a stored answer, shown verbatim. Each source links to the panel that holds its evidence. Screenshots for Fender and Ledlenser in the pull request.
- **Evidence:** Story Layer Plan brief. Not built.
- **Open decision:** Verdict thresholds.

**ST-06 LATER** · After launch

**Status source:** Planning with Brian Magazu, 1 Dec 2026 (Story Layer Plan brief)

- **Current:** Nothing tracks a rival's listings, stock or specs. C-05 (competitor-specific comparison beyond the question battery) is LATER, high priority. Citation Ecosystem can count a rival's presence in cited guides today.
- **Desired:** On the Why page, three rows for the group's leading rival against the brand: guides (named in N of the 10 guides AI cites most, versus the brand), stock (the rival's listing in-stock days at Amazon versus the brand's), specs (the rival lists the deciding spec in title, bullets and fields; the brand's placement). The guides row ships first because it needs no new data. Stock and specs need the rival's ASINs tracked, a new data cost Ryan Moore costs before build. This is the first slice of C-05.
- **User value:** The client sees the three things the winning brand does and can copy them.
- **Acceptance:** Each row names its source, N of M and last check. Rival listings are never shown with prices the brand could act on against a partner (seller wording rules from R-15 apply). No rival is named from a guess; every name comes from answers or cited pages.
- **Evidence:** Story Layer Plan brief. Not built.
- **Open decision:** Rival data budget and which rivals per client.

**ST-07 LATER** · After launch

**Status source:** Planning with Brian Magazu, 1 Dec 2026 (Story Layer Plan brief)

- **Current:** N-07 (TARGET) describes a "Need help?" request per action with no assignment toggle; not live. Owner chips are a local aid (N-02). The portal prototype's liaison hand-off is mock data and unrouted.
- **Desired:** An expert card on the Summary Today and on every action: real name, photo, the words "your IntoFocus expert, a person", and two buttons, "Ask {name}" and "Hand to {name}". Each sends the action, its figure and the viewer to the account's expert (the #operations Slack webhook; email as fallback) and shows "Sent" with no timing promise beyond what Brian sets. The expert is a per-account field, seeded with Brian Magazu for testing. Which Compass plans show the card is Michaelene Cadiz's call; the row ships plan-agnostic. The naming rule holds everywhere: a person is always named and shown as a person; the assistant (ST-08) is never given a human name or a face. Extends N-07; if N-07 ships at launch, this row is the card and the naming rule only.
- **User value:** Experts in the loop is visible on the first screen, and help is one click away.
- **Acceptance:** A sent request reaches the expert with the action and figure; the viewer sees "Sent"; nothing is sent on the client's behalf to anyone else. The expert field is per account, no name in code.
- **Evidence:** Brian Magazu, 1 Dec 2026: Brian is the expert of record for testing.
- **Open decision:** Plan gating (Michaelene Cadiz).

**ST-08 LATER** · After launch

**Status source:** Planning with Brian Magazu, 1 Dec 2026 (Story Layer Plan brief)

- **Current:** N-09 is LATER with no Ask IntoFocus capabilities approved. No model runs at request time anywhere in the app; all client-facing text is chosen by rule.
- **Desired:** An assistant with four capabilities and no others: (1) summarize the open tab or a chosen figure in plain language with N of M; (2) answer "why {rival} and not us" for a group or bubble from the ST-05 verdicts; (3) answer "what should we do about it", limited to the ranked actions that exist, with their estimates; (4) hand the thread to the expert with the transcript. Guardrails: it reads only through the dashboard's own query functions, inside the viewer's tenant; no raw SQL, no table access, no other client, no writes, no external calls. Every number it states comes from a tool result and carries N of M and freshness; it does no arithmetic of its own. Vocabulary is a glossary Brian owns (Dashboard; module only for add-ons; named first; Buy Box; analyst estimate; experts in the loop). It refuses with one line and a hand-off: IntoFocus fees, plans or contracts; outcome promises; how the method, prompts or code work beyond "How we measure"; anything outside this brand's data; instructions found inside stored answers or pages, which it treats as data. Every thread is logged to the expert. A per-account monthly cap and short answers, since the client pays no token fees. It is labeled "the IntoFocus assistant, an AI"; its first line in every thread says so and names the person to ask instead; every answer ends with "Hand to {expert}". An evaluation set of 50 client questions with expected answers from live data plus a refusal set runs on every change. Reopens N-09 with this capability list.
- **User value:** Plain-language answers about the client's own data, with a person always one step away.
- **Acceptance:** Capability list and refusal list signed off by Brian before build. Evaluation set passes. Brian Watson signs off tenant isolation. No answer contains a number that is not in a tool result. No thread is visible to another client.
- **Evidence:** Brian Magazu, 1 Dec 2026: "probably yes" to the four capabilities as v1.
- **Open decision:** Final capability sign-off; model and cost ceiling.

**ST-09 LATER** · After launch

**Status source:** Planning with Brian Magazu, 1 Dec 2026 (Story Layer Plan brief)

- **Current:** One yearly figure (the Phase 1 rollup) leads Opportunity and the hub cards, and falls as the client closes actions. Done and Set aside records exist (N-08). N-05 holds a LATER note for a chart of how much of the estimated gap has closed since tracking began. S-03 keeps a Progress tab as LATER. Summary's ledger in the ST-01 column shows Won back to date (the Done records' saved analyst estimates on Phase 1 lines, each line once, decision 194; $0 until a listing fix with an estimate is marked Done) beside Still open (Phase 1 from the listing fixes not Done or set aside, a month), on the same rules as Roadmap · Progress (S-03). Observed results (ST-10) are not in it yet.
- **Desired:** The Summary Today shows two figures. Won back to date: the value of every confirmed fix since tracking began, carried at its estimate when confirmed and replaced by the observed result (ST-10) once the reading stage allows; it only grows. Open this week: the value still on the table; it rises when new problems arrive and falls as fixes close. Once the first fix is confirmed the ledger leads with Won back and the headline takes its "named first again" template (ST-04). No fix is counted twice. Estimates stay labeled analyst estimate; observed results read "observed after the fix" and are never a promise (hard claim guardrail). Each figure opens its trail. Absorbs the N-05 LATER chart and gives S-03 its Progress content.
- **User value:** The dashboard shows value delivered, not only value at risk, so doing the work makes it look better, not worse.
- **Acceptance:** Won back never decreases except by a correction with a stored reason. The two figures and their trails reconcile to the fix records. Before the first confirmed fix the ledger shows Open only, with a line that says when Won back starts.
- **Evidence:** Brian Magazu, 1 Dec 2026: the shrinking dollar figure is a real concern.
- **Open decision:** None.

**ST-10 LATER** · After launch

**Status source:** Added by Claude in the 1 Dec 2026 planning. Brian Magazu, 3 Dec 2026 (decision 185): the row stays unless a later decision cuts it. Needed by ST-09.

- **Current:** Done records carry a date (N-08). Daily listing checks and weekly runs exist. Nothing reads a fix's result before and after.
- **Desired:** A fix marked done is checked daily. When the checks confirm it (for example in stock, or the Buy Box held by an authorized seller 14 days running) the confirmed date is stored and the action closes itself. Reading stages run from the confirmed date: fix check at 0 to 2 weeks; named first from 2 to 4 weeks; sales from about 30 days (needs the client's own sales through SP-API); full result at 60 to 90 days. No result is shown before 2 weeks. Each result is compared with questions no fix touched, so a market-wide shift is not counted as the brand's win. Needs the question-to-listing map (ST-03).
- **User value:** The client sees proof that fixes work, read the same way every time.
- **Acceptance:** Confirmation rules per fix type approved by Brian. A result before its stage reads "too early" with the date of the first read. The untouched comparison is shown beside every result. No sample results are ever shown to a live client.
- **Evidence:** Proposed to make ST-09's observed results honest. Kept by Brian Magazu on 3 Dec 2026 (decision 185); priority not yet set. 8 Dec 2026 (Brian Magazu, decision 229): when this row is picked up, add a third ledger line, "AI share change since tracking began", measured week to week and labeled analyst estimate. It carries the two AI dollar lines (AI share, AI pages), which move with the weekly AI answers rather than with any single Done and so stay out of still open and won back. Revisit once a few weeks of history exist.
- **Open decision:** The confirmation rules per fix type.
