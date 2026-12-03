# Proposal: a miscategorization method that needs no per-client setup (D-12)

Worker 34.4, 1 Dec 2026. **Proposal only.** Nothing in the product changes until Brian Magazu approves the method. The measurements below come from a throwaway script, `scripts/proposals/d12-repeatable-method.ts`, which is not wired into the app.

## Decisions (Brian Magazu, 1 Dec 2026)

- **Approved in principle:** the two-check method (shelf check plus stored title read). The rule files retire only after a pilot of the title read matches or beats them on both clients.
- **Now:** Check 1 ships **added on top of** today's rule-file flags (no flag is dropped or downgraded). Opus worker after PR 327 merges.
- **Title read runs through Toolbelt** (Option B): a Toolbelt agent job, as with the FenderTest agent. Marc and Ryan (Apexti) manage the spend at the Toolbelt level. Watson builds the listing read view, the stored-answer table and the fill job, after his launch work.
- **Levels:** a title read with no shelf behind it is Possible. Single-shelf wording: "the product type or the Amazon category is off". Shelf counts are never pooled across clients.

## Recommendation in one paragraph

Replace the per-client rule file with two checks that work the same way for every brand. **Check 1, the shelf check,** compares each listing with the listings it sits beside: the other listings in its Amazon category, the listings with nearly the same title, and (when the client gave one) its catalog category. A listing filed as a different product type than most of its neighbors is flagged. It needs no setup and no new data, it is measured below, and it catches the left-handed Jazzmaster filed as a part, which today's rule file misses. **Check 2, the title read,** has a language model read each title once and say what the product is, so that a pickguard filed as a guitar is caught even when every neighbor is also filed as a guitar. Check 1 alone keeps 23 of Fender's 30 flags and 10 of Ledlenser's 24. Every flag it loses is one only a title read can make, so both checks are needed before the rule files can be retired. Check 2 could not be run from this worker environment (no model key); its figures below are a hand read, labeled as such, and the build starts with a scripted pilot.

## What exists today

Amazon Specs flags Potentially Miscategorized listings from a rule file per client (`data/amazon-type-rules/fender.json`, `ledlenser.json`). Each file lists the brand's kinds of product, the Amazon product types each kind may use, the catalog categories, the title words ("neck", "pickguard", "headband") and the Amazon categories. Someone has to write that file for every new client, and it only knows the words its author thought of.

On today's data (read 1 Dec 2026) the rule file gives:

| Client | Listings | Likely | Possible |
|---|---|---|---|
| Fender | 1,081 | 12 | 18 |
| Ledlenser | 193 | 13 | 11 |

The FDD row records 13 and 18 of 1,098 for Fender and 13 and 11 of 196 for Ledlenser on 30 Nov. The listing counts have moved since; the comparison below uses today's read for both methods.

## The proposed method, in plain language

### Check 1: the shelf check (no setup, no new data)

Think of each group of similar listings as a shelf. Three shelves exist for every listing without anyone setting anything up:

1. **Its Amazon category.** Every listing sits in one Amazon category (Solid Body, Headlamps). If a category holds 5 or more of the brand's listings and more than half are filed as one product type, that type is the shelf's usual type.
2. **Its title twins.** The listings whose product names share at least 60% of their words (the name is the title up to its first comma, dash, "with", "for" or "bundle"). A listing needs 3 or more twins, and more than half of them must share a type.
3. **Its catalog category, when the client gave a catalog.** Same rule as the Amazon category. This is today's catalog-peer signal. It is a boost, not a requirement.

A listing filed as a different product type than its shelf's usual type is flagged. Then one more look at the title decides what is wrong:

- **Wrong category.** If the title names the type the listing is filed under (a "T-Shirt" filed as SHIRT, "Strings" filed as MUSICAL_INSTRUMENT_STRING), the type is right and the Amazon category is the odd one. The words come from Amazon's own type names, so no list is written per client.
- **Wrong type.** Otherwise the shelf's usual type is offered as the likely right type.

**Likely or Possible:**

| Level | When |
|---|---|
| Likely (wrong type) | Two shelves agree on the same other type, and fewer than 5 of the brand's listings share this filing. |
| Likely (wrong category) | The title names the filed type, and 90% or more of the Amazon category is another type. |
| Possible | One shelf only. Or 5 or more listings share the same filing, which reads as a second type Amazon accepts (basses filed as STRINGED_INSTRUMENTS beside guitars filed as GUITARS), not a one-off slip. |

