# Change alerts: spec (Worker 38.30, 10 Dec 2026)

Spec only, no code. Brian Magazu approved the idea on 10 Dec 2026: a sudden change must stand out in the hero data, and code must catch it every time, so no one has to notice it. PM38's outline is the base. Wording marked **draft** is Brian's to change. Draft wording follows the brand voice: no contractions, no emojis, no em dashes.

## Answer first

1. **Catch:** a daily job saves every hero figure and every per-listing dollar line, using the app's own code. An hourly database check looks for Buy Box flips between saves. Each figure is compared with 1 day and 7 days before.
2. **Thresholds should be in dollars, not listing counts.** "3 or more listings" would have fired on 26 of 49 days for Fender, even counting only listings still withheld 24 hours later. Recommended: Buy Box withheld adds $5K a month in one day, or $10K a month over 7 days. That would have fired about 2 to 3 times in 49 days for Fender and never for Ledlenser. Stock alerts use share points.
3. **The client sees a change only once it is confirmed (24 hours).** Every Buy Box flip worth $3K a month or more since 20 Nov ended within 14 hours, except one. That includes the same two listings behind today's +$535K a year, which were withheld for 14 hours each on 27 and 28 Nov. Experts get a Slack note in #operations within the hour, marked "confirming".
4. **Show:** for 7 days a confirmed change takes over the This Week headline and the focal card. The card shows the figure's daily line with a marker on the change day. The headline stays free of figures (decision 192), and the count and dollar sit on the card. A small "New" tag marks any hero figure that moved.
5. **Build:** two workers, both on Opus, about $70 in all. The tables, functions and cron jobs are additive. Granting the writer login EXECUTE on the new functions is a permissions change, so Brian Watson applies that part. No client-name branching.

---

## 1. What is watched

Every watched figure is saved exactly as the screen computes it, from the same functions (one source of truth). Nothing is recomputed in SQL except the hourly Buy Box check in section 4, which uses per-listing values the daily job saved from the app's own code.

### 1.1 Dollar lines (lib/estimates, `EstimateLineId`)

Saved per listing where the line is per listing, and as a client total. The totals use low, mid and high a year, plus the monthly mid shown on screen.

| Line id | What | FDD row | Per listing? | Moves suddenly? |
|---|---|---|---|---|
| `out_of_stock` (1) | Days with no new offer, last 12 months | R-17 | yes | No. It looks back 12 months, so each new out-of-stock day adds little. Watched through the stock count (1.2). |
| `buy_box` (2) | Withheld from today, forward-looking | R-06, R-07 | yes | **Yes. This is the main trigger.** Worker 38.28's 24-hour rule applies. |
| `map_leakage` (3) | Beside the total, never in it | R-08 | yes | Sometimes, on retailer checker runs |
| `splintered` (4) | Splintered listings | R-14 | yes | Rarely |
| `missing_specs` (5) | Amazon specs | D-07 | yes | On collector reruns |
| `miscategorized` (6) | D-12 Likely flags only | D-12 | yes | On reruns |
| `aplus` (7), `amazon_bullets` | Content lines | D-06, H-08 | yes | On reruns |
| `ai_unbranded` (8), `ai_branded` (9), `brand_site_pages` (10), `ai_actuation` (11) | AI lines | A-12, SC-03 | no (client) | AI lines move with A-12 read catch-up, not with the brand's catalog |
| `phase_1`, `monthly_potential`, `measured_total`, `catalog_health_total`, `ai_readiness_total`, `ai_search_total`, `enterprise_potential` | Rollups | N-01 (Phase 1 lift hero), H-09, ST-01 spoke totals | no | They move whenever a line under them moves |

### 1.2 Hero and story figures

- **Story figures** (`StoryFigureKey` in `lib/story/types.ts`). Summary: lost and won named first, Buy Box holder, still open, won back. Catalog Health: out of stock, out of stock now (the focal card), price match, total. AI Readiness: required fields, A+, total. AI Search Visibility: answers with sources, store links, top site, total. Competitive Radar: top rival, top guide. FDD rows ST-01 and ST-09.
- **Map heroes:** every node `heroValue` that `mapHeroes()` returns (`lib/fender-canvas/canvas-story.tsx`). These include Phase 1 lift on Action Items (N-01), the Buy Box Withheld, MAP Leakage and Splintered satellites (R-04, R-08, R-14), Findability (D-10, D-11), Brand-Site Specs (D-08), A+ five bullets, AI Readiness, and the AI Search and Radar heroes.
- **Scores** (SC-01 to SC-04) are already saved weekly (SC-05). They are saved daily here too, for the "New" tag only, and never fire an alert of their own.

