# Store data sample test: Google Shopping (X-38) and TikTok Shop (X-39)

Google Shopping half rerun on 8 Dec 2026, with a barcode retest and automatic-matcher test on 9 Dec (Worker 37.4) on IntoFocus's own DataForSEO account, 25 products per client instead of the survey's 50. First attempt on 3 Dec was blocked (see the end). TikTok Shop was not run. Steps 3 and 5 of [the services survey](store-data-services-survey.md) (Merchant Center, TikTok seller account) need the clients and were skipped. Raw files: [docs/store-data-sample-test/](store-data-sample-test/).

## Answer

**Partly. The seller data is good; finding the right product is not yet.** Once DataForSEO's Google Shopping API is pointed at the right product, it returns every seller with price, stock and often a rating, for about a quarter of a cent per product. But it did not find the right product reliably:

- **Search by GTIN did not work at all.** 0 of 22 GTIN searches returned the right product. Google treats the number as a plain word, so results were unrelated (running shoes, a game console, hand cleaner). The survey's plan of "GTIN first" does not hold.
- **Search by title found a right-model product for 12 of 25 Fender and 15 of 25 Ledlenser.** The rest returned nothing (1 Fender, 8 Ledlenser) or a different model (12 Fender, 2 Ledlenser), for example a Tom DeLonge Strat search returning an American Ultra II.
- **Where the match was right, the data was useful:** 12 of 12 Fender and 14 of 15 Ledlenser matched products had sellers, and every seller row carried a stock status.

So X-38 can be built on DataForSEO for seller, price and stock data, but matching by barcode or plain title is not enough. See the 9 Dec update below for the automatic matcher that replaces it. Brian Magazu decides.

Part of the miss rate probably comes from our sample. Many Fender picks are discontinued signature models (Eric Clapton, Jeff Beck) that Google may no longer list, and Amazon titles are written by third-party sellers.

**Update, 9 Dec: an automatic matcher fixes most of the matching problem.** Brian Magazu does not want a one-time expert match job, because catalogs change. Instead of GTIN, the matcher scores each Google Shopping candidate on brand, title and model-code agreement and a price band against MAP, and runs again on every check. On these 50 products it auto-accepted 27, of which 25 were the right model and 2 wrong (93%), sent 2 to an expert, and found nothing for 21. Details in "Barcode retest and automatic matcher" below. This was tuned on the same 50 it was measured on, so expect a lower figure on new products.

**Update, 9 Dec (Worker 38.4): on 60 products it had not seen, the matcher is 87% right, not 93%.** It accepted 45 of 60 and 39 of those were the right model: Fender 22 of 25 (88%), Ledlenser 17 of 20 (85%). It found 39 of the 52 products where a right listing exists (75%): Fender 22 of 25, Ledlenser 17 of 27. Five of the six wrong accepts are one pattern that can be fixed. Below MAP, new-condition US sellers only: 15 of 22 Fender and 12 of 17 Ledlenser right matches. But for 13 of the 15 Fender products, fender.com sells at the same price. See "Unseen-products test" below.

**Update, 9 Dec (Worker 38.13): with a narrow variant rule, the matcher was right on 18 of 21 accepts on 40 fresh products (86%).** Without the rule it would have been 17 of 24 (71%). Fender 13 of 15, Ledlenser 5 of 6. Recall was 13 of 17 for Fender and 5 of 18 for Ledlenser. Below MAP, new-condition US sellers, with MAP treated as current: Fender 32 of 47 and Ledlenser 27 of 38 right matches across all samples. See "Variant rule and recheck" below.

Cost: **$0.24** for the 8 Dec run (budget cap was $5) and **$0.08** for the 9 Dec retest. Run time: **about 42 minutes**, because the standard queue returns results in minutes, not seconds.

## Results per client and store

N is out of 25 products per client. "Matched" means a right-model product by title, checked by eye (exact model, or the same model in another colour or kit: 9 + 3 Fender, 11 + 4 Ledlenser). Seller figures are for matched products only.

