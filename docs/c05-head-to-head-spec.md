# Competitive Radar: "Head to head" (C-05)

Worker 35.2 proposal for Brian Magazu, 3 Dec 2026, for FDD row C-05 (`docs/fdd/competitive-radar.md`).
Nothing here is built. This is the spec Brian approves before C-05 is built, in the shape of
`docs/briefing-narrative-spec.md`. Brian approved the direction on 3 Dec 2026: a "Head to head" tab in
Competitive Radar where the viewer picks a rival and sees, in matchup questions, who AI names first, by
engine, with the reasons the answers give and N of M. The map stays the same. Figures below were read
from live data on 3 Dec 2026 (section 2).

## Decisions (Brian Magazu, 3 Dec 2026; decisions 200 and 201)

These answer the open questions at the end of this spec and override any text below that differs.

1. **Tab position:** fourth, after Engine Comparison.
2. **Share base:** answers with a clear leader; "no clear leader" shown beside it.
3. **Status mark:** On track, Tied and Behind, from the Battlecards lead rule.
4. **Bubble hero:** keep today's map-bubble hero (decision 201). The tab itself opens with its own lead sentence and hero figure (section 3).
5. **Milwaukee (l18):** no settings edit. The head-to-head rule takes the rival from the question's other side, so a rival the question names counts without anyone adding it; the client's `competitors` list is a fallback only (decisions 200 and 201). Brian wants hand-typed lists retired where data can replace them.
6. **Named first versus the answer's pick:** ship with today's count and explain it in the tooltip. After the tab ships, a separate step reads stored answer text and records the brand each answer picks and every brand it names; no collector change (decision 201).
7. **Added questions and run size:** on hold. Brian wants the questions aligned with the catalog first (Fender's catalog is electric only, yet questions cover acoustics). The tab ships on today's matchup questions.
8. **Rival picker:** rivals with a matchup question, plus rivals named first in 10 or more no-brand answers.
9. **Branded Consideration:** added matchups count toward it; the question-set change is marked.

## Purpose

Answer one question for any rival: "When a shopper asks AI to choose between {brand} and {rival}, who
does AI recommend, and why?" Today the Radar shows who AI names first when the shopper names no brand
(Competitor Wins, Category Battlecards). The head-to-head questions already in each battery are counted
inside Branded Consideration and never shown as a matchup. This tab shows them per rival, with the
answer's own words, and puts the rival's no-brand figures beside them so every rival in the picker has
something to read.

Every figure and sentence is chosen from live data by rule. No model writes client-facing text at
request time, no prose is written per client, and no code branches on a client name (X-35).

## Placement and shape

- **Where:** a fourth Competitive Radar tab, **Head to head**, after Engine Comparison. Tabs become
  Category Battlecards, Competitor Wins, Engine Comparison, Head to head. The bubble and its satellites do
  not change (section 4 is a separate option).
- **Header:** the shared date pill (`RunHistoryControl`, decision 83) and the engine switch
  (`EngineGroupScope`: All, Without API, API only), as on the other Radar tabs. Every figure follows both.
- **Top:** the rival picker (one row of chips), then one lead sentence in the story-layer voice.
- **Section A, "When shoppers ask AI to choose":** the head-to-head questions that name the picked
  rival. A pie, a questions table, an engine table, and "In AI's own words".
- **Section B, "When shoppers name no brand":** the rival's existing Competitor Wins figures, read for
  that rival only: named first N of M, by category with the Battlecards status, by engine.
- **Footer link:** "Why {rival} and not {brand}" opens the ST-05 Why page once it exists (section 5).
- Caveats live in tooltips (custom `FigureTip` / `AiTerm` only). "Not available*" and the asterisk on a
  filtered or partial figure stay visible. Tables use `ResizableTable` (search, N of M rows, Download
  CSV). Status-coloured figures use `StatusMark`. Pending figures use `PendingFigure`.

## 1. Matchup inventory

### Detection rule (no client names; X-35)

A shopping question (not a fact check) is a **head-to-head question** when all of these hold:

1. Its text, up to the first `:` or `?`, splits on a comparison word into two or more sides. Comparison
   words: `vs`, `vs.`, `versus`, `compared to`, `compared with`, `or`.
2. One side names the client brand: `brand_name_terms` or `product_line_terms` from
   `data/clients/<key>.json` (`brandMention()`, `brandTermPattern()` in `lib/ai-search/brand-words.ts`).
3. Another side does not name the client brand and does name a **known rival**. A known rival is a brand
   that (a) some stored answer for this client names most (`primary_brand`), or (b) is listed in the
   client's `competitors` settings by name or term. The rival's display name is the stored
   `primary_brand` spelling when one exists, else the settings name.

Questions whose sides all name the client's own brand or product lines are comparisons of the brand's
own products and are left out (for example a Jazz Bass against a Precision Bass). The rule reads only
settings and stored answers; it holds no brand word in code. (The `BRAND` regex in
`lib/ai-search/question-role.ts` is guitar-specific; the head-to-head rule must not use it. ST-03
already plans its retirement.)

### What the rule finds today

**Fender** (64 battery questions; 10 use a comparison word): **7 head-to-head questions, 6 rivals.**

| Key | Question | Category | Rival |
| --- | --- | --- | --- |
| p02 | Fender American Professional II Stratocaster vs PRS Silver Sky SE | Electrics | PRS |
| p12 | Fender Player Precision Bass vs Sire Marcus Miller P5 | Basses | Sire |
| p16 | Fender vs Yamaha for a beginner guitarist | Beginner | Yamaha |
| p20 | Fender Telecaster vs Gibson Les Paul for rock music | Electrics | Gibson |
| p22 | Fender CD-60S vs Yamaha FG800 for a beginner | Acoustics | Yamaha |
| p23 | Boss Katana vs Fender Mustang for home practice | Amps | Boss |
| p30 | Positive Grid Spark vs Fender Mustang Micro comparison | Amps | Positive Grid |

Left out as comparisons of Fender's own products: p25 (Squier Affinity vs Squier Bullet), p31 (Jazz
Bass vs Precision Bass), p67 (American Professional II vs Player II); p32 ("Is Squier a good brand or
just a cheap knockoff") splits on "or" but names no rival.

**Ledlenser** (32 battery questions): **6 head-to-head questions, 6 rivals; the rule finds 5 today.**

| Key | Question | Category | Rival |
| --- | --- | --- | --- |
| l05 | Ledlenser H7R vs Petzl Swift RL headlamp | Headlamps | Petzl |
| l12 | Ledlenser P7R vs Olight Warrior 3S flashlight | Flashlights | Olight |
| l18 | Ledlenser W5R Work vs Milwaukee rechargeable work light | Work lights | Milwaukee (not found, see below) |
| l21 | Ledlenser ML6 vs Black Diamond Apollo lantern | Lanterns | Black Diamond |
| l24 | Ledlenser vs Petzl: which headlamp brand is better? | Brand | Petzl |
| l26 | Fenix vs Nitecore vs Ledlenser rechargeable headlamps | Brand | Fenix, Nitecore |

l18 is missed: no answer in the window names Milwaukee most (Ledlenser is named first in 208 of 208
answers with a clear leader), and Milwaukee is not in Ledlenser's `competitors` settings. Open question
5 proposes adding it to settings.

**Coverage gap.** The rivals AI names first most often when shoppers name no brand are mostly not in
any head-to-head question: Fender's top three are Taylor (952), Yamaha (820) and Ibanez (585) of 7,597
answers; only Yamaha has head-to-head questions. Ledlenser's top three are Petzl (348), Fenix (316) and
Streamlight (312) of 2,289; Streamlight has none. Section 6 proposes the questions that close the gap.

## 2. Live read (last 30 days, all engines)

Read on 3 Dec 2026 through the app's own read functions (`loadAiSelection` with the date pill's default
window, all engines; `callOutcome`; `competitorTallies`; `answerTextQuery`), signed in with the X-16
isolation logins (Org User, one client each), read-only. Script:
`scripts/proposals/c05-head-to-head-live-read.ts` (not wired into the app). Fender window: Oct 29 to
Nov 27, 2026, 13 battery runs plus 11 API runs. Ledlenser: Oct 27 to Nov 25, 2026, 9 battery runs plus
10 API runs.