Each figure is saved with its displayed text, its number, N and M where it has them, its data-as-of time and the commit that computed it.

### 1.3 Comparison windows

- **1 day:** today's save against yesterday's. Catches flips.
- **7 days:** today's save against the save 7 days before. Catches a slow build that never trips the 1-day rule.
- **Keepa-based figures** (stock, line 1) compare complete days only, yesterday against the day before. Keepa's daily rows for the last 3 days are still partial: on 10 Dec, Fender had 3,776 rows for 6 Dec, 1,070 for 8 Dec and 413 for 10 Dec.
- **Buy Box** compares the live featured-offer state, since the collector re-reads each listing at least once every 25 hours.

## 2. Thresholds and how often they would fire

Source: production, SELECT only, 10 Dec 2026 about 17:00 UTC. Buy Box comes from `command.fmic_retail_buybox_map_history` and `ledlenser.retail_buybox_map_history`: withheld episodes (state changes per listing), first day 20 Oct for Fender and 4 Nov for Ledlenser. Stock comes from `core_read.canvas_listing_offer_state_v2` (Keepa daily stretches), with 12 Oct to 10 Dec as the 60 days.

**Dollar proxy:** these fire rates price each listing at SmartScout's latest estimated monthly revenue × 80%. The app's line 2 uses sales per Buy Box day over the last 30 days. For B0F1D641NZ the app gives about $30.8K a month against $23.3K by the proxy, so in December the real rate runs about 1.3 times the proxy. Fire rates for the dollar rules may be slightly higher than shown. Shadow mode (decision 5) measures them on the app's own figures.

### 2.1 Buy Box withheld (line 2): new withheld listings in a day

Fender over 49 days (22 Oct to 9 Dec); Ledlenser over 35 days (5 Nov to 9 Dec). 10 Dec is left out because its 24 hours have not passed.

| Rule | Fender | Ledlenser | Verdict |
|---|---|---|---|
| 3 or more listings, any duration | 37 of 49 days | 10 of 35 | Fires too often |
| 3 or more listings still withheld 24 h later | 26 of 49 | 1 of 35 | Fires too often. Most are listings with $0 sales. |
| $10K a month or more, any duration | 7 of 49 | 0 of 35 | Every one reversed within 14 h (7 of 7) |
| $10K a month or more, still withheld 24 h later | 0 of 49 | 0 of 35 | Never fires |
| **$5K a month or more in a day, 24 h** | **2 of 49 (13 Nov, 3 Dec)** | **0 of 35** | **Recommended** |
| $3K a month or more in a day, 24 h | 4 of 49 | 0 of 35 | Possible if Brian wants more alerts |
| **$10K a month or more added over 7 days, 24 h** | **2 episodes (17 to 19 Nov; 3 to 9 Dec)** | **0** | **Recommended, as the slow-build catch** |

With one alert per figure per 7 days (section 3.4), the two recommended rules together give about 2 to 3 Fender alerts in 49 days and none for Ledlenser.

**What the big flips were.** These are all Fender listings withheld at $3K a month or more since 20 Nov:

| Listing | Withheld from | For | Then | $ a month (proxy) |
|---|---|---|---|---|
| B0F1D641NZ | 27 Nov 06:42 | 14 h | no active offer | 23.3K |
| B0DNNBDWZB | 28 Nov 06:43 | 14 h | no active offer | 7.7K |
| B0FSGSV4MB | 28 Nov 17:42 | 2 h | present | 31.9K |
| B088FYSVJW | 1 Dec 08:41 | still withheld (224 h) | | 3.2K |
| B0FSGSV4MB | 2 Dec 21:42 | 3 h | present | 31.9K |
| B0DKP8L6VP | 7 Dec 07:01 | 2 h | no active offer | 48.7K |
| B0GZ5MHLH9 | 8 Dec 15:01 | 3 h | present | 128.7K |
| B0DKP8L6VP | 9 Dec 09:00 | 6 h | no active offer | 48.7K |
| B0DKP7WQ5J | 9 Dec 14:00 | 1 h | no active offer | 63.1K |
| B00I2IR604 | 10 Dec 02:00 | open, about 15 h | | 4.4K |
| B0F1D641NZ | 10 Dec 16:01 | open | | 23.3K |
| B0DNNBDWZB | 10 Dec 16:01 | open | | 7.7K |