| Measure | Fender, Google | Fender, TikTok | Ledlenser, Google | Ledlenser, TikTok |
| --- | --- | --- | --- | --- |
| Products found (right model) | 12 of 25 (9 exact, 3 other colour or kit) | Not run | 15 of 25 (11 exact, 4 close variant) | Not run |
| Found by GTIN | 0 of 14 with a stored GTIN | Not run | 0 of 8 with a stored GTIN | Not run |
| Found by title | 12 of 25 | Not run | 15 of 25 | Not run |
| Wrong product returned | 12 of 25 | Not run | 2 of 25 | Not run |
| Nothing returned | 1 of 25 | Not run | 8 of 25 | Not run |
| Sellers per matched product | median 3.5, range 1 to 10 | Not run | median 7, range 0 to 10 (1 of 15 had none) | Not run |
| Amazon among the sellers | 0 of 12 | Not run | 0 of 15 | Not run |
| Brand's own store among the sellers | 3 of 12 (fender.com) | Not run | 9 of 14 with sellers (Ledlenser USA) | Not run |
| Price below MAP on Google Shopping | 8 of 12 matched have a seller below MAP (MAP from 5 Oct) | Not run | 9 of 14 matched with sellers have a seller below MAP | Not run |
| Stock filled | 66 of 66 seller rows | Not run | 83 of 83 seller rows | Not run |
| Rating filled | 26 of 66 seller rows; 5 of 12 on the product | Not run | 26 of 83 seller rows; 9 of 15 on the product | Not run |
| Manual check | See below (5 of 5 checked; 3 clean) | Not in scope | Included in the 5 | Not in scope |
| Cost | $0.24 for both clients | $0 | included | $0 |
| Run time | about 42 minutes for both clients | Not run | included | Not run |

Notes on the table:

- **Seller rows top out at 10 per product.** The API returned at most 10 sellers on every product, so "median 7" may undercount for popular products.
- **Amazon never appears.** Google Shopping did not list Amazon as a seller on any matched product, so it cannot serve as the Amazon price check.
- **Seller names are mostly marketplaces and retailers:** Reverb, Guitar Center, Sweetwater and Musicians Friend for Fender; for Ledlenser, many Walmart marketplace sellers, Endurance Store and Hardhatgear.
- **Below MAP counts any listing, including used, marketplace and non-US-market items.** Eyeballing showed used guitars and overseas listings inside the below-MAP count (see manual check). Fender's MAP is from 5 Oct, two months old, so some of those gaps may be MAP changes. Ledlenser's MAP was checked 4 Nov to 2 Dec.
- **Stock is filled on every row but most values are "in stock":** 246 in stock, 19 out of stock, 6 backordered, 3 pre-order.
- **Rating** is missing on more than half of seller rows, mostly small marketplace sellers.

## Manual check (5 matches against product title)

| Product | Result |
| --- | --- |
| Fender American Vintage II 1966 Jazzmaster | Right model. Sellers are Reverb and eBay; one eBay listing is a different colour. |
| Fender Kurt Cobain Jaguar, 3-Color Sunburst | Right model, but sellers mix new, used and Japan-market listings (prices from $1,776 to $3,200). |
| Ledlenser HF6R Core Headlamp | Right model. Ledlenser USA, retailers and distributors; clean. |
| Ledlenser H7R Pro Headlamp | Right model. Ledlenser USA and InWild at $116.53 against a $149.95 MAP. |
| Ledlenser Kidbeam4 Mini Flashlight | Right model, but one seller price ($17.73) looks like a different pack or market against others at $105 to $115; not trusted. |

Three checked cleanly (Jazzmaster, HF6R, H7R Pro). Two need a human to filter the sellers (Cobain, Kidbeam4). GTINs were not in the matched items, so the check is by title.

## Barcode retest and automatic matcher (9 Dec)

Run to answer: does any barcode format work, and can matching run by itself as catalogs change? 76 more searches, same account and settings.

### Barcode formats (22 products with a stored GTIN)

The Products endpoint takes only a search keyword (plus price range, sort and depth). It has no GTIN or product-ID parameter, and a request with a `gtin` field is refused. The sibling Sellers and Product Info endpoints take Google's own product ID, which only a search returns. So a barcode can only go in as a keyword, and Google's shopping search does not treat it as a product code. "Right" below means the right model appeared anywhere in the 40 results, checked by eye. In most cases it was buried among unrelated items, so it could not be used without a title check anyway.

| Format sent | Right model found, of 22 | Notes |
| --- | --- | --- |
| 12-digit UPC (8 Dec run) | 0 of 22 | Unrelated items (shoes, hand cleaner). |
| 13-digit EAN (leading 0) | 0 of 22 | 21 of 22 returned unrelated items; 1 returned nothing. |
| 14-digit GTIN | 2 of 22 | Fender Eric Clapton and Jeff Beck Stratocasters, mixed in with unrelated items. 4 searches returned nothing. |
| "Brand" + 12-digit UPC | 1 of 22 | Fender 1966 Jazzmaster. For the other Fender products it returned amps and car fenders; for Ledlenser it returned other Ledlenser headlamps (H5R) rather than the product. |

