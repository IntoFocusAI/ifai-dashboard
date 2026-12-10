# Go-live inputs (FDD X-40)

Last checked: 8 Dec 2026, against `main` f36f8fff, the production database and the latest copy of each
Toolbelt collector in `docs/toolbelt-wrenches/`. Owner: Brian Watson.

This is the list X-40 asks for: every input that differs from one client to the next, what kind it is, where it
lives today, and whether it passes the go-live test.

**The test.** An input passes when:

- nobody needs to edit a file, run a database script or change code to set it for a client, and
- if it **comes from data**, no hand-typed list decides it.

**Kinds.**

- **Entered by staff:** a fact only a person can know, such as an authorized seller, a MAP price, the brand family
  or a question.
- **Comes from data:** something runs and checks measure, such as rivals, wins, mention share or cited sites.
- **Product rule:** the same for every client, such as a price tolerance. These are listed because a new client
  inherits them. Whether any should become a client setting is open question 1.

**Clients.**

- **Fender** and **Ledlenser** are the two live beta dashboards.
- **Durvet** is the third client: an animal-health and livestock products brand and a prospect, not a live
  client. It has no MAP policy, no database schema and no data. The X-35 tests use it as the test client in
  `e2e/fixtures/clients/durvet.json` (until 8 Dec this was a made-up fishing-rod brand, "Northline Rods";
  Brian Magazu asked for Durvet instead). Its column says what setting it up would take today. Internal
  only: Durvet is not named in anything client-facing.

## Result

**51 inputs: 9 pass, 42 fail.**

| Kind | Pass | Fail |
|---|---|---|
| Entered by staff | 5 | 29 |
| Comes from data | 3 | 7 |
| Product rule | 1 | 6 |

This pull request fixed 3 gaps. Two of them now pass:

- **Brand family (row 5).** It now has a staff screen.
- **Staff pages' default client (row 46).** The staff pages no longer fall back to Fender by name.
- **The AI history collector pin (row 31).** It now comes from the client's settings instead of a schema-name
  branch in code. It still fails, because the settings are a file.

Most failures share three causes:

1. **Client settings are a file.** The client settings record is a JSON file in the repo
   (`data/clients/<client>.json`), imported in code (`lib/client/registry-files.ts`). Every row whose "Where it
   lives now" says *settings file* fails for that reason alone. One fix clears all of them: a client settings
   table with a staff Client settings screen (gap A).
2. **Collectors are written per client.** Each client has its own copies of about 12 Toolbelt collectors, and
   they hard-code that client's tables, brand words, websites and field lists (gap B).
3. **Rival lists are hand-typed.** Rivals, wins and mention share still come from a hand-typed competitor list.
   The A-12 answer reader replaces it, and that work is running now (depends on A-12).

## The list

Pass is ✅, fail is ❌.

### Client setup

| # | Input | Kind | Where it lives now | Admin screen or data source | Pass | Fender / Ledlenser / Durvet |
|---|---|---|---|---|---|---|
| 1 | Client record: key, name, legal name, default client | Entered by staff | Settings file, plus its import line in `lib/client/registry-files.ts`, plus a `command.client_organizations` row | None. A file edit, a code edit and a database script | ❌ | Set / Set / Needs a file, a code line and a script |
| 2 | Logo | Entered by staff | Image file under `public/`, named in the settings file | None | ❌ | Set / Set / Needs a file |
| 3 | Organization and logins | Entered by staff | `command.organizations`, `command.organization_memberships` | Manage users adds and removes people. Creating the organization itself needs a database script | ❌ | Set / Set / Organization needs a script; people then pass |
| 4 | Set-aside client row (lets issues be set aside) | Entered by staff | `public.set_aside_clients` | None. Added by migration | ❌ | Set / Set / Needs a script |

### Brand