Two patterns. (a) Most big flips clear within hours. (b) Several go from "withheld" to "no active offer", which looks like stock running out rather than a Buy Box decision. Worker 38.26 raised the same point for B0F1D641NZ, and Brian Watson should check the collector. Both patterns are why on-screen alerts wait for confirmation.

### 2.2 Out of stock now (the Catalog Health focal card)

This is the share of monitored listings with no new offer from any seller, over 60 days. The population is about 1,017 Fender and 193 Ledlenser listings, from the stretch view. The app's own base may differ slightly.

| Rule | Fender | Ledlenser | Verdict |
|---|---|---|---|
| 3 or more new out-of-stock listings in a day | 48 of 60 | 9 of 60 | Fires too often |
| Net rise of 1 point or more in a day | 4 of 60 | 9 of 60 | Too often for small catalogs: 2 Ledlenser listings are 1 point |
| **Net rise of 2 points or more and 5 or more listings in a day** | **1 of 60 (29 Oct, +22 listings)** | **1 of 60 (7 Dec, +5)** | **Recommended** |
| **Net rise of 3 points or more over 7 days** | **4 days, 2 episodes** | **7 days, 2 episodes** | **Recommended** |

Together, with the 7-day cap, that is about 2 alerts per client in 60 days. Fender's drop of 2.56 points on 8 Dec matches Keepa's partial day (1,070 rows), which is why stock compares complete days only.

### 2.3 Every type: proposed thresholds

| Type | Figures | Fire when (a loss for the brand) | Reason | Fire rate |
|---|---|---|---|---|
| **Dollars, state-driven** | Line 2 by listing; rollups | $5K a month mid or more in 1 day, or $10K a month or more over 7 days, from listings whose state changed and was confirmed | Ties the alert to money the expert can win back. A count rule fires on listings that sell nothing. | Measured above |
| **Dollars, rollups** | Phase 1, still open, spoke totals | Same as above, counting only the part explained by listing state changes (3.3) | A SmartScout reload or a formula change re-prices every listing at once. That is not news for the client. | Follows line 2 |
| **Count, as share points** | Out of stock now; Buy Box Withheld share; suppressed with price match | 2 points or more and 5 or more listings in 1 day, or 3 points or more over 7 days | Points scale with catalog size. The 5-listing floor stops a 2-listing move at Ledlenser from firing. | Measured above |
| **Share points, content** | Specs, A+, bullets, Brand-Site Specs, Findability | 3 points or more over 7 days, outside a collector rerun day | These move in batches when a collector reruns, which is a re-read, not news | Not measured. These have no daily history yet; shadow mode measures them. |
| **Share points, AI** | Named first by category, answers with sources, top rival | 3 points or more over 7 days, outside the figure's own wobble (the ST-02 rule) and with at least 10 answers (decision 192) | Sampled shares wobble. A-12 catch-up shifts them without anything happening in the market. | Not measured (no daily history); shadow mode |
| **Scores** | SC-01 to SC-04 | Never alert; the "New" tag only, when a score moves 3 points or more | Scores combine other figures that already alert | n/a |

Only losses fire alerts and take the headline. A gain (the Buy Box comes back, stock returns) gets the "New" tag and counts toward Won back through ST-09 as today. It never takes the headline, so a collector glitch that looks like a recovery cannot lead the story.

## 3. The logic

### 3.1 States

An alert row moves through these states:

- **confirming:** a qualifying change was seen less than 24 hours ago. Slack is told. Nothing shows to the client (decision 2).
- **confirmed:** a reading taken at least 24 hours after the change still shows it. Dollars join the totals at this point, through Worker 38.28's 24-hour rule for line 2, so the alert and the totals agree. The client sees it.
- **reversed:** the change undid itself before it was confirmed. Slack gets a one-line follow-up in the thread. Nothing ever showed to the client.
- **expired:** 7 days after confirmation. The headline and the tag return to normal. The chart marker stays on the line for as long as the change day is in the chart's window, as history.

### 3.2 Confirmation needs a real second reading

Buy Box history rows are written only when something changes, so "no newer row" could also mean "not read again". Confirmation needs `featured_offer_checked_at` to be 24 hours or more after the change, with the state still withheld and `featured_offer_last_error` empty. Production on 10 Dec showed a median of 12 hours and a maximum of 25 hours since the last check for withheld listings. A listing not re-read within 30 hours stays confirming and is marked "not re-read" in Slack.