Best case is 3 of 22 distinct products across all four formats. **A barcode is not a reliable key on Google Shopping search.**

Model code (10 Ledlenser products, query "Ledlenser" + model, for example "Ledlenser P7R"): the right model appeared for 4 of 10 and not at all for the other 6 (the results were unrelated tools or other brands). Fender titles carry no manufacturer part number, and none is stored, so the "Fender 0144502500" style search was not run. Model codes help as a scoring signal, not as a lookup.

### The matcher

For each Amazon product, take every candidate Google Shopping product returned by the title, short-title, model-code and barcode searches, and score each:

1. **Brand must match** (Fender or Squier; Ledlenser or Led Lenser). Otherwise the candidate is dropped.
2. **Title overlap:** how much of the candidate's title is explained by ours, ignoring colours and filler words.
3. **Model-code and year check:** a model code or year in our title (H7R, AF12R, 1966) that is missing from the candidate subtracts heavily; extra model words in the candidate subtract lightly.
4. **Price band:** the candidate's median listed price must fall between 0.45 and 1.3 times MAP, or its score drops.
5. **Decision:** score 0.6 or more is accepted automatically; 0.35 to 0.6 goes to an expert; below that, no match.

It re-runs on each check, so new or changed products are matched again; a stored match is kept only while it still scores high enough. Only the ambiguous few reach an expert.

| Outcome on the 50 | Fender | Ledlenser | Both |
| --- | --- | --- | --- |
| Auto-accepted | 11 of 25 | 16 of 25 | 27 of 50 |
| Auto-accepted and right model (exact, or same model in another colour or kit) | 11 of 11 | 14 of 16 | 25 of 27 |
| Auto-accepted and wrong | 0 of 11 | 2 of 16 | 2 of 27 |
| Sent to an expert | 0 of 25 | 2 of 25 | 2 of 50 |
| No match found | 14 of 25 | 7 of 25 | 21 of 50 |

- **The 2 wrong accepts** are both Ledlenser: "HF6R Work" matched to a generic HF6R page, and "H7R" matched to the older H7R.2. Both are cases where our title names a variant the candidate does not.
- **Sent to an expert:** H19R Core against an H19R Pro page (a true mismatch, correctly held back) and a P2R pen light (unclear).
- **Of the 21 with no match,** 3 had a right-model product somewhere in the earlier searches that the matcher scored too low or never saw (a Tom DeLonge Stratocaster, a Squier Sonic Mustang, an Affinity Stratocaster pack). The other 18 had no right-model product in any search, as before (for example discontinued Fender models and several Ledlenser headlamps).
- **Caveat:** the thresholds and the model-code check were set while looking at these 50, and the matcher only saw the first 10 results of the earlier searches. Treat 93% as an upper estimate until it is run on products it has not seen.
- **Judged by eye:** the "right" label is my own check against the product title, not an independent check.

The retest cost $0.08 and took about 20 minutes. Raw searches: [dataforseo/barcode-retest.json](store-data-sample-test/dataforseo/barcode-retest.json); matcher decisions: [dataforseo/matcher-output.json](store-data-sample-test/dataforseo/matcher-output.json).

## Unseen-products test (9 Dec, Worker 38.4)

### Short answer

**Ship the matcher's auto-accepts to clients as N of M, after one narrow fix and a recheck.** On 60 products it had never seen, it was right 87% of the time when it accepted a match (39 of 45). That is below the 93% from the tuning set, as expected. Five of the six wrong accepts have the same cause. Our title names a variant (Pro, RGB, Junior), and the matcher accepted the plain model's page even though the variant's own page was in the same results. A rule that treats variant words like model codes should fix most of them. That is a retune, so it must be measured on another fresh sample before it ships. Brian Magazu decides the bar.

**"Below MAP" cannot go to Fender as it stands.** 15 of the 22 right Fender matches have a new-condition US seller below MAP. For 13 of those 15, fender.com sells at the same price. That points to a sitewide December price or a MAP column that no longer matches Fender's policy, not to dealers breaking MAP. Only 7 of the 22 have a US seller below both MAP and fender.com's own price, and one of those is lower by 17 cents. Ledlenser looks different: 12 of 17 are below MAP, and Ledlenser USA is at the same price for only 2 of them.