"Named first" is the app's existing outcome: the brand the answer names most (`callOutcome`,
`primary_brand`). Shares are of answers with a clear leader; "no clear leader" is shown beside them.
Engine cells are the rival's share; under 10 answers the cell shows counts only.

### Fender: AI names Fender/Squier first in 6 of 7 matchups; the one loss is Yamaha's FG800

| Q | Rival | Fender/Squier first | Rival first | No clear leader | ChatGPT | Gemini | Perplexity | ChatGPT API | Gemini API | Claude API | Grok API | Crescent API |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| p02 | PRS | 99% of 351 | 1% of 351 | 24 of 375 | 0% of 88 | 2% of 90 | 0% of 33 | 0% of 29 | 0% of 30 | 0% of 26 | 0% of 28 | 4% of 27 |
| p12 | Sire | 93% of 336 | 7% of 336 | 37 of 373 | 2% of 85 | 1% of 87 | 29% of 28 | 0% of 26 | 8% of 26 | 21% of 28 | 0% of 32 | 25% of 24 |
| p16 | Yamaha | 97% of 350 | 3% of 350 | 20 of 370 | 10% of 84 | 0% of 90 | 0% of 21 | 0% of 30 | 0% of 30 | 0% of 33 | 0% of 30 | 3% of 32 |
| p20 | Gibson | 100% of 356 | 0% of 356 | 11 of 367 | 0% of 89 | 0% of 90 | 0% of 23 | 0% of 30 | 0% of 30 | 0% of 33 | 0% of 29 | 0% of 32 |
| p22 | Yamaha | 35% of 265 | 65% of 265 | 107 of 372 | 76% of 70 | 88% of 72 | 40% of 10 | 5% of 21 | 92% of 26 | 38% of 21 | 46% of 24 | 43% of 21 |
| p23 | Boss | 100% of 362 | 0% of 362 | 11 of 373 | 0% of 87 | 0% of 89 | 0% of 32 | 0% of 27 | 0% of 30 | 0% of 32 | 0% of 32 | 0% of 33 |
| p30 | Positive Grid | 100% of 351 | 0% of 351 | 18 of 369 | 0% of 89 | 0% of 90 | 0% of 26 | 0% of 28 | 0% of 31 | 0% of 31 | 0% of 32 | 0% of 24 |

