# Store data sample test: Google Shopping (X-38) and TikTok Shop (X-39)

Google Shopping half rerun on 8 Dec 2026 (Worker 37.4) on IntoFocus's own DataForSEO account, 25 products per client instead of the survey's 50. First attempt on 3 Dec was blocked (see the end). TikTok Shop was not run. Steps 3 and 5 of [the services survey](store-data-services-survey.md) (Merchant Center, TikTok seller account) need the clients and were skipped. Raw files: [docs/store-data-sample-test/](store-data-sample-test/).

## Answer

**Partly. The seller data is good; finding the right product is not yet.** Once DataForSEO's Google Shopping API is pointed at the right product, it returns every seller with price, stock and often a rating, for about a quarter of a cent per product. But it did not find the right product reliably:

- **Search by GTIN did not work at all.** 0 of 22 GTIN searches returned the right product. Google treats the number as a plain word, so results were unrelated (running shoes, a game console, hand cleaner). The survey's plan of "GTIN first" does not hold.
- **Search by title found a right-model product for 12 of 25 Fender and 15 of 25 Ledlenser.** The rest returned nothing (1 Fender, 8 Ledlenser) or a different model (12 Fender, 2 Ledlenser), for example a Tom DeLonge Strat search returning an American Ultra II.
- **Where the match was right, the data was useful:** 12 of 12 Fender and 14 of 15 Ledlenser matched products had sellers, and every seller row carried a stock status.

So X-38 can be built on DataForSEO for seller, price and stock data, but not on automatic matching. The match between our Amazon product and the Google Shopping product has to be confirmed once per product (by an expert, or taken from Merchant Center where a brand grants it) and then stored. Brian Magazu decides; the open questions below are what that decision depends on.

Part of the miss rate probably comes from our sample. Many Fender picks are discontinued signature models (Eric Clapton, Jeff Beck) that Google may no longer list, and Amazon titles are written by third-party sellers.

Cost of the whole run: **$0.24** (budget cap was $5). Run time: **about 42 minutes**, because the standard queue returns results in minutes, not seconds.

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

## What this run did

For each of the 50 products ([products.csv](store-data-sample-test/products.csv)), in the DataForSEO Merchant Google Shopping API, United States, English, standard queue:

1. **Search by GTIN** where one is stored (22 of 50). Zero-padded 14-digit codes returned nothing in a test, so the 12-digit form was sent. Results were unrelated products.
2. **Search by cleaned title** for products with no GTIN, and for GTIN searches that returned something unrelated.
3. **Second title search with a shorter title** (first 7 words) for 35 products where the first result was a different brand or nothing. This added 26 candidate products. Each match then had to name the right brand; I then checked model by eye.
4. **Sellers and Product Info** for each matched product.

The first two steps matched 0 right-model products by GTIN. Every right-model match came from a title search; 11 of the 27 right-model matches came from the full title and 16 from the shorter one.

Not run: the SerpApi comparison (that account is out of searches), TikTok Shop, Merchant Center, the one-week repeat.

## What this means for X-38

- **Plan for a confirmed match per product.** Matching Amazon products to Google Shopping products by title is a coin flip on this sample. A one-time confirmation step (expert-checked, stored) would make the checks afterwards cheap and reliable.
- **Brands with Merchant Center access are the clean route.** Ledlenser's access is pending; with it, the match is exact because the product is the brand's own.
- **Sellers need filtering.** Used items, marketplace sellers and overseas listings need to be separated from authorised retailers before "below MAP" is shown to a client. A match of the right model with 10 sellers is not yet a list of MAP violations.
- **The cost is small.** $0.24 for 50 products across two passes, in line with the survey's estimate of about $0.004 per product per check once matches are stored (repeat checks skip the search).
- **Delay is real.** About 20 minutes for a batch of 50 products through the standard queue; the survey's faster priority queue costs double and was not tested.

## Open questions

1. How do we confirm matches between an Amazon product and its Google Shopping product at scale: an expert confirming once per product, a title-search score threshold, or Merchant Center product IDs? Brian Magazu to decide.
2. Does Ledlenser grant Merchant Center access (pending)? That would be the first-party route for its own products and gives exact matches.
3. Is Fender willing to grant Merchant Center access, or do we stay on scraped data for Fender?
4. Should Fender's MAP prices be refreshed before relying on "below MAP" (last checked 5 Oct)?
5. Used, marketplace and overseas listings: should "below MAP" count only authorised new-condition US sellers? Needs a seller list per brand.
6. Should a later run try GTIN formats other than the 12-digit form, or a different DataForSEO field, before giving up on GTIN search? One more format was not tried here.
7. TikTok Shop: the weekly repeat (weekly units from sold counts) and the SerpApi route remain untested.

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