### Method

- **Sample.** 30 Fender and 30 Ledlenser Amazon products from production (`command.fmic_retail_buybox_map` and `ledlenser.retail_buybox_map`, joined to the listing-content tables; SELECT only). The sample took products with a MAP price and a title, left out the 50 tuning products, and ordered them by `md5('x38-unseen-2026-12-09' || asin)`. **Seed: `x38-unseen-2026-12-09`.** Rerunning that query returns the same 60 products. List: [unseen/sample.tsv](store-data-sample-test/unseen/sample.tsv).
- **Searches.** The same searches as the 9 Dec test, run through DataForSEO's Google Shopping API (US, English, standard queue, depth 40):
  - full title for all 60;
  - short title (first 7 words) for the 27 products whose full-title top result was another brand or empty;
  - "Ledlenser" + model code for 29 Ledlenser products;
  - three barcode forms (EAN-13, GTIN-14, brand + UPC-12) for the 25 products with a stored GTIN.
  
  191 searches in all, then sellers for the 45 auto-accepted matches.
- **Matcher.** PR 351 committed the matcher's decisions but not its code. I rebuilt it from the rules in "The matcher" above as [scripts/x38-matcher.py](../scripts/x38-matcher.py). Its penalty weights were read off the recorded scores, not retuned: −0.15 per extra candidate word, −0.4 per missing model code or year, −0.3 outside the price band, and 0 on a conflicting code. Replayed on the 50 tuning products from the stored search files, it reproduces 45 of 50 recorded decisions. Three of the 5 differences are candidates that the stored files do not contain (the earlier run saw more than was saved). In the other 2, the rebuild accepts a right model that the original held back. If anything, the rebuild is slightly more willing to accept. It ran unchanged on the 60.
- **Hand check.** Each match was compared with our Amazon title, part number and MAP, using the same rule as before: "right" means the same model, including another colour or accessory kit. For recall, I read every brand-matching result returned for each product to see whether a right listing existed at all. One judge, so the labels are my reading, not an independent check. Verdicts with reasons: [unseen/hand-check.tsv](store-data-sample-test/unseen/hand-check.tsv).
- **Below MAP.** Seller rows of the right auto-accepted matches. A row counts when it is new and US:
  - new: no "Pre-owned" condition, and no used, refurbished, open box, B-stock or demo wording;
  - US: no non-US domain or listing wording. By hand, I also excluded the Tradeinn group's "US" storefronts (direct-running, endurance-store, sports-district, tripnbikers, sneakin, trek-expert and others, which ship from Spain) and eibabo (Germany).
  
  Base price before shipping is compared with the MAP column. The same rule was rerun on the 8 Dec seller rows for comparison ([scripts/x38-below-map.py](../scripts/x38-below-map.py)).

### Matching results

| Measure | Fender | Ledlenser | Both | Tuning 50 (for comparison) |
| --- | --- | --- | --- | --- |
| Auto-accepted | 25 of 30 | 20 of 30 | 45 of 60 | 27 of 50 |
| Accepted and right (precision) | 22 of 25 (88%) | 17 of 20 (85%) | 39 of 45 (87%) | 25 of 27 (93%) |
| Products where a right listing exists in the results | 25 of 30 | 27 of 30 | 52 of 60 | not measured this way |
| Right listing found and accepted (recall) | 22 of 25 (88%) | 17 of 27 (63%) | 39 of 52 (75%) | |
| Sent to an expert | 1 (right model) | 4 (3 right model, 1 generic page) | 5 of 60 | 2 of 50 |
| No match | 4 | 6 | 10 of 60 | 21 of 50 |
| Right listing exists but missed | 2 | 7 | 9 | |

Accept rate rose from 54% (27 of 50) to 75% (45 of 60). This sample has more current catalog items (Player II, Classic Vibe, HF4R) and fewer discontinued signature models.

**The six wrong accepts:**