### 3.3 Which changes count

The day-over-day move in each dollar figure is split into three parts:

1. **State changes:** listings that entered or left a condition (withheld, out of stock, flagged).
2. **Re-pricing:** the same listings with new inputs, such as a SmartScout load or a Keepa revision.
3. **Code changes:** a different commit computed the figure.

Only part 1 fires an alert. Parts 2 and 3 are saved and visible in the staff view, but they do not alert. Worker 38.26's trace shows why this matters: the whole +$800K on 10 Dec was part 1, and a SmartScout reload would have looked the same in the totals.

### 3.4 Caps

- One alert per client and figure per 7 days. A larger change inside those 7 days replaces it, and the larger one leads.
- At most one alert leads each story's headline at a time.

## 4. Data: tables, writer, schedule

All of this is additive. The migration file is committed with the build pull request and states what it changes and how to undo it.

### 4.1 Tables (sketch)

**`public.canvas_daily_figures`**: one row per client, day and figure.

| Column | Type | Note |
|---|---|---|
| client_key | text | from `listClientKeys()`, the same keys as `canvas_score_snapshots` |
| day | date | UTC day of the save |
| figure_key | text | `line:buy_box`, `story:retail-out-of-stock-now`, `hero:<node id>`, `score:commerce` |
| value | numeric | the number behind the figure; null when Not available |
| display | text | as shown, for example "$205K*" or "92 of 1,223" |
| n, m | integer | where the figure has them |
| low, mid, high | numeric | dollar figures, a year |
| partial | boolean | the asterisk |
| data_as_of | timestamptz | the newest input |
| commit_sha | text | the commit that computed it |
| inputs | jsonb | small: sources, coverage of the reads |
| saved_at | timestamptz | default now() |

Key: unique (client_key, day, figure_key). Roughly 80 rows per client per day. Kept for good, which is about 30K rows per client per year.

**`public.canvas_daily_listing_lines`**: one row per client, day, listing and line, only where the line has a value or a state.

| Column | Type | Note |
|---|---|---|
| client_key, day, asin, line_id | text, date, text, text | unique together |
| state | text | for example withheld, present, no_active_offer, out_of_stock |
| state_since | timestamptz | the start of the current state, from the history table |
| counted | boolean | true when the line counts today (after the 24-hour rule) |
| low, mid, high | numeric | a year, from the app's own line function |
| if_withheld_mid | numeric | line 2 only: the listing's Buy Box value if it were withheld today, from the same `buy-box.ts` function. The hourly check uses it to price a new flip without app code. |
| rate_source | text | smartscout_30, smartscout_365, estimated, none |

That is about 4K Fender and 600 Ledlenser rows a day. Retention: 90 days of daily rows, then the Monday row is kept for one year. That is roughly 450K rows and under 150 MB with indexes.

**`public.canvas_change_alerts`**: one row per alert.

| Column | Type | Note |
|---|---|---|
| id | uuid | |
| client_key, figure_key | text | |
| change_at | timestamptz | the first reading that showed the change |
| window | text | `1d` or `7d` |
| kind | text | dollars, points or count |
| before, after, delta | numeric | delta in a month (dollars) or points |
| listings | jsonb | asin, title, state before and after, if_withheld_mid |
| status | text | confirming, confirmed, reversed, expired |
| confirmed_at, ended_at | timestamptz | |
| slack_ts | text | the Slack thread for follow-ups |
| shadow | boolean | true during the shadow period (decision 5) |

Key: unique (client_key, figure_key, change_at).

All three tables have RLS on, with SELECT only for `authenticated`, filtered by the client access the dashboard gate already uses. This is the same pattern as `canvas_score_snapshots`, plus the client filter that `20261123130100_client_data_lockdown` added. Writes go only through SECURITY DEFINER functions:

- `canvas_daily_save(p_client_key, p_day, p_figures jsonb, p_lines jsonb)`
- `canvas_change_alert_upsert(...)`

Undo: drop the two functions and the three tables, then `notify pgrst, 'reload schema'`. The dashboard reads absent history as no alerts and shows today's screen.

### 4.2 Who writes

