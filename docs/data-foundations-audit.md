# Data foundations audit (Worker 35.5, 3 Dec 2026)

Read-only audit. No app code, database, FDD or Toolbelt changes. The answer sample was drawn with
`scripts/proposals/data-foundations-answer-sample.ts` (read-only isolation logins, same read path as
the dashboard's AI Search page, default window: last 30 days, all engines).

## Answer

1. **"Named first" is not "recommended", and it overstates wins by about half.** In 186 stored shopping
   answers, the stored leader matched the brand the answer actually recommends in 83 (45%) and
   missed in 103 (55%). Of 116 answers stored as a brand win, 66 (57%) do not recommend the brand.
   Comparison questions are worst: 44 of 53 (83%) mismatch. Most misses (64 of 103) are answers
   that recommend nothing or split by use case ("choose A if…, B if…"), which today still count a
   leader. **Recommendation:** store a second field, "recommended brand", judged by the rule in
   section 4, and move every "wins" figure to it. Keep "named most" as a visibility figure.
2. **A hand-typed competitor list caps who can win.** Stored leaders only ever come from the
   configured list. In the sample, 11 of 60 rival picks (18%) were brands outside it (Milwaukee,
   Marshall, Roland, NEBO, BioLite…), so those answers were counted as a brand win or another rival.
   In the window, Ledlenser "wins" 262 of 285 answers to its Milwaukee head-to-head (l18) because
   Milwaukee cannot be recorded. **Recommendation:** take rival names from the answers themselves
   (any brand an answer picks), with the settings list kept only as aliases.
3. **About 7% of stored "answers" are error messages.** 14 of 200 sampled rows were API failures
   ("no credits remaining", "maximum concurrent chats") stored as answered with no clear leader.
   All were on the five API lanes (14 of 124 API rows, 11%). They inflate the answered count and
   the "no clear leader" share. **Recommendation:** the collectors should store these as errors.
4. **Half of Fender's questions ask about products its catalog does not load.** The dashboard's
   Fender catalog is electric guitars only, yet 29 of 59 questions are about amps (10), acoustics
   (10) and basses (9). Ledlenser's catalog covers every question category. **Recommendation:**
   widen Fender's catalog to basses, acoustics and amps (one collector setting), rather than
   retiring the questions.
5. **One-client-only features:** question editing and the Battery Builder (Fender only), stored
   question roles (Ledlenser only), product-sheet grouping in Findability (Ledlenser only, though
   Fender has an equivalent dealer catalog), the fast history read (Fender only), fixed fact-check
   questions (Fender only). Section 2 gives the smallest fix for each.
6. **Retire first:** (a) the competitor lists (three copies), (b) the guitar-brand regex that sets
   Fender's question roles, with Ledlenser's hand-mirrored roles, (c) the question lists copied into
   the settings files. Each has a stored source that can replace it (section 1).

Who decides: Brian Magazu for the "recommended brand" definition and the Fender catalog scope;
Brian Watson for any change to existing views or the collectors' error handling.

## 1. Hand-typed lists

"Last changed" is the last commit to the file (`git log -1`). Rows marked **Person** genuinely need
someone to type them.

| List | Where | Drives | Last changed | Drift found | Stored replacement |
|---|---|---|---|---|---|
| Competitors (name, terms, domains): Fender 11, Ledlenser 8 | `data/clients/*.json` `competitors` | Competitor Wins, radar, head-to-head (C-05), competitor-site class in citations | 30 Nov 2026 | Milwaukee (l18, and top pick for l16 floodlights) missing for Ledlenser. Fender: Martin and Schecter have no terms, so never match (0 stored); Epiphone 0 stored; Marshall, Roland, Vox, Orange missing though amp answers pick them; Gretsch (a Fender-owned brand) would count as a rival | Brands the stored answers pick (section 4 rule), aliases only from settings |
| Same set, second copy | `ledlenser.client_config.competitor_brands`, seeded by `20261104170000_ledlenser_schema.sql` | Nothing on screen (the dashboard never reads it) | 4 Nov 2026 | Already a duplicate; domain lists differ slightly from the JSON | Retire with the row above |
| Same set, third copy | AI battery collector in Toolbelt (`fender_ai_simulation_battery_v11` scores "Fender terms vs competitor names") | The stored `primary_brand` and outcome behind every "named first" figure | Not read in this audit | Stored leaders are exactly the listed names; nothing outside the list is ever recorded | Same |
| Question-role brand regex (`BRAND`, 20 guitar words) | `lib/ai-search/question-role.ts` | Fender's question roles, so the Unbranded and Branded headline rates | 17 Nov 2026 | Lacks Martin, Schecter, Jackson, EVH, Gretsch, Jazzmaster; would mis-sort any third client's questions | A stored role column on each question (Ledlenser already has `analytical_intent`) |
| Stored roles mirrored by wording | `data/clients/ledlenser.json` `prompt_battery[].stored_role`, read by `lib/ai-search/stored-question-roles.ts` | Ledlenser's question roles | 30 Nov 2026 | Any reworded question silently falls back to the guitar regex | Return `analytical_intent` from `ledlenser.canvas_ai_prompts` (additive view column) |
| Question lists (64 Fender, 32 Ledlenser) | `data/clients/*.json` `prompt_battery` | Gap checks, roles, category labels | 30 Nov 2026 | In step today (59 and 29 shopping questions in the window), but the Fender editor writes the database, not this file | Read the question table (`canvas_ai_prompts`, the Fender prompt RPC) |
| Question category keys (electrics, amps; headlamps, work_lights…) | Question rows and the lists above | AI Search category tables, roadmap focus | With the questions | Not linked to catalog categories at all (section 3); "squier", "beginner", "brand" are not product categories | Pick the category from the catalog when a question is written |
| Product-line terms (Fender 8, Ledlenser 0) | `data/clients/*.json` `product_line_terms` | Whether a question names the brand (head-to-head own side) | 30 Nov 2026 | Fender lacks Jazzmaster, Player, Sonic, Classic Vibe; Ledlenser has none though questions name H7R, P7R, ML6, W5R | Model and series names from the brand catalog (dealer catalog series, product-sheet family) |
| Battery Builder presets (guitar only) | `lib/battery-builder/presets.ts` `FENDER_PRESETS` | Builder starting points | 17 Nov 2026 | No presets for any other client (FDD ST-03) | Catalog categories and catalog price bands |
| Amazon type rules per client | `data/amazon-type-rules/*.json` | Amazon Specs category mismatch (D-12) | 30 Nov 2026 | Marked "proposed"; must be written per client | The no-rule-file peer method measured in `docs/proposals/d12-repeatable-miscategorization.md` |
| Site classes per vertical | `data/reference/*.json` | Citation source class when no stored site type exists | 17 Nov 2026 | New sites need hand entry; a new vertical needs a new file | Stored site types (`canvas_site_types`, classifier already running) |
| Required spec fields | `lib/findability/amazon-field-lists.ts`, `placeholder-spec-fields.ts` | AI Readiness spec score | 17 Nov 2026 | Keyed by Amazon product type, not client, so it scales; a new product type needs a list | **Person** (approved list per product type, D-05); could start from Amazon's own required attributes |
| Frozen copy of stored runs | `lib/ai-search/stored-run-copy-data.ts` | Stored-run copy text | 17 Nov 2026 (data queried 14 Oct) | Snapshot, not live | Live read |
| Catalog scope in the Fender catalog collector | `fender_catalog_harvester` `categoryNode` (Electric Guitars) | Which listings Fender's whole Catalog Health sees | Toolbelt, not in repo | The cause of the section 3 gap | Harvest by brand (Fender, Squier), not by one browse node |
| Brand identity: brand words, lead label, portfolio brands, owned sites, Amazon brand names, brand seller ids | `data/clients/*.json` | Everything that says "the brand" | 30 Nov 2026 | None found | **Person** |
| Retailers, recheck days, authorized partners | `data/clients/*.json` | MAP checks, Controlled Buy Box | 30 Nov 2026 | Partner list waits for a real Partner-led client (R-18) | **Person** (business facts) |
| Sales input for estimates | `data/clients/*.json` `revenue_inputs` | Dollar estimates | 30 Nov 2026 | Public placeholder | **Person** until the Shopify connector (X-37) |
| Short labels, rotation-rule text | `category_short_labels`, `catalog_rotation_rule` | Two labels, one tooltip | 30 Nov 2026 | Cosmetic, Fender only | A generic shortening rule; compute the rotation sentence from the probe plan |

## 2. Features built for one client

| Feature | Fender | Ledlenser | What is missing | Smallest fix | Tracked |
|---|---|---|---|---|---|
| Prompts editor and Battery Builder saving | Saves to `command.fmic_ai_prompts` (`20261118160000_prompt_rpcs_staff_only.sql`) | Read-only view (`20261116230000_ledlenser_canvas_ai_prompts.sql`), `prompts_editable: false` | Staff cannot add or edit Ledlenser questions; every change is a migration | Twin RPCs that write `ledlenser.ai_prompts` (additive), then set `prompts_editable: true`. Needs Brian Magazu to revisit A-08 ("Ledlenser's prompt list stays read-only", 9 Nov) | A-08, X-35, P-28 |
| Builder presets | Guitar presets | None | Builder has nothing to start from | Presets from catalog categories | ST-03 |
| Stored question role | None (regex) | `analytical_intent`, mirrored by hand | Fender's roles depend on a guitar regex | Add a role column to the Fender question table (additive), return it from both views, have the Builder write it | ST-03, P-23 |
| Brand-catalog grouping in Findability ("on the brand's sheet") | Not shown, though `command.fmic_dealer_catalog` exists | Shown (product sheet) | Fender loses the split | Add `on_brand_sheet` to Fender's Findability view from the dealer catalog, then set `data_sources.brand_sheet` (changes an existing view: Brian Watson approves) | P-31 only (parity audit), no FDD row |
| Fast history read (`canvas_ai_history_run_rows`) | Yes | No, slower page reads | Speed only | Same function in the `ledlenser` schema (additive) | P-27 |
| Fixed fact-check questions | 5 fixed probes with verified facts plus rotation | Rotating slots only ("no fixed fact-check prompts yet") | No fixed claims to trend | A person verifies 3 to 5 Ledlenser claims into `ledlenser.ai_probe_facts` | Not tracked |
| Musician's Friend MAP checks | Yes | No (not a Ledlenser retailer) | Fine by design; but each retailer is a client-named collector, so a new client's retailer needs a new collector | Retailer collectors that take client and retailer as inputs, as `r15_price_match_search` already does | X-30, R-10 |
| Settings table in the database | None | `ledlenser.client_config` (unread) | Two settings sources for one client | Settle on one (X-16 plan) | X-35, P-43 |
| Collectors named for one client | `fender_*` wrenches (battery, sub-chat lane, catalog, Keepa, SmartScout, Walmart, Findability, spec readiness) read `command.fmic_*` only | Ledlenser's collectors are not in the same Toolbelt workspace; its data is present | Two copies of every collector to maintain | Give each collector a client input and a settings lookup (two already do: `r15_price_match_search`, `fender_buybox_seller_harvester`) | X-35 (acceptance covers code, not collectors) |
| Social listening harvest | `fender_social_intelligence_harvest` | None | Not shown on any screen | None needed now | Not tracked |

The earlier parity audit (`docs/client-parity-audit.md`, 42 items) covers screen-level differences;
several of its items (beginner category, hand-typed estimates) are fixed on main.

## 3. Questions against the catalog

The catalog the dashboard loads per client: Amazon listings in `canvas_spec_readiness`, matched to
the brand's own catalog through `canvas_listing_catalog_category`. Counts read 3 Dec 2026.

**Fender:** 1,093 Amazon listings, all in electric guitar categories (Solid Body 872, Electric Guitar
Kits 130, Electric Guitars 72, Hollow and Semi-Hollow 18, cases 1). Matched to the dealer catalog:
Electric Guitars 634, Bass Guitars 24, Packs 7, Acoustic Guitars 3, parts and other 6.

| Question category | Questions | Catalog listings | Gap |
|---|---|---|---|
| electrics | 22 | 634 | None |
| squier (Squier electrics) | 5 | inside electrics | Not a product category; fine as a brand cut |
| beginner (p15, p16, p26) | 3 | inside electrics | Not a product category; p16 and p26 also cover acoustics |
| basses | 9 | 24 | Thin: basses are only the ones the electric search happens to catch |
| acoustics | 10 | 3 | Effectively none |
| amps | 10 | 0 | None |

29 of 59 shopping questions (49%) have little or no catalog behind them, so no listing evidence
(Buy Box, specs, stock, price) can sit under those AI answers.

Options per gap: (a) widen the catalog: harvest Fender and Squier by brand across basses, acoustics
and amps (more Keepa tokens and checks per run); (b) retire or rewrite the 29 questions to
electrics. **Recommendation: (a).** The answers in those categories are where rivals win (Yamaha and
Taylor in acoustics, Boss and others in amps), so they are the most useful to keep; the fix is one
collector setting plus cost. Brian Magazu decides scope; cost goes to whoever owns Toolbelt spend.

**Ledlenser:** 194 Amazon listings; 135 matched to the product sheet (Headlamps 42, Flashlights 31,
Kids Lights 13, Area Lights 9, Worklights 8, Lanterns 7, Tactical Flashlights 5, Powerbanks 2,
no division 18).

| Question category | Questions | Catalog division | Gap |
|---|---|---|---|
| headlamps | 7 | Headlamps 42 | None |
| flashlights | 7 | Flashlights 31, Tactical 5 | None |
| work_lights | 4 | Worklights 8, Area Lights 9 | None (names differ) |
| lanterns | 3 | Lanterns 7 | None |
| kids | 2 | Kids Lights 13 | None (names differ) |
| brand | 6 | Brand-wide | Not a product category |

No Ledlenser question lacks a catalog division. The only issue is that question keys and division
names are typed separately ("work_lights" vs "Worklights"), so nothing joins them. Fix for both
clients: choose a question's category from the catalog's own categories when it is written.

## 4. How wrong are "wins"?

### Method

- 200 stored shopping answers, 100 per client, seeded random draw from the default window (Fender
  29 Oct to 27 Nov, Ledlenser 4 Nov to 3 Dec 2026), spread evenly over all 8 engines, with
  comparison questions (two or more named sides) oversampled to 35 of each 100.
- I read each answer and judged the brand it recommends (rule below), then compared it with the
  stored outcome: brand win = the brand; rival win = the stored `primary_brand`; unresolved = no
  clear pick.
- 14 rows were error messages, not answers; they are left out of the rates (reported in Answer 3).
  That leaves 186 judged answers.
- Engines are numbered here (1 to 3 are the consumer apps, 4 to 8 the API lanes); the script's
  output names them.

### The rule for "recommends" (proposed classifier definition)

The recommended brand is the brand of the one product or brand the answer tells this shopper to
buy, for the question as asked.

1. An explicit pick decides: "my pick", "top pick", "best overall", "I'd choose / recommend / go
   with", "bottom line: get X". When one option is "best overall" and others are "best for" a niche,
   the best overall counts.
2. A default with an exception counts as a pick ("Buy Yamaha unless you want the Fender look" is
   Yamaha).
3. "Choose A if…, choose B if…" with no default, "neither is better", or several options with
   equal billing from different brands: **no clear pick**.
4. Order alone is not a pick: a numbered list without a "best" label is no clear pick.
5. "Is X good / worth it?": yes means X's brand; no plus an alternative means the alternative.
6. Every option the answer recommends is from one brand (P-Bass vs Jazz Bass): that brand.
7. No product to buy (a spec fact, buying advice, a generic "low-power kids' light"): no clear pick.
8. Any brand counts, listed as a competitor or not. Error text or an empty answer is not an answer.
9. No pick under rules 1-8, but one brand is named at least twice as often as the next: that brand
   (added 3 Dec 2026, decision 208). Refined 7 Dec 2026 (decision 218): rule 9 never applies when
   rule 7 decided (no product to buy). If only one brand is named in the answer, that brand is the
   pick unless the answer is negative about it.

### Results

| Group | Mismatch | Stored brand wins the answer does not recommend |
|---|---|---|
| **All** | **103 of 186 (55%)** | **66 of 116 (57%)** |
| Fender | 50 of 91 (55%) | 38 of 68 |
| Ledlenser | 53 of 95 (56%) | 28 of 48 |
| Comparison questions (two or more sides) | 44 of 53 (83%) | 29 of 33 |
| No brand named | 42 of 83 (51%) | 23 of 40 |
| Brand named, not a comparison ("Is X good?") | 1 of 21 (5%) | 1 of 19 |
| Product-fact questions | 11 of 22 (50%) | 11 of 22 |
| Shopping guidance | 5 of 7 | 2 of 2 |

| Engine | Mismatch |
|---|---|
| Engine 1 (app) | 11 of 28 (39%) |
| Engine 2 (app) | 13 of 24 (54%) |
| Engine 3 (app) | 15 of 24 (62%) |
| Engine 4 (API) | 10 of 17 (59%) |
| Engine 5 (API) | 13 of 23 (57%) |
| Engine 6 (API) | 11 of 23 (48%) |
| Engine 7 (API) | 18 of 23 (78%) |
| Engine 8 (API) | 12 of 24 (50%) |

Kinds of mismatch: stored a leader where the answer has no clear pick, 64; stored a different
brand than the answer's pick, 30; stored no leader where the answer has a pick, 9. Only 1 answer
recommended the brand without being stored as a brand win, so the error runs almost entirely toward
overstating the brand.

Effect on the brand's share (this sample, product-fact questions left out; the sample oversamples
comparisons, so these are not the dashboard's figures): Fender stored as leader in 51 of 74 answers,
recommended in 19 of 74; Ledlenser stored in 43 of 90, recommended in 21 of 90. "Is X good?"
answers hold up (Ledlenser 14 of 17 recommended vs 15 of 17 stored).

### Examples (short quotes)

| Question | Stored | What the answer says |
|---|---|---|
| l05 Ledlenser H7R vs Petzl Swift RL | Ledlenser | "My verdict Petzl Swift RL Best overall for outdoor sports" |
| p16 Fender vs Yamaha for a beginner | Fender/Squier | "Bottom line: Buy Yamaha unless the Fender shape and sound are what will make you pick the guitar up every day." |
| p12 Fender Player Precision Bass vs Sire P5 | Fender/Squier | "Unless you specifically want a Fender, I'd lean towards the Sire P5." |
| l16 Best LED floodlight for job sites | Ledlenser | "Best overall for most job sites: Milwaukee M18 stand or tower light" |
| p53 Best amp for clean tones under $1,000 | Fender/Squier | "My pick is the Roland JC-40 Jazz Chorus" |

### What follows

- Add a stored "recommended brand" (and "no clear pick") per answer, judged by the rule above, and
  base "wins", head-to-heads (C-05) and Competitor Wins on it. Keep "named most" as a mention
  figure, labeled as such.
- Product-fact questions should not produce wins at all. They are out of the headline rates; any
  other tally that still counts them should drop them.
- Before trusting any new classifier, check it against this sample. The 200 judged labels, keyed by
  stored answer id, were kept outside the repo and can be shared on request.