| Our product | Accepted | Cause |
| --- | --- | --- |
| Ledlenser HF4R Pro | plain HF4R | Variant word missing from candidate; the Pro page was in the results |
| Ledlenser HF7R RGB | plain HF7R | Same; the RGB page was in the results |
| Ledlenser H9R Pro | plain H9R | Same; the H9R Pro page was in the results |
| Squier Affinity Stratocaster Jr. HSS | full-size Affinity Stratocaster HSS | Same ("Jr." vs "Junior"); Junior pages were in the results |
| Fender Player II Modified Telecaster SH | Player II Modified Stratocaster | Body type swapped; no Telecaster SH in any result |
| "1969 Fender Jaguar in Candy Apple Red" (part number says American Vintage II 1965 Stratocaster) | a vintage 1969 Jaguar at about $10,199 | Our Amazon title is wrong; the matcher trusted it. The price check cut 0.3 but the score stayed at 0.7 |

**The nine misses** (a right listing was in the results but not accepted; the wrong accepts above make up the rest of the recall gap):
- four that a variant-word rule would not fix:
  - "Kidbeam 4" written with a space;
  - an AF2R Work outscored by an AF4R;
  - a left-handed Classic Vibe Telecaster bundle scored 0.18;
  - a Kidled2 whose Amazon title has no model name;
- one cut by the price band: HF6R Core at $91.76 against a $90.94 ceiling;
- four sent to an expert with the right model, or a near one, on top: Custom Telecaster FMT HH, HF8R Core, P6R and P7.

### Below MAP, new-condition US sellers only

| Measure | Fender, unseen | Ledlenser, unseen | Fender, 8 Dec rows recomputed | Ledlenser, 8 Dec rows recomputed |
| --- | --- | --- | --- | --- |
| Right matches with sellers | 22 | 17 | 12 | 14 |
| Any listing below MAP (the 8 Dec method) | 15 | 16 | 8 (as reported) | 9 (as reported) |
| New-condition US seller below MAP | **15** | **12** | **6** | **9** |
| ...and the brand's own store is also below MAP | 13 of 15 | 2 of 12 | 3 of 6 | 4 of 9 |
| New US seller below MAP and below the brand store's price (or brand store not listed) | 7 | 10 | | |
| Below-MAP rows dropped as used or non-US | 1 used, 1 non-US | 18 non-US | 3 used | 9 non-US, 1 used |

- **Compared with 8 Dec:** filtering to new-condition US sellers changes little in product counts:
  - Fender drops from 8 to 6 of 12, because 2 products were below MAP only through used listings.
  - Ledlenser stays at 9 of 14. The rows dropped were Tradeinn and eibabo storefronts, but each of those products also had a US seller below MAP.
  
  The filter matters more for the seller list than for the count. On the unseen set it removed 18 Ledlenser rows, mostly Tradeinn storefronts.
- **Sellers below MAP, unseen set.**
  - Fender: Guitar Center 14, Musician's Friend 14, fender.com 13, Music & Arts 12, Sweetwater 11, Reverb 11, Fuller's Guitar 5, and others. These are Fender's main authorized dealers, mostly priced the same to the cent as fender.com.
  - Ledlenser: InWild US 12 rows on 8 products, Ledlenser USA 2, B&H 2, and single rows from DK Hardware, House of 1000 Kolors, Foggy Forest Outdoors, Central Florida Archery, Hardhatgear, Equipment Leader and one eBay seller.
- **Why Fender's figure needs a check before it is shown.** When the brand's own store and every major dealer sell at the same price below the MAP column, the likely causes are a December promotion or a MAP column that does not match Fender's current policy. Dealers breaking MAP is unlikely. The 9 Dec decision treats the 5 Oct MAP as current, so this needs a Fender contact to confirm. Until then, the cleaner figure is "below MAP and below fender.com": 7 of 22. Most of those are a few dollars apart, for example $791.82 against $791.99.
- **InWild US** is labelled US in Google Shopping. I did not confirm where it ships from. It accounts for most of Ledlenser's below-MAP rows.

### Recommendation

1. **Ship the matcher as N of M, auto-accepts only.** At 87% right on unseen products, a client-facing "matched 45 of 60" with a clear way to flag a wrong match is defensible. Expert-review and no-match products are not shown as matched.
2. **Make one narrow rule change first, then recheck on a new seeded sample.** Treat variant words (Pro, Core, Signature, Work, RGB, Junior or Jr, SH, and the body names Telecaster, Stratocaster, Jaguar, Jazzmaster) like model codes: missing from the candidate means a heavy penalty, and present in the candidate but not ours means a conflict. That addresses 5 of the 6 wrong accepts. It is a retune, so the 87% above no longer holds once the rule changes. The recheck costs about $0.25.
3. **Do not drop it.** Matching cost $0.19 for 60 products, and the seller data on right matches is rich: 337 seller rows for 45 products.
4. **Hold Fender below-MAP until MAP is confirmed,** or show it only where a seller is below both MAP and the brand's own store price. Route this to Brian Magazu.