Every flag carries its evidence as counts and links: "843 of 859 listings in Amazon's Solid Body category are filed as GUITARS. 6 of 6 listings with nearly the same title are filed as GUITARS. Amazon files this one as INSTRUMENT_PARTS_AND_ACCESSORIES." The Why cell links to up to three of the neighbors, so the client can check the call on Amazon.

### Check 2: the title read (needed to retire the rule files)

The shelf check cannot see a product that is unlike its whole shelf's type when the shelf agrees with it. A Stratocaster neck filed as GUITARS in Solid Body looks exactly like its 843 neighbors. Today's rule file catches it because someone wrote "neck" into the file. The general replacement is a model that reads the title.

- **What it does.** For each listing, a language model is given the title, the Amazon category and the filed product type, and returns four things: what the product is in a few words, the exact words in the title that say so, the Amazon product type that fits best (chosen from the types Amazon lists), and whether the filed type can hold it (yes, no, unsure).
- **Evidence-linked.** The quoted words must appear in the title exactly, or the answer is thrown away. The Why cell shows them: "The title says "Pickguard". Amazon files it as GUITARS."
- **Reproducible.** The model is not asked on page load. Each title is read once and the answer is stored with the title, the model version and the prompt version. The dashboard shows the stored answer, so the count does not change between visits. A listing is read again only when its title, category or type changes, or when IntoFocus deliberately moves to a new prompt or model version (a logged event, with the before and after counts). Current models do not accept a "temperature zero" setting, so storing the answer is what makes the figure repeatable, not a model setting.
- **Cost.** About 150 tokens in and 160 out per listing when 25 listings share one request. At Anthropic's list prices on 1 Dec 2026 that is about **$0.10 per 1,000 listings** on Claude Haiku 5.5 ($0.10 in, $0.50 out per million tokens), about **$1.90** on Claude Sonnet 5.5 ($2, $10) and about **$3.80** on Claude Opus 5.5 ($4, $20). Batch processing halves each. These are estimates from token counts, not a measured run. Fender's 1,081 listings and Ledlenser's 193 together cost under $5 once on any of the three, then cents a month for changed titles. The pilot picks the cheapest model whose answers hold up.
- **Level.** A title read with no shelf behind it is Possible. A title read and a shelf that agree are Likely. Whether a confident title read alone should be Likely (as "neck filed as GUITARS" is today) is a question for Brian below.

The title read also settles which side is wrong when one shelf disagrees. In three of today's flags the shelf check names the wrong side (see the results).

### Check 3, later: Amazon's own market as a shelf

A brand with one listing in an Amazon category has no shelf there. Of Ledlenser's 29 Amazon categories, 19 hold one listing and 25 hold fewer than 5. What other brands' listings in the same Amazon category are filed as would fill that gap, and so would Amazon's own guide to which product types belong in which category. Neither is stored today (see What is missing). This is not required for launch of the new method.

### What a flag still means

Unchanged from Brian's ruling of 30 Nov: a flagged listing stays judged against the field list for the type it is filed under. The table, the count line ("N likely, M possible of T listings"), the plan item and the CSV keep their shape.

## Measured results: Check 1 against today's rule file

Run on the same three read views the dashboard uses, signed in as the review account, 1 Dec 2026.

| Client | Today (rule file) | Check 1 | Agreed | New | Dropped |
|---|---|---|---|---|---|
| Fender, 1,081 listings | 12 likely, 18 possible | 5 likely, 19 possible | 23 | 1 | 7 |
| Ledlenser, 193 listings | 13 likely, 11 possible | 3 likely, 7 possible | 10 | 0 | 14 |
| Fender, catalog withheld | same | 5 likely, 19 possible | 23 | 1 | 7 |
| Ledlenser, catalog withheld | same | 3 likely, 5 possible | 8 | 0 | 16 |

"Catalog withheld" is the day-one case: the method run as if the client had given no catalog.

### The left-handed Jazzmaster: caught

`B08V185QHD`, Fender American Professional II Jazzmaster Left-handed, Miami Blue. Filed as INSTRUMENT_PARTS_AND_ACCESSORIES in Solid Body. Check 1 flags it **Likely**, likely right type GUITARS: 843 of 859 listings in Solid Body are filed as GUITARS, and 6 of 6 listings with nearly the same title are filed as GUITARS. Today's rule file does **not** flag it: the listing has no catalog row and its title never says "guitar". This is the one new flag, and it is right.