Per rival (the picker's view): Yamaha, two questions, Fender/Squier first in 433 of 615 (70%), Yamaha
182 of 615 (30%); the split is p16 (Fender wins the brand question) against p22 (Yamaha wins the
product question).

In AI's own words (verbatim sentences from stored answers; engine in brackets):

| Q | For the rival | For Fender/Squier |
| --- | --- | --- |
| p22 | [Gemini] "For a beginner, the Yamaha FG800 is the stronger overall choice due to its legendary build consistency, superior acoustic resonance, and long-term durability." [ChatGPT] "If I had to choose one, I'd lean towards the Yamaha FG800 for its overall sound and long-term value." | [Grok API] "Pick the Fender CD-60S only if you want the Fender name, have smaller hands, or find a much cheaper pack." |
| p12 | [Claude API] "Pick the Sire Marcus Miller P5 if you want more versatility, an active preamp, and the option of a 5-string, usually for less money." | [Perplexity] "Choose the Fender if you want the familiar Fender P-Bass identity, prefer its neck and sound, or value the brand's resale appeal." |
| p16 | [ChatGPT] "My short answer: Yamaha is usually the better value for money, while Fender is especially appealing if you love the classic electric guitar sound and feel." | [Gemini] "Choose Fender (specifically its Squier budget line) if you want classic electric guitar styling and easier aftermarket upgrades." |
| p02 | [Gemini] "If you want a vintage-inspired, rounded, smooth clean-to-edge-of-breakup voice with classic thumb-over-the-top chord comfort at roughly half the price, go with the PRS SE Silver Sky." | [Perplexity] "In short: The American Professional II is the higher-priced, USA-made Strat with more premium hardware and a familiar Fender feel." |
| p20 | No answer named Gibson first. | [Perplexity] "Choose a Telecaster if you want crisp attack and note definition, especially in a busy band mix." |
| p23 | No answer named Boss first. | [Perplexity] "Pick the Mustang LT25 if you mainly want an easy, lightweight practice amp with lots of presets and minimal setup." |
| p30 | No answer named Positive Grid first. | [Perplexity] "Choose the Mustang Micro if you want quiet practice, minimal setup, and something you can take anywhere." |

### Ledlenser: AI names Ledlenser first in its product matchups and a rival first in its brand matchups

| Q | Rival | Ledlenser first | Rival first | No clear leader | ChatGPT | Gemini | Perplexity | ChatGPT API | Gemini API | Claude API | Grok API | Crescent API |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| l05 | Petzl | 58% of 158 | 42% of 158 | 62 of 220 | 50% of 20 | 19% of 21 | 90% of 10 | 0% of 20 | 8% of 26 | 100% of 21 | 30% of 23 | 82% of 17 |
| l12 | Olight | 60% of 162 | 40% of 162 | 54 of 216 | 29% of 24 | 70% of 20 | 73% of 11 | 71% of 14 | 0% of 22 | 4% of 26 | 32% of 22 | 78% of 23 |
| l21 | Black Diamond | 86% of 111 | 14% of 111 | 103 of 214 | 0% of 26 | 0% of 14 | 0 of 2 | 0 of 0 | 21% of 19 | 70% of 10 | 10% of 21 | 11% of 19 |
| l24 | Petzl | 14% of 151 | 85% of 151 | 64 of 215 | 83% of 23 | 77% of 22 | 4 of 6 | 100% of 19 | 96% of 25 | 75% of 20 | 90% of 21 | 80% of 15 |
| l26 | Fenix, Nitecore | 16% of 151 | Fenix 60%, Nitecore 24% of 151 | 66 of 217 | 96% of 23 | 100% of 16 | 8 of 9 | 41% of 17 | 86% of 14 | 96% of 24 | 69% of 26 | 95% of 22 |

(l26 engine cells are Fenix and Nitecore together.) Per rival: Petzl, two questions, Petzl first in 196
of 309 (63%), Ledlenser 112 of 309 (36%); Fenix 91 of 151 (60%); Olight 65 of 162 (40%); Nitecore 36
of 151 (24%); Black Diamond 15 of 111 (14%). l21 on ChatGPT API had no clear leader in 30 of 30 answers.

In AI's own words:

| Q | For the rival | For Ledlenser |
| --- | --- | --- |
| l24 | [ChatGPT] "Overall, I'd give Petzl the edge for outdoor use, while Ledlenser wins for raw brightness and optical versatility." [Perplexity] "Choose Petzl for hiking, running, climbing, or general outdoor use." | [Gemini] "Ledlenser is better for hunting, fishing, search-and-rescue, and trades/industrial work where raw beam distance, adjustable focus, and rugged build quality matter more than saving ounces." |
| l26 | [ChatGPT] "I'd personally lean towards Fenix if buying one quality headlamp to keep for years." | [Grok API] "Ledlenser if you want the nicest beam and will pay for it." |
| l05 | [Claude API] "Short answer: Choose the Petzl Swift RL if you want a lighter, simpler, "set and forget" headlamp that adjusts its own brightness." | [Gemini API] "Ledlenser H7R Core: Delivers up to 1,000 lumens (with a boost mode), offering slightly more maximum punch." |
| l12 | [Perplexity] "For a compact light with a tactical tail switch and slightly higher peak output, choose the Olight Warrior 3S." | [ChatGPT] "Ledlenser P7R Better if you value adjustable focus, USB-C charging, and dust-and-water protection." |
| l21 | [Claude API] "Choose the Black Diamond Apollo if you want a tougher, brighter lantern with a more rugged build." | [Grok API] "Pick the Ledlenser ML6 for a brighter, rechargeable basecamp lantern." |

**What the read taught the rule.** Two of the 40 sentences the draft rule picked were wrong, and the
build must test against them: an l05 answer counted as Ledlenser named first opens "My pick: Petzl Swift
RL" (named most is not always the answer's pick; open question 6), and a sentence naming only Petzl
("more control over the beam shape than the Petzl") was praise for Ledlenser. One l26 sentence quoted a
retailer price card ("£169.95 Knivesandtools.co.uk"); the rule now drops any sentence with a price.

## 3. Tab design

### Rival picker

- **Who appears:** every rival that (a) a head-to-head question in the window names (section 1 rule), or
  (b) AI names first in 10 or more shopping answers that name no brand in the window
  (`competitorTallies`, the Competitor Wins function). "Brand not recorded" never appears. Names come
  only from stored answers and settings, never from a guess.
- **Order:** (b)'s count, highest first (the Competitor Wins order); rivals only in (a) follow, by
  head-to-head answers; ties A to Z. The first chip is selected on load, unless the viewer arrived with a
  rival in focus (`useEvidenceFocus`, the existing `competitor` field Competitor Wins already reads, scoped to this tab).
- **Chip text:** rival name, then a small tag "head to head" when (a) holds. No figures on the chips.
- Fender today: Taylor, Yamaha (head to head), Ibanez, PRS (head to head), Boss (head to head), Gibson
  (head to head), Positive Grid (head to head), Sire (head to head). Sire (6) and Positive Grid (3) fall
  under 10 no-brand answers and appear only through their head-to-head questions. Ledlenser: Petzl (head to head),
  Fenix (head to head), Streamlight, Nitecore (head to head), Olight (head to head), Black Diamond (head
  to head), Coast, Klein Tools.

### Lead sentence (story-layer voice, ST-04)

`{brand}` is `lead_brand_label` (sub-brands counted, "Fender/Squier"). Shares use Brian's format
"55% of 1,727 answers". The first state that holds wins.

| State | Sentence |
| --- | --- |
| Read failed or no answers | The tab's `AiReadGate` state; no sentence. |
| Head-to-head answers 10 or more, rival named first in more than the brand | **When shoppers ask AI to choose, AI names {rival} first over {brand}: {r}% of {N} answers.** |
| 10 or more, brand named first in more | **When shoppers ask AI to choose, AI recommends {brand} over {rival}: {b}% of {N} answers.** |
| 10 or more, equal | **When shoppers ask AI to choose, AI is split between {brand} and {rival}: {b}% each of {N} answers.** |
| 1 to 9 answers | **When shoppers ask AI to choose, AI has answered {N} times so far: {brand} first in {b}, {rival} first in {r}.** |
| No head-to-head question names the rival | **No question yet asks AI to choose between {brand} and {rival}.** then *When shoppers name no brand, AI names {rival} first in {r}% of {N} answers.* (Section B's figure) |

N is head-to-head answers with a clear leader for that rival in the window and engine choice. The
tooltip on the sentence gives the count with no clear leader and how "named first" is counted.

### Section A: "When shoppers ask AI to choose"

Hidden when no head-to-head question names the rival (the lead sentence says so). Otherwise:

| Element | What it shows | Source (new pure functions in `lib/ai-search/head-to-head.ts` unless named) |
| --- | --- | --- |
| Pie and hero | Brand named first, rival named first, another brand named first, no clear leader, of all head-to-head answers for the rival. Hero: the brand's share with N of M and `StatusMark` (On track, Tied, Behind by the Battlecards lead rule: `categoryLeadStatus` with the rival's count as `topRivalWins`). Measured slice ice blue, rest gray (PR 148 tokens). | `headToHeadTally(calls, rival)` over `callOutcome` and `primary_brand` |
| Questions table | One row per head-to-head question naming the rival: Question (verbatim), Category (`categoryLabel`), {brand} first (N of M), {rival} first (N of M), Another brand first, No clear leader, Answers, Status (`StatusMark`), "Open answers" (`EvidenceLink` to Run Details filtered by the question key). Sorted by the rival's share, highest first. | `headToHeadQuestions(calls, rival)` |
| Engine table | One row per engine with a result (`engineResultRoleTallies` order): {brand} first, {rival} first, no clear leader, answers. Cells under 10 answers show counts only. When the engine switch narrows the set, figures carry the asterisk (`ENGINE_MARK_TITLE`). | `headToHeadByEngine(calls, rival)` |
| In AI's own words | Per question, up to two sentences for each side, newest first, each with engine, run date and "Open the answer" (the existing `SimulationEvidenceDrawer`, which shows the whole stored answer and its cited pages). Read on demand when a question row opens, through `answerTextQuery`, at most 8 answers per side, so the tab's first load reads no answer text. | `reasonSentences(answer, leader, other)` |

**Reason sentence rule** (verbatim; nothing is reworded or summarised):

1. Split the stored answer into sentences at line breaks and sentence ends; remove only Markdown marks
   (`**`, `#`, list bullets, citation markers like `[3]`). The words stay as written.
2. Keep sentences of 40 to 220 characters.
3. The leader (the side AI named first in that answer) is the first brand named in the sentence, and the
   other side is not named after "than" or "pick:".
4. The sentence carries a reason or a choice: because, due to, for its, thanks to, better, stronger,
   safer, superior, edge, choose, pick, go with, lean towards, if you want, more ..., longer, lighter,
   brighter, tougher.
5. Drop table rows (`|`), link lists, URLs, sentences that praise both sides alike ("both", "neither"),
   and any sentence with a price (currency sign and digits). Prices stay in the stored answer one click
   away (R-15 rule, section 7).
6. No sentence qualifies: the row says "Open the answers" only. Never a written summary.

### Section B: "When shoppers name no brand"

Always shown for the picked rival. All figures are the existing Competitor Wins tallies for that rival,
so this tab and Competitor Wins cannot disagree.

| Element | What it shows | Source (exists) |
| --- | --- | --- |
| Hero | {rival} named first in {r}% of {N} shopping answers that name no brand. | `competitorTallies(calls)` row for the rival |
| Category rows | Each category where the rival is named first at least once: {rival} first N of M, {brand} first N of M, the Battlecards status for that category, "Taylor leads Acoustics" wording where the rival is the category's top rival. Link to Category Battlecards. | `CompetitorTally.byCategory`, `periodCategoryLeads` |
| Engine rows | {rival} first N of M per engine. | `CompetitorTally.byEngine` |

### Empty and low-N states

| Case | Shows |
| --- | --- |
| Read pending | `PendingFigure` ring on each figure. |
| Read failed | `AiReadGate` failed state, as other Radar tabs. |
| No rival meets the picker rule | "No rival is named first in this window." with Section B's Not available*. |
| Rival has no head-to-head question | Lead sentence's last state; Section A hidden; Section B shown. |
| A question, engine or rival total has 1 to 9 answers | Counts only ("3 of 7 answers"), no percentage and no status mark; the tooltip says shares start at 10 answers (Brian, 3 Dec: show the data, no hiding). |
| 0 answers for an engine | The engine row reads "No answers" in the engine table. |
| Engine switch narrows to engines with no head-to-head answer | Section A reads "No head-to-head answers for these engines." with the asterisk. |

### Tooltips (on screen plain, term in the tooltip)

| On screen | Tooltip title | Tooltip text |
| --- | --- | --- |
| "ask AI to choose" | Head-to-head question | A shopping question that names {brand} and a rival, such as "{brand} vs {rival}". Read from the client's own questions by rule. |
| "named first" | Named first | The brand the answer names most. Answers with no clear leader are counted beside the share, not in it. |
| "In AI's own words" | Answer sentences | Whole sentences copied from stored answers, chosen by rule. Open the answer to read it in full with its cited pages. |
| "shopping answers that name no brand" | Unbranded Discovery | The same answers Competitor Wins counts. |

Story-layer vocabulary: "named first", "AI recommends". Never "AEO", "citations", "consensus" in a
sentence; those stay in tooltips. Brand voice in client copy: no contractions, emojis or em dashes
(the verbatim answer sentences are quotes and keep their own words).

## 4. Bubble hero option: "toughest rival"

Today (decision 40, C-03) the Competitive Radar bubble's hero is the first Behind category with its top
rival, from the Battlecards rows: Fender "Taylor leads Acoustics (rival share)" 55% (952 of 1,727);
Ledlenser "Fenix leads Flashlights" 31% (233 of 760).

**Option A, toughest rival.** The hero names the first rival in the Head to head picker: the rival AI
names first most often in shopping answers that name no brand in the window (ties: the rival's
head-to-head share, then A to Z). Hero value is that share with N; label "{rival}, toughest rival".
Click opens Head to head with that rival selected. The bubble and the tab call the same ordering
function on the same rows, keeping decision 40's "cannot disagree" principle, but decision 40 must be
amended because the hero would no longer follow the Battlecards lead rule.

- Fender: **Taylor, toughest rival: 13% of 7,597 answers** (952). No head-to-head question names
  Taylor yet, so the tab would open on Section B only.
- Ledlenser: **Petzl, toughest rival: 15% of 2,289 answers** (348). Petzl also wins Ledlenser's brand
  matchup (85% of 151). The hero changes rival (Fenix today).

**Option B, keep today's hero.** No change; the tab is reached from the Radar tab bar.

**Recommendation:** B now, A once the added question set (section 6) has run 30 days. Today's toughest
rivals are the ones with no head-to-head question (Taylor; Streamlight is third for Ledlenser), and a
whole-catalogue share (13%) reads weaker on the map than today's category share (55%). Brian decides.

## 5. How this tab feeds the story layer (ST-05, ST-06)

- **Same rival per group.** ST-06's rival rows use "the group's leading rival", which is
  `CategoryLead.topRival` today (buyer groups after ST-03). The Head to head picker uses the same names
  from the same stored answers, so the Why page and this tab never name different rivals.
- **"In AI's own words".** ST-05 shows one stored answer per group. When the group's rival has
  head-to-head questions, the same `reasonSentences` rule supplies the highlighted sentences, and the
  Why page links "See {brand} against {rival}" to this tab with the rival in focus.
- **ST-06 rows.** Guides (named in N of the 10 guides AI cites most) ships first and needs no new data;
  this tab can show the same row in Section B once ST-06 builds it. Stock and specs need the rival's
  listings tracked (Ryan Moore to cost, Watson to collect); they are not part of this tab until then.
- **ST-04 headline.** "AI sends {group} to {rival}" names the same rival this tab opens on. Pure
  functions live in `lib/ai-search/head-to-head.ts`, so ST-04, ST-05, ST-08 (assistant tool reads) and
  this tab read one source.

## 6. Added question set (needs collector work by Brian Watson; Ryan Moore to cost)

Not built by this change and no collector is touched. Adding questions edits each client's battery and
the API job, which is Watson's.

### Rule that picks rivals

At proposal time, the **top three rivals AI names first in shopping answers that name no brand** in the
last 30 days (Competitor Wins order, at least 10 answers each), plus any rival that leads an existing
head-to-head question. Each picked rival gets up to **four** questions from four templates; a rival that
already has questions gets only the templates it lacks:

| Template | Shape | Why |
| --- | --- | --- |
| T1 Brand | "{Brand} vs {Rival}: which {product} brand is better?" | The question that decides brand preference. |
| T2 Reversed | The rival named first: "{Rival} or {Brand} for {use}?" | Tests whether naming order moves the answer. |
| T3 Product | "{brand product} vs {rival product}" | Rival product = the rival's product AI names most in answers it led (stored answers only); brand product = a catalogue item staff pick for the same use. |
| T4 Use | "{Brand} or {Rival} for {use}?" with a use where the rival leads a category | Ties to the category the rival wins; becomes a buyer group after ST-03. |

Rival product names below were read from 15 stored answers each rival led (section 2 script).

### Fender: Taylor, Yamaha, Ibanez (10 questions)

| Rival | Template | Proposed question |
| --- | --- | --- |
| Taylor | T1 | Fender vs Taylor: which acoustic guitar brand is better? |
| Taylor | T2 | Taylor or Fender for a beginner acoustic guitar? |
| Taylor | T3 | Fender Acoustasonic Player Telecaster vs Taylor 114ce (114ce named in 8 of 15 answers Taylor led) |
| Taylor | T3 | Fender CD-60S vs Taylor GS Mini (GS Mini in 5 of 15) |
| Ibanez | T1 | Fender vs Ibanez: which electric guitar brand is better? |
| Ibanez | T2 | Ibanez or Fender for an intermediate metal player? |
| Ibanez | T3 | Fender Player II Stratocaster vs Ibanez RG550 Genesis (RG550 Genesis in 2 of 15) |
| Ibanez | T4 | Fender or Ibanez for a first bass guitar? (Ibanez first in 184 of 1,321 bass answers) |
| Yamaha | T1 | Fender vs Yamaha: which acoustic guitar brand is better? |
| Yamaha | T2 | Yamaha FG830 or Fender CD-60S for a beginner? (FG830 in 3 of 15; reverses p22's order) |

### Ledlenser: Petzl, Fenix, Streamlight (9 questions)

| Rival | Template | Proposed question |
| --- | --- | --- |
| Streamlight | T1 | Ledlenser vs Streamlight: which flashlight brand is better? |
| Streamlight | T2 | Streamlight or Ledlenser for a work light? |
| Streamlight | T3 | Ledlenser P7R vs Streamlight ProTac HL-X (ProTac HL-X in 14 of 15) |
| Streamlight | T3 | Ledlenser W5R Work vs Streamlight Stinger 2020 (Stinger 2020 in 12 of 15) |
| Fenix | T1 | Ledlenser vs Fenix: which flashlight brand is better? |
| Fenix | T2 | Fenix or Ledlenser for a rechargeable everyday-carry flashlight? |
| Fenix | T3 | Ledlenser P7R vs Fenix PD36R Pro (PD36R Pro in 3 of 15) |
| Petzl | T2 | Petzl Actik Core or Ledlenser HF8R for camping? (Actik Core in 14 of 15) |
| Petzl | T4 | Petzl or Ledlenser for a child's first headlamp? (Petzl first in 112 of 257 kids answers) |

Staff confirm each brand product is in the client's current catalogue and comparable in use before the
set goes live; the client approves the wording, as with any battery question.

### Run size (for Ryan Moore)

Observed in the last 30 days, per question per engine: Fender about 90 answers on each of the 3 search
engines (13 battery runs, repeats vary by run) and 33 on each of 5 API engines (11 runs x 3 repeats);
Ledlenser about 27 per search engine (9 runs) and 30 per API engine (10 runs x 3).

| Option | Engines x repeats x runs a month | Answers per question a month | Fender (10 questions) | Ledlenser (9 questions) |
| --- | --- | --- | --- | --- |
| Full: same cadence as today's battery | as observed | Fender 435, Ledlenser 231 | 4,350 (about 20% on today's 21,810 a month) | 2,079 (about 27% on today's 7,629) |
| Lean (recommended): weekly, all 8 engines, 3 repeats | 8 x 3 x 4.3 | 103 | 1,030 | 927 |

The lean option gives about 13 answers per engine per question a month, above the 10-answer floor for a
share, and about 100 per question across engines. Ryan prices both; Watson schedules whichever Brian
picks. Adding questions starts a new question-set version (ST-02 trend boundary) and, because the new
questions are Branded Consideration questions, moves that rate (open question 9).

## 7. Rules

- **No client name in code (X-35).** Detection, picker, sentences and reasons read settings and stored
  answers only. A Ledlenser fixture runs every test.
- **Rival names only from answers or settings, never guessed.** A rival is named only from a stored
  answer's `primary_brand` or the client's `competitors` settings; rival product names in proposed
  questions come only from stored answers. No rival is inferred from a domain, a question word, or a
  model.
- **Seller wording (R-15).** This tab shows no prices and names no seller. A sentence with a price is
  never a reason; the stored answer, one click away, may quote one as the engine wrote it. No sentence
  suggests the brand act on a price against a partner.
- **No dollar figure.** No dollar estimate on this tab until an approved formula exists (decision 111,
  `docs/benchmark-register.md`). None is proposed here.
- **Let the data speak.** Figures carry N of M; caveats only in tooltips; no on-screen qualifier.
- **Date pill and engine switch** govern every figure (decision 83); custom tooltips only; TSX files at
  or under 400 lines; no fees, no delegation tiers.

## 8. Tests to write at build time

- Detection: each Fender and Ledlenser battery question classified as head-to-head, own-product
  comparison, or neither, pinned per client (catches a missed question like l18); a fixture client with
  an unknown vocabulary proves no brand word is in code; "or" questions with no rival are left out.
- Rival naming: a rival absent from answers and settings is never named; `primary_brand` spelling wins
  over the settings spelling; "Brand not recorded" never appears.
- Tallies: brand, rival, another brand and no clear leader sum to answers; multi-rival questions (l26)
  count each rival once; sub-brands count with the brand (Squier with Fender).
- Picker order and the 10-answer rule; a `competitor` focus selects the chip.
- Lead sentence: one test per state, including 1 to 9 answers and no head-to-head question.
- Low N: under 10 answers shows counts only, no percentage, no status mark.
- Reason rule: positive and negative fixtures, including the three failures in section 2 ("My pick:
  Petzl" under a Ledlenser win, "than the Petzl", a price card), table rows, "both" sentences, and
  Markdown removal without rewording.
- Section B equals the Competitor Wins row for the same rival and rows.
- Engine switch: figures change with All, Without API, API only, and carry the asterisk.
- Bubble (if option A is approved): hero rival equals the picker's first chip on the same rows.
- `npm run lint:brand` clean on new files; the pending-figure rule test passes.

## Not in this change

- Any code, database change, or FDD status change. C-05 stays LATER until Brian approves this spec.
- Collector or battery edits (section 6 is a proposal for Watson and Ryan).
- ST-06's stock and specs rows (rival listing data not collected).
- A stored "the answer's pick" field for head-to-head answers (open question 6; collector work).
- Avatars or a podium (C-06).
- Dollar estimates for winning a matchup (no approved formula).

## Open questions for Brian

| # | Question | Recommendation | Alternative |
| --- | --- | --- | --- |
| 1 | Tab position | Fourth tab, after Engine Comparison, so existing tab links stay. | Second tab, beside Competitor Wins. |
| 2 | Share denominator | Answers with a clear leader, as every other named-first figure (ST-04, Battlecards); no clear leader shown beside it. | All answers, so "no clear leader" is a slice of the share. |
| 3 | Status on the hero and rows | Reuse the Battlecards lead rule (On track, Tied, Behind); no new bands. | No status mark; figures only. |
| 4 | Bubble hero | Keep today's hero; switch to "toughest rival" (option A) after the added set has run 30 days, amending decision 40 then. | Switch now. |
| 5 | Ledlenser l18 (Milwaukee) | Add Milwaukee to Ledlenser's `competitors` settings so the question counts. | Leave it out until an answer names Milwaukee most. |
| 6 | "Named first" means named most, which can differ from the answer's pick (l05) | Ship with the stored outcome, as everywhere else, and explain it in the tooltip; ask Watson to store the answer's pick for head-to-head questions later. | Hold the tab until the pick is stored. |
| 7 | Added question set and run size | Approve the rival rule and templates; Ryan costs both options; recommend the lean weekly run. | Full cadence; or no added questions until after launch scope closes. |
| 8 | Who appears in the picker | Head-to-head rivals plus rivals named first in 10 or more no-brand answers. | Top five rivals only. |
| 9 | Do added head-to-head questions count in Branded Consideration | Yes, as today's seven and five do; the version boundary is marked. | A separate stored role so the Branded Consideration rate does not move. |

## Build plan

One worker on the default view-build model (rules for detection and reason sentences are judgment work), one pull request,
after Brian approves this spec. Projected cost about $40.

| File | Change | Size |
| --- | --- | --- |
| `lib/ai-search/head-to-head.ts` | New pure functions: `isHeadToHead`, `headToHeadRivals`, `rivalPickerOrder`, `headToHeadTally`, `headToHeadQuestions`, `headToHeadByEngine`, `headToHeadLeadSentence`, `reasonSentences` | about 260 lines |
| `components/v3/live/ai-search/HeadToHeadPanel.tsx` | Tab body: picker, lead, Section A, Section B | under 300 lines |
| `components/v3/live/ai-search/HeadToHeadReasons.tsx` | "In AI's own words", on-demand answer reads | under 150 lines |
| `components/v3/live/ai-search/head-to-head.css` | Layout, weights at or under 600 | small |
| `data/canvas-narrative.json` | Competitive Radar `tabs` and `tabTemplates` gain "Head to head" | 2 lines |
| `lib/ai-search/canvas-surfaces.ts` | `RADAR_TABS.headToHead`; bubble hero only if option A is approved | a few lines |
| `components/v3/build-live-spokes.tsx` | `competitors[3]` renders `HeadToHeadPanel` | 1 line |
| `data/clients/ledlenser.json` | Milwaukee in `competitors`, if open question 5 is approved | 1 entry |
| `scripts/head-to-head.test.ts` | Section 8 unit tests, Fender and Ledlenser fixtures | about 250 lines |
| `docs/fdd/competitive-radar.md`, `docs/fdd/changelog.md` | C-05 Evidence; status change proposed in the PR body for Brian | |

Acceptance: both clients at 1280 by 720 and 1920 by 1080 with no sideways scroll, screenshots signed in
with the review account, `npm test` and the Radar e2e green against the main baseline.