Cost: **$0.236** (searches $0.191, sellers $0.045). DataForSEO balance $48.839 before, $48.603 after; the cap was $3.00. Run time: about 42 minutes for searches; one task took about 25 minutes in the standard queue. Raw files: [unseen/searches.json](store-data-sample-test/unseen/searches.json), [unseen/matcher-output.json](store-data-sample-test/unseen/matcher-output.json), [unseen/sellers.json](store-data-sample-test/unseen/sellers.json), [unseen/below-map-unseen.json](store-data-sample-test/unseen/below-map-unseen.json), [unseen/below-map-earlier-recomputed.json](store-data-sample-test/unseen/below-map-earlier-recomputed.json).

## Variant rule and recheck (9 Dec, Worker 38.13)

### Short answer

**The variant rule works: on 40 fresh products the matcher was right on 18 of 21 accepts (86%), against 17 of 24 (71%) without the rule.** Per client: Fender 13 of 15 (87%), Ledlenser 5 of 6 (83%). On the fresh sample the rule removed 5 wrong Ledlenser accepts, cost no right accept, and changed nothing for Fender. The 3 wrong accepts left have other causes:

- a one-letter variant ("Sonic Stratocaster HT H"), which the matcher ignores;
- a price check too weak to stop a $4,199.99 listing against a $679.99 MAP;
- an older generation ("P5.2" read as "P5").

**Recall is the weak side, mainly for Ledlenser.** The matcher found and accepted the right listing for 13 of 17 Fender products and 5 of 18 Ledlenser products where one existed. Most Ledlenser misses were sent to an expert (6) or scored low on extra words such as "Work Area Light" (4).

**Below MAP, new-condition US sellers, MAP treated as current:** Fender 11 of 13 right matches, Ledlenser 4 of 5. Across all three samples, Fender is 32 of 47 and Ledlenser 27 of 38.

Spend **$0.135**: DataForSEO balance $48.603 before, $48.468 after; the cap was $0.50.

### The rule

If our title and a candidate's title do not carry the same variant words, the candidate scores 0, as with a conflicting model code. A candidate with the right variant then wins. Weights and thresholds are unchanged.

| Client | Variant words |
| --- | --- |
| Fender | HSS, HH, FMT, SH, Jr (Junior), Classic, Modified |
| Ledlenser | Pro, Core, Signature, RGB |

The words come from the 739 catalog titles with a MAP price (632 Fender, 107 Ledlenser), not from the test samples ([scripts/x38-variant-words.py](../scripts/x38-variant-words.py), [recheck/catalog-titles.tsv](store-data-sample-test/recheck/catalog-titles.tsv)). A word qualifies when it meets all of these:

- **Minimal pair.** Two catalog model names differ only by that word, for example "H7R" and "H7R Pro".
- **Different prices.** The two models have no MAP price in common.
- **More than one model.** It appears in at least 2 model names.
- **Not a product type or body name.** Product-type words (headlamp, torch, bass) and body names (Stratocaster, Telecaster) are excluded, because retailers add, drop or shorten them.

**One change after seeing results.** The first derivation had no price condition. It gave 19 words. In the replay, descriptive words such as "Mini", "Pocket" and "Warm" rejected right listings. Requiring different MAP prices removed those words and left the 11 above. So the replay figures below were seen while the rule was set. Only the fresh 40 is a clean measurement.

### Replay and fresh sample

Same standard for every set: "right" means the same model, including another colour or accessory kit. The plain model's page for a named variant is wrong, as on the unseen 60. Under that standard, 3 tuning accepts that the 9 Dec judge counted as right are wrong: FMT HSS for HSS, plain HF6R for HF6R Core, and plain H9R for H9R Signature. Recall counts products whose right listing was accepted, out of those where a right listing appears in the results.

| Set | Fender precision, before → after | Ledlenser precision, before → after | Recall after (Fender, Ledlenser) |
| --- | --- | --- | --- |
| Tuning 50 (rebuilt matcher) | 11 of 12 → 12 of 12 | 12 of 14 → 13 of 13 | right accepts 23 → 25 |
| Unseen 60 | 22 of 25 → 22 of 23 | 17 of 20 → 19 of 19 | 22 of 25, 19 of 27 (was 22 of 25, 17 of 27) |
| **Fresh 40** | 13 of 15 → 13 of 15 | 4 of 9 → **5 of 6** | 13 of 17, 5 of 18 |