### Agreed (Fender 23, Ledlenser 10): sample and judgment

| Listing | Filed as, in | Today | Check 1 | Judgment |
|---|---|---|---|---|
| `B07XFHJJ1T` American Professional II Telecaster Thinline Electric Guitar | INSTRUMENT_PARTS_AND_ACCESSORIES, Solid Body | Likely, to GUITARS | Likely, to GUITARS (category 843 of 859; twins 48 of 48) | Right. |
| `B09TPVMZ21` Spaghetti Logo T-Shirt | SHIRT, Solid Body | Likely | Likely, wrong category (title says "shirt") | Right, and it names the category as the fault. |
| `B0002DURRG` 150R Pure Nickel Electric Guitar Strings | MUSICAL_INSTRUMENT_STRING, Solid Body | Likely | Likely, wrong category | Right. |
| `B00XZ4CK92` Player II Precision Bass (and 17 more filed STRINGED_INSTRUMENTS) | STRINGED_INSTRUMENTS, guitar categories | Possible | Possible (18 listings share the filing) | Right, same level as today with no rule file saying so. |
| `B004JOWI6W` Torch Storage Pouch | UTILITY_HOLSTER_POUCH, Handheld Flashlights | Likely | Likely, wrong category (title says "pouch") | Right. |
| `B0GHSVNMXB` TAC6R Tactical Rechargeable Torch | TOOLS, Tactical Flashlights | Likely, to FLASHLIGHT | Possible, to FLASHLIGHT (5 of 6) | Right flag. One small shelf, so Possible. |
| `B003AYK4F4` Jaguar/Jazzmaster Upper Slide Switch | INSTRUMENT_PARTS_AND_ACCESSORIES, Solid Body | Likely, category wrong | Possible, offers GUITARS | Right flag, **wrong side**: it is a part in a guitar category. |
| `B0163M9IVA` White Cone for B7, L7, M7 | WALL_PLATE, Handheld Flashlights | Likely, to a filter type | Possible, offers FLASHLIGHT | Right flag, **wrong side**. |
| `B0CWH1V17K` AF8R Work Battery Floodlight | ELECTRIC_LIGHT, Handheld Flashlights | Likely, category wrong | Possible, offers FLASHLIGHT | Right flag, **wrong side**. |

Three of the 33 agreed flags name the wrong side (the type when the category is at fault). All three are single-shelf, so they are Possible, and their Why should read "the type or the category is off" until the title read settles it. Levels match today on 22 of Fender's 23; on Ledlenser 5 of 10 move from Likely to Possible because the shelves are small.

### Dropped (Fender 7, Ledlenser 14): sample and judgment

| Listing | Filed as, in | Today | Why Check 1 misses it |
|---|---|---|---|
| `B00TH94BAK` Mexico Stratocaster Guitar Neck | GUITARS, Solid Body | Likely | Its shelf is GUITARS too. Only the word "Neck" says it is a part. |
| `B005HZ8BJU` 3-Ply 16-Hole Pickguard for '72 Telecaster Custom | GUITARS, Solid Body | Likely | Same. |
| `B09T2RYH46` Gen 4 Noiseless Stratocaster Pickups Bundle | GUITARS, Solid Body | Likely | Same. |
| `B07PN73S6G` Silicone headband type A | FLASHLIGHT, Headlight Assemblies | Likely | The only Ledlenser listing in that category, so no shelf. |
| `B09NNF5WCT` 502260 Charging Station (Charger) | FLASHLIGHT, Battery Chargers | Likely | Same. |
| `B0D2D2T18Z` Charging Station EXC7R | BEAUTY, Charging Stations | Possible | Same. |
| `B0861T6G5X` iF2R LED floodlight | FLASHLIGHT, Job Site Lighting | Possible | That category is split 5 FLASHLIGHT, 5 ELECTRIC_LIGHT, so it has no usual type. |

All 21 dropped flags are correct calls by the rule file, and every one was made from a word in the title or from the client catalog naming a part. None is a case where the rule file was wrong and the shelf check right. **This is the reason Check 1 cannot stand alone.** Fender loses its seven parts filed as guitars. Ledlenser loses 14 accessories, most alone in their Amazon category.