- **Daily save:** a new GitHub Actions workflow, `daily-figures.yml`, running `scripts/save-daily-figures.ts`. It signs in as the read-only review account, like SC-05 (`score-snapshots.yml`). It runs the dashboard's own reads and functions, the same calls Worker 38.26 used: `loadEstimateViewRows`, `joinEstimateListings`, `buildClientEstimates`, `stillOpenDollar`, `buildStories` and `mapHeroes`. It saves a client only when every read loads; otherwise it saves nothing for that client and tells #operations. Then it runs the 1-day and 7-day comparisons, writes alerts and confirms or reverses open ones.
  - **When:** started by pg_cron at 15:17 UTC daily through a GitHub workflow dispatch, as PR 474 does for the A-12 reader, because GitHub's own scheduler skipped most runs. GitHub's schedule stays as a backup. Brian Watson should confirm the time against the Keepa daily load. On 10 Dec the loads landed at 02:41, 10:42 and 14:40 UTC.
  - **Login:** the job writes through the existing `score_snapshot_writer` login, with EXECUTE on the two new functions added. That avoids a second secret. Granting it is a permissions change, so **Brian Watson applies or approves it** (AGENTS.md).
- **Hourly Buy Box check:** a pg_cron job (`change_alerts_hourly`, at :07) runs one SECURITY DEFINER SQL function. The function:
  - reads each client's latest featured-offer state from `core_read.canvas_retail_listings`;
  - compares it with yesterday's `canvas_daily_listing_lines`;
  - prices new withheld listings with the stored `if_withheld_mid`;
  - opens or updates `confirming` rows;
  - posts to Slack through pg_net, using a Vault secret `operations_slack_webhook` that Brian Watson creates. The secret never goes in a migration or chat.

  The cron job and function are additive. The Vault secret is Brian Watson's step.

### 4.3 Backfill

- Buy Box counts can be rebuilt from history back to 20 Oct for Fender and 4 Nov for Ledlenser.
- Stock counts can be rebuilt back 12 months from the stretch view.
- Dollars before the first save use today's rates. The tooltip says so, and the build flag is `--rebuild`, as in SC-05.
- AI and content figures start at the first save.

## 5. Display

### 5.1 When a change leads This Week

**Rule:** a confirmed loss alert, within 7 days of confirmation and not in shadow mode, leads:

- the **Summary** story, if it is the client's largest active alert, and
- the **spoke** story that owns its figure, for example line 2 and stock in Catalog Health.

Ranking: dollar alerts by monthly mid. Alerts with no dollars rank after every dollar alert, ordered by points. When no alert is active, the standing ST-04 headline returns unchanged.

**Headline (draft), figure-free under decision 192:**

| State | Draft |
|---|---|
| Buy Box loss | "Amazon stopped giving {brand} the Buy Box on top listings on {day}. The sooner it is won back, the more sales return." |
| Stock loss | "More {brand} listings ran out of stock on Amazon on {day}." |
| Rollup only (several lines) | "{Brand}'s Amazon listings lost ground on {day}." |
| Content or AI share | "AI shoppers saw less of {brand}'s {area} this week." |

{brand} is the primary brand word (decision 232). {day} reads "10 Dec". The headline tooltip names the rule: "Shown because {figure} changed by more than {threshold} and the change held for 24 hours."

### 5.2 The change card and its marker (one focal point)

While a change leads, the story's single focal card becomes the **change card**. It does not add a second card. The standing card returns when the alert expires.

- **Title:** the figure's own label, for example "Buy Box held back on Amazon" (draft).
- **Big figure:** the figure now, for example "92 of 1,223" withheld. The line's last point stays the big figure, as `cards.ts` requires.
- **Line:** daily, last 30 days, from `canvas_daily_figures`, with backfill before the first save.
- **Marker:** a dot on the change day, plus one short label (draft): "2 top listings lost the Buy Box on 10 Dec". Only one marker shows, for the leading alert. Older markers inside the window show as plain dots, with their label in a tooltip.
- **Dollar line** (decision 4): "+$45K* a month at stake, analyst estimate" (draft). It opens the trail: the listings, their sales per Buy Box day, the 80% share, and the 24-hour rule.
- **Ranks:** the listings in the change, largest dollar first, each opening the Suppressed Listings row.

The Summary ledger (still open, won back) is unchanged.

The same marker is drawn on any other chart that shows the figure: the Catalog Health stock card, and the Retail Overview hero when it gets a line. This needs no new card.

### 5.3 "New" tag