**Unseen 60 after the rule: 41 of 42 right (98%), recall 41 of 52 (79%).**

- **Fixed (4).** HF4R Pro and HF7R RGB are now matched to their own pages. Affinity Stratocaster Jr. and Telecaster SH are no longer accepted.
- **Still wrong (1).** The mis-titled 1969 Jaguar.
- **Lost (1).** H9R Pro is no longer accepted, because its right page ends in "2026" and the existing code rule reads that as a conflicting year. It had been a wrong accept, so recall does not drop.

**No new wrong accept on any set.** The full list of changed decisions, with verdicts, is in [recheck/replay.tsv](store-data-sample-test/recheck/replay.tsv).

**Fresh sample.** 20 Fender and 20 Ledlenser Amazon products, drawn with the same query as the unseen test, excluding the 110 products already used. Seed `x38-recheck-2026-12-09`, ordered by `md5(seed || asin)` ([recheck/sample.tsv](store-data-sample-test/recheck/sample.tsv)). The searches were the same: 112 searches, then sellers for the 21 accepts. Each match was checked by hand, one judge ([recheck/hand-check.tsv](store-data-sample-test/recheck/hand-check.tsv)). The rule's only cost on the fresh sample was a TAC7R flashlight: our title lists "RGB Light" as a feature, so the right listing was rejected instead of going to an expert.

### Below MAP, new-condition US sellers, MAP treated as current

The 9 Dec decision applies here. There is no exclusion when the brand's own site has the same price. The brand-store count is shown for information only.

| Set | Fender | Ledlenser | Brand's own store also below MAP |
| --- | --- | --- | --- |
| Tuning 50 (8 Dec rows, right model) | 6 of 12 | 9 of 14 | fender.com 3, Ledlenser USA 4 |
| Unseen 60, after the rule | 15 of 22 | 14 of 19 | fender.com 13, Ledlenser USA 2 |
| Fresh 40 | 11 of 13 | 4 of 5 (1 has no sellers) | fender.com 9, Ledlenser USA 0 |
| **All** | **32 of 47** | **27 of 38** | |

- **Fender.** The same dealers set the price on every sample: Guitar Center, Musician's Friend, Sweetwater, Reverb, Music & Arts and fender.com, usually at about 10% under MAP. On the fresh 40 that is $449.99 against $499.99 on Classic Vibe models, and $1,394.99 against $1,549.99 on American Professional Classic.
- **Ledlenser.** The rows are mostly small sellers: InWild US, DK Hardware, House of 1000 Kolors, BrightGuy and eBay sellers.
- **Non-US filter.** One Spanish shop (pescaencastellon.com) was added to the non-US list. It did not change any count.

Raw files: [recheck/](store-data-sample-test/recheck/) holds `searches.json`, `matcher-output.json`, `sellers.json` and the `below-map-*.json` files. The unseen 60 rerun with the rule is in `unseen-replay/`, with sellers for the two new picks.

### Next fixes (not made; each is a retune that needs its own recheck)

1. **Price band.** Treat a candidate priced at more than about 3× MAP as no match. Two wrong accepts so far are listings at about 4× and 6× MAP.
2. **Model-code parsing.** Keep generation suffixes ("P5.2", "H7R.2") as part of the code. Do not read a trailing "2026" in a candidate title as a conflicting year.
3. **Ledlenser recall.** Score extra words that are generic ("Work Area Light", "Worklight", "Rechargeable", part numbers) more lightly.

## Decisions recorded (9 Dec, from Brian Magazu)

- **Ship the matcher as N of M, accepted matches only**, after one narrow variant rule and a recheck on a fresh seeded sample (done above).
- **Fender below-MAP is shown.** The MAP list is assumed current. A client can ignore a sale, and a mismatch prompts them to update the list with us. Below-MAP findings are not held back because the brand's own site has the same price. This replaces recommendation 4 of the unseen test.

- **Below MAP counts only new-condition US sellers.** The 8 Dec "below MAP" figures count any listing, including used and overseas ones, so they overstate; they have not been recomputed.
- **Fender's MAP list is treated as current.** There is no newer official list, per Fender colleagues, so the 5 Oct prices stand.
- **Assume no Merchant Center access from Fender.** Ledlenser's access is pending.
- **No one-time expert match job.** Matching must run automatically and survive catalog changes; an expert sees only the ambiguous few.