| # | Input | Kind | Where it lives now | Admin screen or data source | Pass | Fender / Ledlenser / Durvet |
|---|---|---|---|---|---|---|
| 5 | Brand family (brands that count as the client's own win, such as Squier for Fender) | Entered by staff | `command.client_brand_family` | **Brand family** staff page, user menu → Brand family (`/dashboard/brand-family`, this PR) | ✅ | Fender, Squier / Ledlenser, LED Lenser / Staff add it on the page |
| 6 | Brand words that find the brand in an answer or citation | Entered by staff | Settings file (`brand_name_terms`). Also typed into the Fender AI collectors (`famTerms`) and the Fender price checkers (`FENDER_FAMILY`). Ledlenser's collectors read `ledlenser.client_config` | None. Three copies, and none is the brand family | ❌ | Three copies / Two copies / Needs a file and new collectors |
| 7 | Model-line words ("Stratocaster") that suggest a question's type in the Builder | Entered by staff | Settings file (`product_line_terms`) | None | ❌ | Set / Empty / Needs a file |
| 8 | Portfolio brands and lead-brand wording ("Fender/Squier") | Entered by staff | Settings file | None | ❌ | Set / Set / Needs a file |
| 9 | Brand's own websites, and whether regional sites count | Entered by staff | Settings file (`owned_domains`, `brand_site_label`, `regional_site_rule`). The brand-site URL is also typed into the spec collectors | None | ❌ | Set / Set / Needs a file and new collectors |
| 10 | Brand names as Amazon lists them (what the catalog and SmartScout pulls search for) | Entered by staff | Typed into each catalog harvester and SmartScout snapshot collector, plus the Keepa category node (11971381 for Fender). The settings file copy is unread | None | ❌ | Typed into the collector / Typed into the collector / Needs new collectors |

### Selling and prices

| # | Input | Kind | Where it lives now | Admin screen or data source | Pass | Fender / Ledlenser / Durvet |
|---|---|---|---|---|---|---|
| 11 | Seller model (partner-led or brand-led) | Entered by staff | Settings file (`seller_type`), also in `ledlenser.client_config` | None | ❌ | Partner-led / Brand-led / Needs a file |
| 12 | Brand's own Amazon seller IDs (brand-led) | Entered by staff | Settings file, plus `ledlenser.client_config` (read by the Ledlenser collector) | None | ❌ | None / 2 IDs / Needs a file and a script |
| 13 | Authorized sellers (partner-led) | Entered by staff | Two starting names in the settings file. After that, each viewer's own browser storage; nothing is stored per client | None that saves for the client | ❌ | 2 defaults / None / Needs a file |
| 14 | MAP prices | Entered by staff | `map_price` on each client's retail table (Fender 633 of 1,223 rows, Ledlenser 107 of 214) | None. Written by database scripts | ❌ | Set by script / Set by script / Needs a script |
| 15 | Retailers checked besides Amazon, and how often | Entered by staff | Settings file (`retailers`, `recheck_days`), plus a per-schema `retailers` table set by migration, plus one collector per retailer per client | None | ❌ | Walmart, Musician's Friend / Walmart / Needs a file, a script and new collectors |
| 16 | How a retailer listing is matched to the client's product (model words, colors, shapes, title checks) | Comes from data | Hand-typed word lists in each price checker (`SHAPES`, `LINES`, `COLORS`, `EDITIONS`, `GENUINE`). The shared price-match search mixes guitar and flashlight words in one list | Retailer pages, filtered through hand-typed lists | ❌ | Guitar lists / Flashlight lists / No lists for rods |

### Catalog and specs

| # | Input | Kind | Where it lives now | Admin screen or data source | Pass | Fender / Ledlenser / Durvet |
|---|---|---|---|---|---|---|
| 17 | Amazon product types the catalog is checked against | Entered by staff | Settings file (`product_types`) | None | ❌ | GUITARS / FLASHLIGHT and 2 more / Needs a file |
| 18 | Product kinds (catalog category → Amazon type rules) | Entered by staff | `data/amazon-type-rules/<client>.json`, status "proposed" | None | ❌ | Set / Set / Needs a file |
| 19 | Required Amazon spec fields per product type | Comes from data | `public.amazon_required_fields`, measured from a listing sample and approved (GUITARS 17, FLASHLIGHT 22). But the app also has hand-typed lists (`lib/findability/amazon-field-lists.ts`), and so do the spec collectors (`AMAZON_EXPECTED`, `AMAZON_FIELDS`) | Listing sample. The hand-typed copies decide what is checked | ❌ | Table and two copies / Same / No rows; needs a sample, code and new collectors |
| 20 | Spec fields expected on the brand's own site | Entered by staff | Typed into each spec collector (`FENDER_EXPECTED`, `SITE_EXPECTED`) | None | ❌ | In the collector / In the collector / Needs a new collector |
| 21 | Spec field groups and wording on screen ("neck, pickup and hardware specs") | Entered by staff | Code (`lib/findability/placeholder-spec-fields.ts`) | None | ❌ | Guitar group / Lighting group / Needs code |
| 22 | Shared site lists for the client's industry | Entered by staff | `data/reference/<vertical>.json`, picked by `vertical` in the settings file | None | ❌ | Music / Lighting / Needs a new file for animal health |
| 23 | Short labels for long category names | Entered by staff | Settings file (`category_short_labels`) | None | ❌ | 2 labels / None / Needs a file (optional) |

### AI Search questions

| # | Input | Kind | Where it lives now | Admin screen or data source | Pass | Fender / Ledlenser / Durvet |
|---|---|---|---|---|---|---|
| 24 | Questions: wording, category, type, asked or stopped | Entered by staff | `command.client_questions`, with a version per change (A-08). The four AI collectors read it | Prompts bubble → Edit, and Battery Builder | ✅ | 68 / 32 / Staff add them; tested for a made-up client |
| 25 | Question list the dashboard uses for history gaps and Battlecard categories | Entered by staff | Settings file (`prompt_battery`), a copy of the store | None. The copy needs a file edit after every question change | ❌ | Copy / Copy / Needs a file |
| 26 | Question type used in win rates | Entered by staff | Ledlenser: the settings-file copy. Fender and any new client: guessed from guitar words in code (`lib/ai-search/question-role.ts`). The stored type in `command.client_questions` is not read yet | None. Guessed or copied | ❌ | Guessed / Copied / Guessed from guitar words |
| 27 | Fact-check facts (verified claims AI is checked against) | Entered by staff | `command.fmic_ai_probe_facts` (7), `ledlenser.ai_probe_facts` (0) | None. Written by database scripts | ❌ | 7 facts / None / Needs a script |
| 28 | Catalog fact-check rotation plan | Entered by staff | Settings file (`catalog_rotation_rule`, the wording) plus each client's `ai_probe_plan` table | None | ❌ | Set / None / Needs a file |

### What AI says (rivals and wins)

| # | Input | Kind | Where it lives now | Admin screen or data source | Pass | Fender / Ledlenser / Durvet |
|---|---|---|---|---|---|---|
| 29 | Rivals (which brands compete in answers) | Comes from data | Hand-typed lists in three places: the settings file (`competitors`), `ledlenser.client_config.competitor_brands`, and the Fender battery and sub-chat collectors. The collector can only record a brand on its list | Answers, filtered through a hand-typed list | ❌ | 11 in file, 8 in collector / 8 in file and table / Needs a file and new collectors |
| 30 | Wins (whether the answer picks the client's brand) | Comes from data | Each answer's `primary_brand`, chosen by the collector from the hand-typed list (row 29). The A-12 reader's readings and `public.ai_answer_reading_outcomes` use the brand family, but no screen reads them yet | Answers, filtered through a hand-typed list | ❌ | List-limited / List-limited / List-limited |
| 31 | Which AI collector version counts in history | Entered by staff | Settings file (`collector_version_pin`). Read from settings since this PR; before, it was a schema-name branch in code. Fender's three stored review runs are still typed in code (`lib/ai-search/review-runs.ts`) | None | ❌ | v11 / None / Needs a file |
| 32 | Mention share ("named in N of M answers") | Comes from data | Counted from the same list-limited brand field as row 30 | Answers, filtered through a hand-typed list | ❌ | List-limited / List-limited / List-limited |
| 33 | Cited sites and their site types | Comes from data | Each answer's citations; site type from the classifier, with staff overrides | Answers, plus the Sites to review staff page | ✅ | Live / Live / Works with no setup |
| 34 | "Competitor brand site" label on a cited site | Comes from data | Hand-typed rival websites in the settings file (`competitors[].domains`) | Hand-typed list | ❌ | 11 rivals / 8 rivals / Needs a file |
| 35 | AI answer reading (recommended brand, every brand named) | Comes from data | `command.ai_answer_readings`, written by the A-12 reader for every client in `command.client_organizations` | The A-12 reader (no client list) | ✅ | Running / Running / Works once the client row exists |
| 36 | Engine error patterns (an error page is not an answer) | Comes from data | `command.ai_engine_error_patterns`, shared | Shared table (A-13) | ✅ | Live / Live / Works with no setup |

### Plans and estimates

| # | Input | Kind | Where it lives now | Admin screen or data source | Pass | Fender / Ledlenser / Durvet |
|---|---|---|---|---|---|---|
| 37 | Brand's annual sales (Enterprise Potential) | Entered by staff | Settings file (`revenue_inputs`), a labeled public stand-in until onboarding | None | ❌ | $1B stand-in / $11M stand-in / Needs a file |
| 38 | Amazon category for sales ranks, and its rank curve | Entered by staff | Category in the settings file; curves in code (`lib/estimates/benchmarks.ts`, the benchmark register) | None. A new category needs code and an approved benchmark | ❌ | Musical Instruments / Tools and Outdoors / Needs a file and an approved curve |
| 39 | Roadmap focus category | Entered by staff | Settings file (`roadmap_focus_category`) | None | ❌ | None / None / Needs a file |
| 40 | Briefing note | Entered by staff | Settings file (`briefing_note`, optional) | None | ❌ | None / None / Needs a file (optional) |
| 41 | Actuation programs and records | Entered by staff | `public.actuation_*`, by client | Actuation records staff page | ✅ | Live / Live / Staff add them |
| 42 | Issues set aside | Entered by staff | `public.issue_set_asides`, by client | Set aside on each issue | ✅ | Live / Live / Works once row 4 exists |
| 43 | Site type overrides | Entered by staff | Site type overrides, by client | Sites to review staff page | ✅ | Live / Live / Works with no setup |
| 44 | Which data sources a client has | Comes from data | Settings file (`data_sources`), hand-set; only `brand_sheet` is read | Hand-set flags | ❌ | Set / Set / Needs a file |

### Product rules (the same for every client)

| # | Input | Kind | Where it lives now | Admin screen or data source | Pass | Fender / Ledlenser / Durvet |
|---|---|---|---|---|---|---|
| 45 | Price-check tolerances: price band (0.6–1.6 Fender, 0.5–1.6 Ledlenser), title-match overlap 0.5, $100 Musician's Friend minimum, drop after 2 misses | Product rule | Typed into each price checker | None | ❌ | In the collector / In the collector, with a different band / Needs a new collector |
| 46 | Default client when a staff page link names none | Product rule | Was "fender" in two staff pages; now the default-client setting (this PR) | Settings (`is_default`) | ✅ | n/a |
| 47 | Site review threshold (0.7) | Product rule | `public.site_type_settings`, one shared row | None. Needs a database script | ❌ | Shared / Shared / Shared |
| 48 | Refresh and stale limits (7-day Keepa refresh, watchdog stale hours, row stale at twice `recheck_days`) | Product rule | Collectors and the watchdog | None | ❌ | Set / Set / Needs new collectors |
| 49 | Alert and cost-report Slack channels | Product rule | Typed into the watchdog, stall alert and cost report (internal channels, not client data) | None | ❌ | Fender-named jobs / Watched by the Fender jobs / Needs the job list edited |
| 50 | Collectors themselves (one copy per client) | Product rule | About 12 Toolbelt collectors per client that hard-code `command.fmic_*` or `ledlenser.*`. Only the A-12 reader, the review sheet, the error check and the price-match search take a client | Toolbelt | ❌ | 25 Fender-named / 12 Ledlenser-named / Needs about 12 new collectors |
| 51 | Client data tables | Product rule | One database schema per client (`public` or `command` for Fender, `ledlenser` for Ledlenser), created by migration | None | ❌ | Set / Set / Needs a new schema by migration |

## Gaps and the smallest fix

**Fixed in this PR.**

- **Brand family screen (row 5).** IntoFocus staff now add and remove brands for any client on
  `/dashboard/brand-family`, linked from the user menu.
  - Three new functions do the work: list, add, remove (migration
    `supabase/migrations/20261208153309_client_brand_family_edit.sql`, additive, applied to production on 8 Dec).
  - A spelling that differs only in case or punctuation is refused as a duplicate.
  - The last brand cannot be removed.
  - Tested for a made-up third client in `supabase/tests/client_brand_family_edit.test.sql`.
- **Staff pages default (row 46).** Sites to review and Actuation records fall back to the default client
  instead of the name "fender".
- **Collector pin (row 31).** Read from each client's settings instead of a schema-name branch in code.

**To build: no decision needed, owner Brian Watson.**

- **A. Client settings table and Client settings screen (rows 1, 2, 4, 6–9, 11–13, 17, 23, 28, 31, 37, 39, 40, 44).**
  - An additive table holding the settings record, one row per client, the same shape as today's file.
  - A staff screen to edit it, and logo upload to storage.
  - "New client" creates the organization, the `client_organizations` row and the set-aside row in one step.
  - Then the app reads the table instead of `data/clients/`.
  - Retires `ledlenser.client_config` (see open question 6). This is the X-16 plan.
- **B. One collector per job, taking a client (rows 6, 9, 10, 15, 16, 19, 20, 48, 50).** Each collector takes
  `client_key` and reads that client's settings row and tables, as the price-match search and the Buy Box seller
  harvester already do. It goes collector by collector, AI first: the AI collectors already read the shared
  question store.
- **C. Authorized sellers stored per client (row 13).** An additive table and a staff editor, replacing browser
  storage. Who may edit it is open question 2.
- **D. MAP prices on a screen (row 14).** A staff upload, or an edit, of a client's MAP list (open question 3).
- **E. Fact-check facts on a screen (row 27).** A staff editor for verified claims, with a source link.
- **F. Dashboard reads questions from the store (rows 25 and 26).**
  - History gaps, Battlecard categories and question types are read from `command.client_questions` instead of
    the settings-file copy and the guitar-word guess in `lib/ai-search/question-role.ts`.
  - The win-rate part is in A-12's acceptance ("every win figure uses the stored question type"); the rest can
    follow it.
- **G. Required spec fields only from the measured table (row 19).** The app and the spec collectors read
  `public.amazon_required_fields`. A new product type gets rows from the same listing-sample step. Related: D-05.
- **H. Data-source flags from the data (row 44).** Mark a source on when the client has fresh rows, instead of
  hand-set flags.

**Depends on other work running now.**

- **A-12 (rows 29, 30, 32, 34).** Rivals, wins and mention share switch to the stored readings and the brand family
  when the A-12 reader covers the window. Then the hand-typed competitor lists are removed from the Fender
  collectors and the settings file. The reader's instructions still use guitar examples; that is part of A-12's
  open "reader's instructions" item. A Batch API reader is being built now.
- **X-35 (rows 1, 2, 21, 22, 38).** The made-up third-client test, which PR 314 holds up, will show every place
  guitar or flashlight wording leaks into Durvet.
- **A-08 (rows 24, 25).** CURRENT since 8 Dec (PR 399): the Ledlenser run from the store published. Row 24 passes; row 25 still needs gap F.

## Data parity check (decision 221)

X-40's second condition: for every data feed, each launch client has data from the same engines and sources, or
a stated reason.

**How to run it.** `select * from public.data_parity_check() where not passed;` (IntoFocus staff, or the owner in
the SQL editor). It reads only.

- One row per feed, per engine or source, per client: the latest row, the rows in the last 30 days, passed, and a
  reason.
- A source is expected for every client once any client has rows from it in the last 90 days.
- A client passes with rows in the last 30 days, or with a stated reason. Otherwise the reason starts with
  "Needs fix".
- `public.data_parity_check(p_days, p_expect_days)` changes both windows.
- 17 feeds: AI shopping answers, AI fact checks, AI citations, A-12 answer readings, Amazon catalog, listing
  content, Keepa daily and Keepa stats, buy box and MAP audit, sellers, SmartScout, retailer prices, price-match
  searches, spec readiness, Findability, KPI summary and division metrics.
- A new client has no tables for any feed, so it fails every expected source until its collectors run (X-41).

**Stated reasons.** They live in `command.data_parity_reasons`. Staff add or change one with
`public.data_parity_reason_set(feed, source, client_key, reason)` and remove one with
`public.data_parity_reason_clear(...)`. A client key of `*` covers every client. When a client with a stated
reason gets data again, the check says the reason is no longer needed.

Built in migration `supabase/migrations/20261208165746_data_parity_check.sql` (additive, applied to production
8 Dec 2026). Tested in `supabase/tests/data_parity_check.test.sql`.

**Result, 8 Dec 2026 (before the fix reached the data): 90 rows, 85 pass, 5 fail.**

| Feed | Source | Client | Result |
|---|---|---|---|
| AI fact checks | claude_api, crescent_api, gemini_api, grok_api, openai_api | Ledlenser | ❌ Needs fix: no rows in 90 days; Fender has 78 each in 30 days. **Fixed in this PR** (below). |
| Retailer prices | Musician's Friend, Guitar Center, Reverb | Ledlenser | ✅ Stated reason: music-gear retailers on Fender's list only. |
| Every other feed and source | | Fender, Ledlenser | ✅ Data in the last 30 days. |

AI citations come only from ChatGPT, Gemini, Perplexity and the OpenAI API lane for both clients. The other API
lanes rarely put links in an answer, so neither client has citations from them. That is not a parity gap.

**Why Ledlenser had no API-engine fact checks.**

- The API lanes run in the sub-chat collector. Since v13 (Fender) and v1 (Ledlenser), it asks only fixed
  questions (`probe_mode = 'fixed'`). Rotating fact checks are planned per run by the AI-Search battery.
- Fender has 2 active fixed fact-check questions (facts in `command.fmic_ai_probe_facts`), so its API lanes ask
  them: 78 answers per engine in 30 days.
- Ledlenser has no fixed fact-check questions and no stored facts (`ledlenser.ai_probe_facts` is empty, row 27).
  Its only fact checks are the battery's rotating catalog checks (`l30`–`l32`). So its API lanes never asked one.

**Fix.** Ledlenser collector `ledlenser_ai_subchat_collector` (d6c36609) v5, active 8 Dec 2026.

- Each run copies the battery's catalog fact checks from its newest published run (repeat 1 to 3 of `l30`–`l32`,
  9 checks) into its own plan.
- It asks each check once on each API lane and grades it the way the battery does.
- Rollback copy: `docs/toolbelt-wrenches/ledlenser_ai_subchat_collector.v4.js`.
- That adds about 45 short answers per run, about 89 Toolbelt credits, or about 270 a week.
- Dry run first (temporary wrench `zz_tmp_x40_subchat_v5_dryrun`, db6780ed): 15 asks, 12 answered, 32 credits,
  nothing written.
- One real pass (run 523bcb05, fact checks only, 89 credits): 45 of 45 answered on all five API engines.
  27 matched the product sheet, 17 were flagged as possible mismatches, 1 could not be graded. The check now
  passes: 90 rows, 0 fail.
- The run asked only fact checks, so it matched 9 shopping questions of 29. The AI Search tab only uses API runs
  that asked every shopping question, so this run does not change any tab's figures. The next scheduled run
  (Wed 9 Dec, 08:00 UTC) asks both.

Fender's collectors were not changed.

## Asked of the client at onboarding

What the account expert requests from a new client. Added by PM37, 8 Dec 2026, at Brian Magazu's request.

| Request | Feeds | How the client grants it | Status |
|---|---|---|---|
| Annual sales by channel: Amazon, own store, dealers and retailers, other marketplaces (US first; global if they sell abroad), ideally split by product category | Row 37; every dollar estimate (H-09), including the AI demand gap estimate (proposal, Worker 37.11), which then uses the whole business instead of the Amazon slice | Tells the account expert | Fender and Ledlenser on public stand-ins. Widened from "US sales and Amazon share" by Brian Magazu, 8 Dec 2026 |
| MAP price list | Row 14 | Sends a price file | Loaded by script today (open question 3) |
| Amazon seller account access (brand-led) | Specs Complete, seller data | Marc Savy owns the application | Durvet waits on it |
| Shopify store, read-only (X-37) | Brand-store checks; Shopify sales | Installs IntoFocus's private app from a link | Not built; owner not decided |
| Google Merchant Center access (X-38) | Google price benchmark, best-seller rank, clicks and impressions, item issues | A Merchant Center admin adds an IntoFocus Google account under Settings, People and access, at the lowest level that shows reports | Ledlenser has an account (8 Dec 2026). IntoFocus account: data@intofocus.ai (mail goes to Slack #data); the first add, to info@, was refused because info@ is not a Google account. Brian Magazu sent Ledlenser the new address, 8 Dec 2026. Ledlenser granted access to data@, 9 Dec 2026; automated reads need a service account added as a user (next step). An automated read may need Admin (survey open question) |

### Categories before onboarding (every client, day one)

Added by PM38, 10 Dec 2026, at Brian Magazu's request (decision 256). Every client starts with rational product categories before any client data arrives, so every AI question and every listing has a category, and dollars are priced per category.

1. **Draft the categories from public sources:** the brand's own website navigation and its Amazon listings' product types and subtypes. Keep 3 to 8 categories a shopper would recognize (for Fender: electric guitars, acoustic guitars, basses, amps).
2. **Map every AI question to one category** when it is built in the query builder; a question with no category is not added.
3. **Map every monitored listing to one category**; list the uncategorized ones as a gap to close.
4. **At onboarding, refine with the client's catalog or price list** (for Fender: the dealer catalog in Drive, Operations > Development > Client catalogs > Fender), then ask for sales by channel per category, which replaces the all-channel benchmark in the AI dollar lines.

### Google access: one request, the same for every client

Added by PM38, 9 Dec 2026, at Brian Magazu's request. The account expert sends this once. Nothing else is needed from the client for Google data.

> Hi {name}, could you add these two in Google Merchant Center, Standard access: data@intofocus.ai and dashboard-reader@fleet-gift-517216-g2.iam.gserviceaccount.com. Please also add dashboard-reader@fleet-gift-517216-g2.iam.gserviceaccount.com to your Google Analytics property ({store domain}) as a Viewer. Thank you!

- **data@intofocus.ai** lets an IntoFocus person look. Someone opens data@'s Gmail and accepts the Merchant Center invite (forwarding to Slack #data is broken as of 9 Dec 2026).
- **dashboard-reader@...** is the automatic login (a Google "service account") that lets the dashboard read Merchant Center and Google Analytics every day. It needs no accepting. Marc Savy created it in the IntoFocus Data Google Cloud project; Brian Watson and Marc are owners. Its key is never shared over Slack.
- **After the client confirms:** the PM asks Watson to connect the client's account to the data collector. The client and Brian Magazu do nothing further.
- Ledlenser: requested from Lara, 9 Dec 2026. Durvet: send at onboarding.

## Open questions

Each one blocks X-40 until answered.

1. **Price-check tolerances and alert limits (rows 45, 47, 48).** Should they stay one product rule for every
   client, changed only through a reviewed code change, or become client settings that staff can change?
   Recommendation: one rule for every client, listed with its source like the benchmark register. Fender and
   Ledlenser should also use the same price band. Owner: Brian Magazu.
2. **Authorized sellers (row 13).** Who keeps the list: IntoFocus staff only, or the client's Org Leads too? Today
   each viewer's list lives only in their own browser. Owner: Brian Magazu.
3. **MAP prices at onboarding (row 14).** Will a client send a price file that staff upload, or will staff type
   prices on a screen? Owner: Brian Magazu.
4. **Rank curve for a new Amazon category (row 38).** A curve is an approved benchmark. Should adding one for a new
   client's category stay a reviewed change to the benchmark register, or become something staff enter? Owner:
   Brian Magazu.
5. **Wider Fender brands (row 5).** Should a pick of Jackson, EVH, Gretsch or Charvel count as a Fender win? Staff
   can now set this on the Brand family page; it needs the call. Owner: Brian Magazu.
6. **New client data tables (row 51).** Today a new client needs its own database schema, created by migration.
   The 18 Nov decision is one shared core schema; moving Fender and Ledlenser into it changes existing tables.
   Is the core-schema move part of go-live, and when will it be applied? Removing `ledlenser.client_config`
   after gap A is also a delete. Owner: Brian Watson, who applies non-additive changes.