- A small "New" tag (draft word) sits beside any hero figure, story figure or map hero whose confirmed change passes its threshold, for 7 days after confirmation.
- Gains also get it.
- It is a word, not a colour alone, so it follows "Red never alone".
- Its tooltip (draft): "Changed on 10 Dec: 75 to 92 listings. Held for 24 hours." This is a state marker, not an ST-02 trend chip, so it may sit on a dollar figure, where ST-02 shows no chip.

### 5.4 "New, confirming"

Under the recommendation it shows **only to staff**: in Slack, and as a "Confirming" tag in the staff view (`getCommandSession` staff only). The client sees the change after 24 hours. The PM outline's alternative, showing it to the client at once, is decision 2.

### 5.5 Let the data speak

- No on-screen qualifier says what a change is not.
- The asterisk, "analyst estimate" and N of M stay.
- Caveats live in tooltips: the confirmation rule, backfilled history at today's rates, and "not re-read".
- No client name in code. Everything reads from client settings and data (X-35).

## 6. Slack nudge

- **Channel:** #operations, the existing webhook (`SLACK_OPERATIONS_WEBHOOK_URL` for the daily job; the Vault copy for the hourly check). Internal only. Nothing is ever sent to a client. No fees, retainers or price talk.
- **Content (draft):**

  > Change alert, Fender: 2 listings went to Buy Box withheld at 16:01 UTC on 10 Dec. B0F1D641NZ Squier Strat Torino Red bundle ($30.8K a month, analyst estimate), B0DNNBDWZB Squier Strat Daphne ($13.8K). Confirming: joins the totals at 16:01 on 11 Dec if it holds. Seen before: both were withheld for 14 hours on 27 and 28 Nov, then showed no active offer. Open the listings: {staff link}

- **Follow-ups:** one in the same thread, "Confirmed" or "Reversed after {n} hours".
- **Cap:** one new alert per client and figure per 7 days, unless the new change is larger. At most 5 new alerts per client per day; beyond that, one digest line. No message for re-pricing or code changes. Those go into a weekly staff digest if Brian wants one later; it is not part of this build.
- **During shadow mode,** messages say "Shadow: the client does not see this yet."

## 7. What it costs to run

| Item | Estimate |
|---|---|
| Database storage | Under 200 MB at 90-day listing retention. Negligible on the current plan, under $1 a month. |
| GitHub Actions | About 5 minutes a day, about 150 minutes a month, within the plan's included minutes |
| pg_cron hourly SQL check | Seconds an hour; no GitHub minutes |
| Slack | Free |
| Supabase compute | One extra read pass a day per client, the same reads a signed-in page load makes |

## 8. Edge cases

| Case | Handling |
|---|---|
| Collector outage (no Buy Box readings) | No confirmation without a fresh reading (3.2). A gap never reverses or confirms anything. If the share of listings read in the last 26 hours falls below 90%, the hourly check stops opening alerts and posts one "collector quiet" note. On 4 Dec the Fender history had 7 empty hours. |
| Keepa partial days | Stock compares complete days only (1.3). The 8 Dec drop of 2.56 points would not have fired. |
| Toolbelt outage, 9 Dec | That was an agent access tool (decision 251), not a collector. The job uses the review account and the database, not Toolbelt. |
| Hourly flips (Keepa featured offer) | The 24-hour confirmation, plus one alert per figure per 7 days. A listing that flaps withheld, present, withheld counts once. |
| Withheld, then no active offer | Treated as a stock change, not a Buy Box change. If the listing goes to no active offer while confirming, the Buy Box alert is marked reversed and the stock rule decides. Brian Watson should check whether those readings are really "no offer" (Worker 38.26). |
| SmartScout reload, formula or code change | Re-pricing and code changes never fire (3.3). |
| A daily save fails | Nothing partial is saved for that client, and #operations is told (the SC-05 pattern). The next day compares with the last good save, and the 1-day window reads as "since {day}" in the tooltip. |
| New listings added to monitoring | They enter as state "new", never as a change, so a catalog import does not fire |
| A change on a figure with no prior save | No alert; it waits for the first comparison |
| Line 2 runs above a listing's own 12-month sales (Worker 38.26 issue 1) | Alerts use the approved line 2 as it stands. If Brian caps line 2, the alert dollars follow automatically. |

## 9. Decisions for Brian