### Check 2, hand read (indicative, not a scripted run)

No model key is available to workers, so the title read was not run. As a stand-in, this worker read the 21 dropped titles and all 193 Ledlenser titles the way the prompt above would.

- **Dropped flags recovered: 20 of 21, by this read.** Each title names its product in plain words (neck, pickguard, pickups, tuning machine, headband, clip, case, adapter, charging station, signal cone, belt snap). The one doubtful case is the iF2R floodlight filed as FLASHLIGHT, which today is only Possible.
- **New on Ledlenser: about 5 more, by this read**, none flagged today. Examples: `B003V1WHFQ` Padded Headlamp Sheath filed as FLASHLIGHT; `B08FBFKHCC` Head lamp filed as ELECTRIC_LANTERN in Multitools; `B078GPZ5W8` Carry Case for H7.2 in Bow Cases; `B09MR127R8` Charging Station for P5R Work in Soldering Stations.
- Fender's 1,081 titles were not all read by hand.

Treat these as a reason to run the pilot, not as results. The pilot's first deliverable is this same table from a scripted, stored run.

## False-positive risk and how the method keeps it low

| Risk | How it is held down |
|---|---|
| A small or mixed shelf points the wrong way. | A shelf needs 5 listings and a type more than half use. A split shelf (Job Site Lighting, 5 and 5) makes no call. One shelf alone is never more than Possible. |
| The type is right and the category is wrong, but the flag says "wrong type". | The title-names-type test moves these to wrong category (shirts, strings, pouches, filters: 6 of 6 right in the measurement). The 3 it missed are Possible and worded as "type or category". The title read settles them. |
| A second type Amazon accepts is called an error. | When 5 or more listings share a filing it is Possible, with the count shown. This reproduced today's level on all 18 Fender STRINGED_INSTRUMENTS listings without a rule file. |
| Short titles match everything. | A product name under 3 words has no twins. Before this guard a listing titled only "Ledlenser" matched 5 flashlights and produced one false flag; with it, none. |
| The model misreads a title or invents a reason. | The quoted words must be in the title or the answer is discarded. A title read alone is Possible. Answers are stored, so a wrong one is fixed once and stays fixed. |
| The count moves between visits. | Check 1 is arithmetic on stored data. Check 2 reads stored answers. |

Measured on both clients: of Check 1's 34 flags, 33 are flags today's approved rule file also makes and the other is the Jazzmaster. **None is a listing that is filed correctly**, by this worker's review. 3 of 34 name the wrong side.

Two limits to say plainly. A brand whose listings are mostly filed wrong in the same way would see its shelf vote for the wrong type; the title read is the guard. And Check 1 was shaped while looking at these two clients, so its thresholds (5 listings, more than half, 60% of words, 3 twins, 90%) should be confirmed on a third client's data before they are called settled.

## What a third client sees on day one (any industry)

No rule file, no catalog, no one at IntoFocus writing word lists. As soon as the listing collector has run:

- Check 1 runs on Amazon category and title twins. An animal-health brand with 300 listings mostly in three or four Amazon categories would get shelves like Fender's, and a dewormer filed under a grooming product type would be flagged with its counts. A brand spread thin across many categories, like Ledlenser, gets fewer shelf flags (Ledlenser, catalog withheld: 8).
- Check 2 runs once over every title, about a dollar or less, and fills the gaps: products unlike their shelf and listings alone in a category.
- When the client later gives a catalog, the catalog shelf adds evidence and moves some flags from Possible to Likely. It never has to be there.
- The table, count line, plan item and CSV are the ones Fender and Ledlenser have (one dashboard for every client).

## What is missing, and who would collect it

| Need | Status | Owner |
|---|---|---|
| Amazon category, product type, title for listings on the Specs tab | Stored and readable: `canvas_spec_readiness`, `canvas_amazon_product_types`. Used for every figure above. | none |
| The same three fields for **every** tracked listing | Stored in `command.fmic_listing_content` and `ledlenser.listing_content` (3,797 and 941 rows by the product-type view) but title and category are exposed only for the 1,081 and 193 on the Specs tab. More listings make more shelves reach 5. | Additive view (below). |
| Amazon category ID and full category path | Stored in the Ledlenser listing table (`category_id`, `category_path`, `category_tree`) per its migration; not exposed in any read view. Could not confirm for Fender's table. A parent-category shelf would help brands spread thin. | Additive view; Watson to confirm Fender's columns. |
| Stored title reads | Does not exist. | New table and a small job that fills it. Watson owns collectors and the database. |
| Other brands' listings per Amazon category, or Amazon's category-to-type guide (Check 3) | Not collected. | Watson. Later. |

