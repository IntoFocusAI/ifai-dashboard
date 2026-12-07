# Site-type classifier (decision 21a)

Spec for the AI job that fills `public.site_type_classifications`. Draft; the table and the read
view `public.canvas_site_types` come from `supabase/migrations/20261111150000_site_types.sql`
(applied to production 11 Nov 2026, PR 174). The job runs in Toolbelt as "Site type classifier
(IntoFocus dashboard, decision 21a)" on AEO_Product_Research-FenderTest, daily at 11:40 UTC,
up to 50 domains a run (stopping new domains after 200 seconds), skipping a subdomain when its
main domain already has a row. Wrench `site_type_classifier_21a` (a2bdfbe5), v7 since 7 Dec 2026.

## What it decides

For one cited domain, one of: `brand_owned`, `retailer`, `publication` (publication or review),
`community` (community or forum), `video`, `competitor_brand`, `reference`, `other`. It stores the
type, a confidence from 0 to 1, a short reason, the model, and `classified_at`. The answer is
stored, never recomputed on page load.

## Input

- `domain` (lowercase, no `www.`).
- The page itself: the fetched home page title, meta description, and the first 1,500 characters
  of visible text. If the home page cannot be fetched, use the cited page URL stored for that
  domain; if neither loads, skip the domain (no row) and retry on a later run.
- `client_key` and the client's brand name and own site domains, for client rows only (below).

## Output (JSON only)

```json
{ "type": "publication", "confidence": 0.86, "reason": "Guitar gear reviews and buying guides." }
```

The job rejects any reply that is not valid JSON, has a type outside the eight values, or has a
confidence outside 0 to 1, and treats it as a failure.

## Prompt

System:

> You classify websites that AI shopping assistants cite as sources. Choose exactly one type for
> the site: brand_owned (a manufacturer's own site or store), retailer (sells products from many
> brands or is a marketplace), publication (editorial, magazines, reviews, buying guides),
> community (forums, Reddit-style discussion, Q&A, user review aggregators), video (video
> platforms), competitor_brand (a manufacturer's own site that competes with the brand named
> below), reference (encyclopedias, manuals libraries, databases), other (none of these). Judge
> from the page content given, not the domain name alone. Say how sure you are from 0 to 1;
> use below 0.7 when the page is thin or fits two types. Reply with JSON only:
> {"type": "...", "confidence": 0.0, "reason": "one short sentence"}.

User:

> Brand: {brand_name} (its own sites: {brand_domains}).
> Domain: {domain}
> Title: {title}
> Description: {description}
> Text: {text_sample}

## Global and client rows

The job first classifies the domain without a brand (client_key NULL, global row), using
`brand_owned` and `competitor_brand` only when the page makes it plain that it is a manufacturer's
own site. Then, for each client, it writes a client row only when the answer differs for that
brand: `brand_owned` when the domain is one of the client's own sites, `competitor_brand` when the
page is a rival manufacturer in the client's category. Staff overrides use the same two levels.

## When it runs

After each published run, for domains cited in that run that have no row for the client in
`canvas_site_types`. One call per new domain. Domains with a staff override or a stored row are
never reclassified. A weekly pass may re-run AI rows under the review threshold (0.7, column
`site_type_settings.review_below`); a staff override is never touched.

## Where it writes

`site_type_classifications` (`origin = 'ai'`, `confidence`, `model`, `classified_at`, `reason`),
with the service role, upserting on (domain, client). Staff overrides go to `site_type_overrides`
(`set_by_name`, `set_at`, `note`). Staff set them on the Sites to review page (below) through
`public.site_type_override`, which checks the caller is IntoFocus staff and writes only that row
(`supabase/migrations/20261112160000_site_type_staff_review.sql`, Worker 26.12, applied to
production 12 Nov 2026).

## Failures

- Fetch fails (since wrench v7, 7 Dec 2026): the job loads the home page on the host the AI cited
  (`www.` or bare), then the cited page, unless the home page showed a bot challenge such as
  Cloudflare's "Just a moment...". At most two browser loads a domain, as before.
- Neither loads: the job classifies the site from the titles (and URL paths) of up to 12 of its
  cited pages, with no browser. It needs at least 2 titles. Confidence is capped at 0.5, so the row
  reads `needs_review` and staff see it on Sites to review. The reason starts "from the titles of
  its cited pages (site did not load)".
- Still no label (under 2 titles, or the classifier fails): no row, and the failure is counted in
  `public.site_type_fetch_attempts` (`supabase/migrations/20261207161609_site_type_fetch_failures.sql`).
  After 3 failures the domain is skipped for 30 days (`skip_until`), so the daily pick of the 100
  most cited unlabelled domains moves on to sites that can be labelled. Only the wrench writes that
  table.
- Run inputs (unchanged): `maxDomains` 50 and `timeBudgetSec` 200 from the daily task. New output
  fields: `fromTitles`, `newlyCooling`, `coolingDown`, `attemptsRecorded`.
- Model error or invalid JSON: retry once; then write no row. The domain stays unclassified and
  the dashboard uses its in-code lists. The next run tries again.
- No failure ever changes an existing row or blocks the run's publish.

## Needs review

An AI row with confidence under `review_below` reads `needs_review = true` in the view. It still
shows its type.

Staff see these rows on **Sites to review** (`/dashboard/sites-to-review`), linked from the user
menu for IntoFocus staff only (an active `intofocus_admin` membership on the platform organization,
the same rule as `command.is_intofocus_admin()`). Client users get no link; a client who opens a
forwarded link reads "This page is for IntoFocus staff" and nothing is read; the CSV and both
database functions refuse them too (decision 85). Each client's list holds only flagged sites that
its own AI answers cite in the date-pill window (the default, last 30 days ending on the published
run; decisions 83 and 84), so a global flagged site no Ledlenser answer cites is not on Ledlenser's
list. The list shows, per client: the site (a link), the AI type, confidence, the classifier's
reason, and how many of the client's answers in the window cite the site (every engine when the
API-engine runs read, else the search engines alone, as the column tooltip says). Staff confirm the type or pick another; the save writes one override at the same level as
the classification (a global row gets a global override), and the row leaves the list. The reason
column and saving need `public.site_types_to_review` and `public.site_type_override`; before they
are applied the page lists the rows read only.