1. **Figures in the change headline.**
   - Recommend: keep the headline figure-free (decision 192), with the count and dollar on the change card.
   - Alternative: allow one count and one dollar in change headlines only: "Fender lost the Buy Box on 2 top listings today. Acting this week recovers about $45K a month."
2. **What the client sees in the first 24 hours.**
   - Recommend: nothing. Experts get Slack within the hour. Every big flip in 49 days except one reversed within 14 hours.
   - Alternative: a "New, confirming" tag on screen at once, with dollars after 24 hours (PM outline).
3. **Thresholds.**
   - Recommend: Buy Box $5K a month in 1 day or $10K over 7 days, with no count rule. Stock: 2 points and 5 listings in 1 day, or 3 points over 7 days. Rollups: $10K a month from state changes.
   - Alternative: the outline's $10K a month or 3 or more listings. The dollar part never fires confirmed, and the count part fires on 26 of 49 days.
4. **The change card on Summary.**
   - Recommend: it replaces the focal card for 7 days and carries its own analyst-estimate dollar, so Summary briefly shows two dollar figures.
   - Alternative: keep today's focal card, add only the marker and the "New" tag, and put the dollar in the marker's tooltip.
5. **Shadow period.**
   - Recommend: 14 days of alerts to the table and Slack only. Brian then reviews the real fire rates on the app's own figures before the client sees anything.
   - Alternative: go live on the client screen at once.

## 10. Build plan

Two workers, in sequence, after Brian answers section 9. Both use Opus: the comparisons and confirmation rules are judgment work, and the display touches the approved ST-01 layout.

**Worker A: data and alerts (about $40)**

| File | Change |
|---|---|
| `supabase/migrations/<ts>_change_alerts.sql` | Three tables, two save functions, RLS, select grants. Additive; a PM agent applies it (decision 252). |
| `supabase/migrations/<ts>_change_alerts_writer.sql` | EXECUTE on the new functions for `score_snapshot_writer`. Brian Watson applies or approves it. |
| `supabase/migrations/<ts>_change_alerts_cron.sql` | pg_cron dispatch of `daily-figures.yml`, plus the hourly check function and job. Additive; the Vault secrets are Brian Watson's step. |
| `scripts/save-daily-figures.ts` | Daily save, comparisons, alert states, Slack, and `--rebuild` backfill |
| `lib/change-alerts/rules.ts` | Pure thresholds, windows, the three-part split, caps. No client names. |
| `.github/workflows/daily-figures.yml` | The SC-05 workflow shape |
| `scripts/change-alerts.test.ts`, `supabase/tests/change_alerts.test.sql` | Every rule and state; 10 Dec as a fixture (confirming, then confirmed or reversed); 27 Nov as a reversal fixture; client isolation |

**Worker B: display (about $30)**

| File | Change |
|---|---|
| `lib/story/change.ts` | Pure: the leading alert per story, headline templates, the change card, the "New" tag model |
| `lib/story/build-stories.ts`, `lib/story/headline.ts`, `lib/story/cards.ts` | Wire the change in; the standing headline is unchanged when no alert is active |
| `lib/canvas-sdk/story/StoryCard.tsx`, `story-card.css` | Sparkline marker and label; the "New" tag |
| Hero face components | The "New" tag beside hero figures |
| `scripts/change-story.test.ts` | Every template state; one focal card; no repeats |
| `docs/fdd/story-layer.md`, `docs/fdd/changelog.md` | Proposed new row, or an ST-02 Evidence line. Brian approves the status in the PR body. |

**Acceptance:**

- Screenshots for Fender and Ledlenser at 1280 by 720 and 1920 by 1080, signed in with the review account.
- 10 Dec replayed from the backfill.
- `npm test` green.
- The 540 px column limit holds.

**Total:** about $70, and about two working days end to end, plus the 14-day shadow period.

## Brian Magazu's answers, 10 Dec 2026 (decision 254)

1. Change headlines may carry the count and the monthly dollar figure; standing headlines stay figure-free.
2. First 24 hours: hidden from the client; the expert gets the Slack note within the hour.
3. Thresholds: this spec's (Buy Box $5K a month in a day or $10K a month over 7 days, counted after 24 h; stock 2+ points and 5+ listings in a day, or 3+ points over 7 days).
4. The change card replaces the Summary focal card while a change is active (7 days).
5. Trial: 7 days Slack-only before clients see anything.
Build approved: data and alerts first, then display. Watson grants the writer login and stores the Slack secret.