**What this worker could not read.** `SUPABASE_DB_URL` is not set in this environment, so nothing was read directly from the database. All reads went through the three dashboard views as the review account. The underlying listing tables, and so the category path and the listings outside the Specs tab, were not read. The Amazon "item type keyword" is readable and was profiled as a possible fourth shelf; it tracks the Amazon category almost one for one on Fender and is noisy on Ledlenser (foreign-language values), so it is left out.

## Build estimate (Opus worker, after approval)

| Step | What | Size |
|---|---|---|
| 1 | Pilot script: run the title read over both clients with stored answers, produce the agreed, new, dropped table for Check 1 plus Check 2, and a 50-listing reviewed sample per client. Brian reviews before step 3. Needs a model key for the job. | 1 worker session |
| 2 | Check 1 in the product: a new `lib/findability` module beside the existing ones, unit tests from this proposal's cases, same table and copy. Rule file still runs; the new flags are shown beside it for comparison in a test, not on screen. | 1 worker session |
| 3 | Check 2 in the product: storage, the fill job, read path, evidence links, levels. Then switch the finding to the new method and remove the rule files and their loader once the pilot matches. FDD D-12 and TDD updated in the same pull request. | 1 to 2 worker sessions, plus Watson for the table and job |

About 3 to 4 worker sessions in all. Step 2 can ship alone if Brian wants the Jazzmaster class of flag sooner; the rule files stay until step 3.

**Database changes it would need (described only; none created here):**

1. **Additive read view**, one per client schema, for example `canvas_listing_filing`: one row per tracked listing with `asin`, `title`, `product_type`, `amazon_category`, `amazon_category_id`, `amazon_category_path`. It reads the existing listing tables, alters nothing, and follows the same grants as `canvas_amazon_product_types`. Additive, so an agent may apply it after Brian approves.
2. **New table plus read view for the title reads**, client-keyed like the set-aside tables: `asin`, the title read, `what_it_is`, `quoted_words`, `best_type`, `fits_filed_type`, `model`, `prompt_version`, `read_at`. Creating a table is additive, but a job that writes to production is Watson's to own and run. Workers would not write to it.

Neither exists and neither was created.

## Questions for Brian

1. **Approve the two-check method?** Shelf check plus stored title read, replacing the rule files once the pilot matches or beats them.
2. **May the title read use a language model**, at roughly $0.10 to $4 per 1,000 listings once, with answers stored? If not, the alternative is one shared word list for all clients, which is less setup than today but is still a list someone maintains.
3. **Level for a title read with no shelf behind it:** Possible (proposed), or Likely when the model answers a firm "no" (which would keep "neck filed as GUITARS" at Likely as it is today)?
4. **Check 1's stricter Likely.** Two shelves must agree. That moves 5 Ledlenser flags and 1 Fender flag from Likely to Possible until the title read is live. Acceptable in the interim, or hold step 2 until step 3 is ready?
5. **Wording for a single-shelf flag:** "The product type or the Amazon category is off" in place of naming a likely right type?
6. **Ship step 2 alone first?** It adds the Jazzmaster flag now and costs nothing to run.
7. **Pooling across clients.** A shelf could count listings from all IntoFocus clients in the same Amazon category (counts only, no names). It helps thin catalogs but touches client isolation. Proposed: no, use Amazon's market data (Check 3) instead. Confirm.
8. **Who supplies the model key** and owns the fill job: Watson?

## How to rerun the measurement

```
node --experimental-strip-types --import ./scripts/register-alias.mjs \
  --import ./scripts/register-ts-extensions.mjs scripts/proposals/d12-repeatable-method.ts
```

It needs `NEXT_PUBLIC_SUPABASE_URL`, the anon key, `IFAI_REVIEW_EMAIL` and `IFAI_REVIEW_PASSWORD`. It sends read requests only. The method inside it takes rows and never sees a client key; the only client names in the file are the list of which data to measure and the rule files it compares against.
