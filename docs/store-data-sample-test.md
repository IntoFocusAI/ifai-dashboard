# Store data sample test: Google Shopping (X-38) and TikTok Shop (X-39)

Run 3 Dec 2026 by an agent (Worker 36.1). Scraped half of the sample test in [the services survey](store-data-services-survey.md), with 25 products per client instead of 50. Steps 3 and 5 (Merchant Center, TikTok seller account) were skipped because they need the clients. Raw files: [docs/store-data-sample-test/](store-data-sample-test/).

## Answer

**No store data was collected.** Every route to Google Shopping and TikTok Shop was blocked before it returned a result:

1. **SerpApi through Toolbelt only takes six engines:** google, google_images, google_news, google_trends, baidu and bing. `google_shopping`, `google_immersive_product` and `tiktok_shop` are refused by Toolbelt before the request reaches SerpApi. The survey assumed the tool took any engine name; it does not.
2. **The shared SerpApi account is out of searches.** A plain `google` search returned "Your account has run out of searches." So even the allowed engines return nothing today.
3. **DataForSEO has no Google Shopping tool in Toolbelt** (known; skipped as instructed).
4. **Google blocked our own browser on the first product.** Headless Chromium from this cloud machine got Google's "unusual traffic" page. Stopped there, as instructed.

Paid spend: **$0**. SerpApi searches used: **0**. Keepa tokens: **0** (GTINs came from our database).

The 50-product list is ready, so the test can rerun as soon as one route opens.

## Results per client and store

| Measure | Fender, Google | Fender, TikTok | Ledlenser, Google | Ledlenser, TikTok |
| --- | --- | --- | --- | --- |
| Products found | Not run (0 of 25) | Not run | Not run (0 of 25) | Not run |
| Sellers per product | Not run | Not run | Not run | Not run |
| Price below MAP on the store | Not run | Not run | Not run | Not run |
| Stock filled | Not run | Not run | Not run | Not run |
| Rating filled | Not run | Not run | Not run | Not run |
| Manual check | Blocked (captcha on product 1 of 5) | Not in scope | Not tried (stopped after Fender's block) | Not in scope |
| Searches used | 0 | 0 | 0 | 0 |
| Estimated cost | $0 | $0 | $0 | $0 |
| Run time | 4 seconds (blocked page) | under 1 second (refused) | 0 | 0 |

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

- "Top seller" uses Keepa's monthly-sold figure. Only 3 Fender and 4 Ledlenser products in the MAP tables have one, so the rest of that group is filled in ASIN order.
- Products without a GTIN would be searched by title. Titles in the CSV are shortened and cleaned for search (two Ledlenser Amazon titles are in French and German).
- Fender's MAP prices are two months old.

## What this means for X-38 and X-39

- **The survey's SerpApi route does not work through Toolbelt as it stands.** It needs Toolbelt to accept the shopping and TikTok engines, and searches on the account. This answers the survey's open item on plan size: the shared plan had no searches left on 3 Dec.
- **Running our own browser against Google is not an option.** Google blocked a cloud machine on the first request. Any Google Shopping data has to come from a vendor (DataForSEO or SerpApi) or from the brand's Merchant Center.
- **The survey's recommendation still stands, untested:** DataForSEO for Google Shopping once Apexti adds the Merchant tools, SerpApi for TikTok Shop. Nothing in this run argues for or against either vendor's data quality.
- **Matching will need title search for about half the products.** Only 22 of 50 have a stored GTIN. Keepa can fill more at 1 token each.

## Open questions

1. Can Apexti widen Toolbelt's SerpApi tool to accept `google_shopping`, `google_immersive_product` and `tiktok_shop`, and when will the DataForSEO Merchant tools arrive?
2. Who tops up the shared SerpApi plan, and what size is it? Other users of the plan may be using it up.
3. Should the rerun call DataForSEO's Merchant API directly (outside Toolbelt) to avoid waiting? That needs Marc Savy's go-ahead, as the account and billing are Apexti's.
4. Should Fender's MAP prices be refreshed before the rerun?
5. The one-week TikTok repeat (weekly units from sold counts) was out of scope and is still to do.