## What this run did

For each of the 50 products ([products.csv](store-data-sample-test/products.csv)), in the DataForSEO Merchant Google Shopping API, United States, English, standard queue:

1. **Search by GTIN** where one is stored (22 of 50). Zero-padded 14-digit codes returned nothing in a test, so the 12-digit form was sent. Results were unrelated products.
2. **Search by cleaned title** for products with no GTIN, and for GTIN searches that returned something unrelated.
3. **Second title search with a shorter title** (first 7 words) for 35 products where the first result was a different brand or nothing. This added 26 candidate products. Each match then had to name the right brand; I then checked model by eye.
4. **Sellers and Product Info** for each matched product.

The first two steps matched 0 right-model products by GTIN. Every right-model match came from a title search; 11 of the 27 right-model matches came from the full title and 16 from the shorter one.

Not run: the SerpApi comparison (that account is out of searches), TikTok Shop, Merchant Center, the one-week repeat.

## What this means for X-38

- **Use the automatic matcher, not GTIN and not a one-time expert job.** Title matching alone was a coin flip; with brand, model-code and price checks it accepted 27 of 50 at 93% right, and the rest wait for an expert or a better search. Re-run it on every check so catalog changes are picked up.
- **Brands with Merchant Center access are the clean route.** Ledlenser's access is pending; with it, the match is exact because the product is the brand's own.
- **Sellers need filtering.** Used items, marketplace sellers and overseas listings need to be separated from authorised retailers before "below MAP" is shown to a client. A match of the right model with 10 sellers is not yet a list of MAP violations.
- **The cost is small.** $0.24 for 50 products across two passes, in line with the survey's estimate of about $0.004 per product per check once matches are stored (repeat checks skip the search).
- **Delay is real.** About 20 minutes for a batch of 50 products through the standard queue; the survey's faster priority queue costs double and was not tested.

## Open questions

1. Is a matcher that auto-accepts at about 93% right, and sends the rest to an expert, accurate enough for X-38? Tested 9 Dec on 60 unseen products: 87% right (39 of 45), 75% recall; see "Unseen-products test". Decided 9 Dec: ship accepted matches as N of M after the variant rule. With the rule, 86% right on 40 fresh products (18 of 21); see "Variant rule and recheck".
2. Ledlenser's Merchant Center access is pending; it would give exact matches for its own products. Fender is assumed to grant none.
3. "Below MAP" counts only new-condition US sellers (decided). Condition and country need to be read from the seller rows; the 8 Dec figures were not filtered that way and should be recomputed.
4. Can the 21 unmatched products be reached with other searches (the brand's own site, retailer pages)? Many look discontinued or absent from Google Shopping.
5. TikTok Shop: the weekly repeat (weekly units from sold counts) and the SerpApi route remain untested.

SerpApi and Toolbelt questions from 3 Dec are moot for Google Shopping, since DataForSEO's API is reachable directly. They still apply to TikTok Shop.

## The product sample

[products.csv](store-data-sample-test/products.csv): 25 Fender and 25 Ledlenser products with ASIN, GTIN where stored, title, MAP and the Amazon offer price from our MAP tables.

| | Fender | Ledlenser |
| --- | --- | --- |
| Top sellers | 10 | 10 |
| Below MAP on Amazon (picked for the largest gap) | 8 | 8 |
| Long tail | 7 | 7 |
| GTIN already in our database | 14 of 25 | 8 of 25 |
| Amazon offer below MAP (any group) | 21 of 25 | 13 of 25 |
| MAP table last checked | 5 Oct 2026 | 4 Nov to 2 Dec 2026 |

## First attempt, 3 Dec

Run by Worker 36.1. Blocked before any store data came back; $0 spent.

1. SerpApi through Toolbelt only takes six engines (google, google_images, google_news, google_trends, baidu, bing). `google_shopping`, `google_immersive_product` and `tiktok_shop` are refused.
2. The shared SerpApi account was out of searches.
3. DataForSEO had no Google Shopping tool in Toolbelt.
4. Google blocked our own headless browser on the first product with its "unusual traffic" page. Stopped, as instructed.

The 8 Dec run used IntoFocus's own DataForSEO account, called directly, and avoids all four blocks. Raw responses: [dataforseo/results.json](store-data-sample-test/dataforseo/results.json) (trimmed to the first 10 titles per search, matched items, all sellers and Product Info).
