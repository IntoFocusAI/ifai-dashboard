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

## Decisions recorded (9 Dec, from Brian Magazu)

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

1. Is a matcher that auto-accepts at about 93% right, and sends the rest to an expert, accurate enough for X-38? Needs a test on products it has not seen. Brian Magazu to decide the bar.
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
