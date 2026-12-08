# Database tests

`bash supabase/tests/run.sh` starts a throwaway local Postgres cluster, loads the files listed in
`load-order.txt` (the hosted structure, pending repo migrations, the migrations under test, then
made-up rows), and runs every `*.test.sql` here. A test fails by raising an error. It never
connects to the hosted project. CI runs it on every pull request that touches `supabase/`
(`.github/workflows/db-tests.yml`).

Needs Postgres 15 or later server binaries (`initdb`, `pg_ctl`, `psql`); set `PG_BIN` if they are
not on `PATH`.

## Tests

| File | Checks |
| --- | --- |
| `write_rpcs_no_anon.test.sql` | 1.6 Step 0a: anon and PUBLIC cannot execute the five write functions; signed-in users reach the function body. |
| `catalog_guard.test.sql` | 1.6: nothing with client data is selectable by anon; every view over client data has `security_invoker`; every client table has RLS and a membership policy and no literal `true` policy; materialized views are not selectable by signed-in users; every SECURITY DEFINER function over client data that signed-in users can call checks membership; signed-in users reach only the listed `private` helpers; no default privileges for anon in client schemas. Read-only, so it can also be run against staging after applying. |
| `client_isolation.test.sql` | 1.6: every relation with client data (found from the catalog) for 7 actors in the command sign-in model: anon is refused; org A (fender) Leads and Users see exactly org A's data and none of org B's (ledlenser), and the reverse; staff (`intofocus_admin`) see both; a removed member and a signed-in user with no org see nothing; backend-only relations are refused to every signed-in user. Also materialized view readers, `canvas_score_snapshots` by name, and set-aside write and reopen across orgs. |
| `read_functions.test.sql` | 1.6: the read functions that return client data give rows to members and staff only, and refuse anon; the three unchecked `command.fmic_ai_*` functions are refused to signed-in users. |
| `r10_retailer_rows.test.sql` | R-10 step 1 (20261123170000): retailer seeds (Fender 4, Ledlenser Walmart only); staff read both clients' retailer lists, observations and views, a Fender member only Fender, a Ledlenser member only Ledlenser, a signed-in user with no org nothing, anon is refused; canvas_retail_prices keeps the last priced check over a later failed one and computes leakage = price − MAP; observations are append-only (signed-in users cannot write, service_role inserts but cannot update, delete or truncate, and the trigger refuses a non-owner even with a grant); grants are explicit and views run as the caller. |
| `r15_price_matches.test.sql` | R-15 (20261123190000): staff read both clients' price-match searches, results and views, each member only their client, anon nothing; the views show the latest completed search over a later failed one, flag a changed benchmark, keep an unlisted seller under its domain and compute landed = item + shipping; the tables are append-only; grants explicit and views run as the caller; a member can ignore (set aside on `price_match` with `keep_amazon_price`) and restore through the existing functions, and another client's member cannot. |
| `withheld_offer_seller.test.sql` | R-15 (a) (20261123210000): staff read both clients' `canvas_withheld_offer_sellers`, each member only their client, anon nothing; only listings whose offers were read show; seller_names follows seller_ids with null where unknown; today's Featured Offer state rides along; grants explicit and the views run as the caller. |
| `retailer_lists.test.sql` | Retailer lists per client (20261123220000): Guitar Center on Fender's list only, display only (not a MAP channel, not active); Fender's MAP channels stay Walmart and Musician's Friend; Ledlenser's list is the starting set (Walmart) with nothing of Fender's; `canvas_retailers` names Guitar Center. |
| `login_roles.test.sql` | Login roles: `command.client_organizations` is seeded from `data/clients/*.json` (client_key = org slug) and closed to anon and signed-in users; `command.my_clients()` and the `can_read_*` helpers give staff every client and Org Leads / Org Users only their org's client (removed members, inactive orgs and users with no org get nothing); Org Leads can add, edit and remove only `org_viewer` rows in their own org; staff `org_admin` rows on client orgs are removed; the guarded Brian Magazu staff insert works once his auth user exists. |
| `client_questions.test.sql` | A-08 (20261207160000): staff add and edit questions for Fender, Ledlenser and a made-up third client through the same functions (keys use the client's own letter, `q` for a new client); an Org Lead cannot write; members read only their own client's list and no history; anon executes nothing; every change is a version that records which fields changed, and a type-only edit keeps `wording_since`; duplicate wording, unknown types, unknown clients and rotating fact-check wording are refused; the collectors' view turns types into the stored role and headline group. Rolled back at the end. |
| `ai_answer_readings.test.sql` | A-12 (20261207193439, 20261207201046, 20261207210625, 20261207213858): a Fender Lead reads only Fender's answer readings (with the stored question type) and coverage, a Ledlenser admin only Ledlenser's, a user with no org nothing, staff every client including a made-up third client through the same function; anon executes neither function and signed-in users cannot read the table or the backend view; an unknown client is refused; coverage counts answered shopping calls against finished readings (`empty` counts). 20261207201046: certainty and its reason are stored with a reading and are not readable directly by anon or signed-in users. 20261207210625: escalation, first reading, rules version, input hash and reuse are stored; rows read under other rules are selectable; the counted coverage gate counts only the types that count toward wins (other types are reported, never required), matches the backend view for staff and gives a Ledlenser admin nothing for Fender; anon cannot execute it. 20261207213858: the brand family is applied when outcomes are read (a Squier pick is a Fender win, another brand a loss, no clear pick and error text keep their own outcome, a client with no brand family gets no win or loss until one is stored), each member sees only their own client, the table is not readable directly and anon cannot execute the function. The row checks are verified on production because the fixture drops CHECK constraints. Rolled back at the end. |
| `ai_answer_reviews.test.sql` | A-12 expert check (20261207214400): the Monday set caps the could-change-a-win list at 20 and states the total, finds a family brand through its words, carries older unreviewed ones over, includes a made-up third client, leaves out branded-consideration and reused readings, and draws a repeatable 20-answer sample of the week's Unbranded Discovery readings (another seed draws another); the importer lists every problem and saves nothing on a bad paste, saves a good paste once, and stores right / wrong / no clear pick / unsure as expected; reviewed answers leave the set; `ai_answer_readings_reviewed` gives the expert's call (also to a reused reading) and ignores unsure and changed-text reviews; client members cannot build the sheet, import or read the table, staff can; anon executes nothing. Rolled back at the end. |
| `core_isolation.test.sql` | Core migration Phases 1–2 (20261208160050, 20261208161211): every `core` and `migration` table and partition has RLS; anon has no schema usage or grants; partitions have no direct grants; observations are append-only for `service_role`; partitions exist from Nov 2025 to Jun 2027; a Fender Lead and User see only Fender's tenant, listings and prices, a Ledlenser admin only Ledlenser's, staff both, a removed member and a user with no org nothing, anon is refused; backend-only tables (seller, member_scope, crosswalk, backfill checks, partitions) are refused to staff; signed-in users cannot write; running the Phase 2 backfill a second time adds no rows. Rolled back at the end. |
| `core_history_backfill.test.sql` | Core migration Phase 3a (20261208164607): with fixture legacy rows, the backfill queue runs to the end with no failed chunk; Keepa days inside the 13-month window become price and rank rows (Buy Box shipping and Amazon in-stock kept), days before it stay behind; retailer checks keep their status with hyphen-free channel names; the Buy Box hash log gives one offer row per Featured Offer change (a Musician's Friend-only change is skipped) and new winners become sellers; nothing lands in a default partition. Rolled back at the end. |
| `core_history_backfill_3b.test.sql` | Core migration Phase 3b–3d (20261208165341): AI answers get the prompt revision in force when they were made, "Fender/Squier" maps to the Fender brand, `fender_win` becomes `client_win`, one engine run per engine, citations and probe plans follow, answers are in the crosswalk and a second AI copy adds nothing; listing content rows that changed only a stock metric are skipped; each spec readiness row gives an Amazon observation and, where a brand page was recorded, a brand-site one; findability attempts become web-page observations. Rolled back at the end. |
| `core_history_catchup.test.sql` | Core migration Phase 3c (20261208182114): after the first copy, new legacy Keepa days, retailer checks, Buy Box changes, content changes, spec rows, findability attempts and AI answers are copied by the catch-up chunks; a second catch-up adds nothing; a new answer joins its audit run's existing engine run, a late citation is filled in, and the audit run's status is refreshed. Rolled back at the end. |
| `core_record_keepa_days.test.sql` | Core migration Phase 4 (20261208190250): `core.record_keepa_days` writes a collector run's Keepa rows once, skips days unchanged since the latest reading, adds a new reading when a day changes, ignores a price Keepa stopped reporting, counts ASINs not in core, keeps one reading_run per collector run, writes nothing to default partitions, and refuses `authenticated`. Rolled back at the end. |
| `core_record_retail_checks.test.sql` | Core migration Phase 4 (20261208193408): `core.record_retail_checks` writes a retailer checker's rows once (a retry adds nothing), keeps priced, no_match and check_failed rows, maps the channel from the domain when the retailer is missing, counts ASINs not in core, keeps one reading_run per collector run, lets the catch-up copy add nothing on top, and refuses `authenticated`. Rolled back at the end. |
| `core_record_spec_checks.test.sql` | Core migration Phase 4 (20261208194003): `core.record_spec_checks` writes a spec run's readiness rows (Amazon and brand-site observations) and findability attempts (web_page observations) once, keeps one reading_run per run and source, counts ASINs not in core, lets the catch-up copy add nothing on top, and refuses `authenticated`. Rolled back at the end. |
| `core_record_catalog_content.test.sql` | Core migration Phase 4 (20261208194718): `core.record_catalog_content` adds a listing (and crosswalk row) for a new catalog ASIN, refreshes a changed listing and leaves an unchanged one alone, adds a content snapshot only when the content hash changes (volatile and bookkeeping fields do not count), uses the same hash as the history trigger and the Phase 3 copy, and refuses `authenticated`. Rolled back at the end. |
| `core_record_offers.test.sql` | Core migration Phase 4 (20261208195145): `core.record_offers` adds and refreshes sellers, adds an offer observation only when the Featured Offer state changes (another map column changing does not count), adds an unknown winner as a seller, counts ASINs not in core, keeps one reading_run per run that wrote offers, and refuses `authenticated`. Rolled back at the end. |
| `ai_current_run_isolation.test.sql` | 20261207230000: the current AI run views (`public.canvas_ai_current_run`, `ledlenser.canvas_ai_current_run`) give a Fender member only Fender's run, a Ledlenser member only Ledlenser's, staff both, a user with no org neither, anon nothing; both private views run as the caller; and a `CREATE OR REPLACE VIEW` without `security_invoker` (the 7 Dec regression) opens the other client's run until the migration's `ALTER VIEW` closes it. Rolled back at the end. |
| `data_parity_check.test.sql` | X-40 data parity (20261208165746): a client missing a source another client has fails with "Needs fix" (the 8 Dec Ledlenser API fact-check gap, by shape), and passes once it has rows; a made-up third client fails every expected source; old rows show their date and fail; error calls are not data; a staff-stated reason passes the gap, a reason on a client with data is reported as no longer needed, clearing it fails again, `*` covers every client; a Fender Lead cannot run the check or state a reason; anon executes nothing and signed-in users cannot read the reasons table. Rolled back at the end. |

Each actor runs the way PostgREST runs a request: session user `authenticator`, then
`SET ROLE anon` or `authenticated`, with `request.jwt.claims` set.

## Fixtures

- `00_supabase_roles.sql`: the Supabase pieces the hosted snapshot does not include: `anon`,
  `authenticated`, `service_role` and `authenticator`, a one-column `auth.users`, and
  `auth.uid()` / `auth.jwt()` / `auth.role()` reading `request.jwt.claims` as PostgREST sets them.
- `30_hosted_structure.sql`: **generated** by `build_hosted_fixture.py` from the read-only hosted
  catalog snapshot of 2026-11-18 (client-portal-pm `docs/schema-snapshot/2026-11-18/out`). It
  recreates the hosted schemas, types, 115 tables, constraints, indexes, 69 functions, 100 views,
  6 materialized views, triggers, RLS flags, 99 policies and every grant. Structure only; the
  snapshot has no rows. Regenerate with:

      python3 -I supabase/tests/fixtures/build_hosted_fixture.py <snapshot>/out \
          > supabase/tests/fixtures/30_hosted_structure.sql

  Checked by running the snapshot's own catalog queries against the local copy: types, indexes,
  triggers, policies, column, routine and schema grants match exactly; relation grants match
  except `MAINTAIN` (Postgres 17 only). Differences that do not affect these tests: foreign keys
  are added `NOT VALID`, schema comments are not copied, Postgres 16 prints some view definitions
  differently, Supabase platform roles are plain roles, extensions other than pgcrypto and
  uuid-ossp are left out, and pg_cron jobs are listed as comments only.
- `40_command_accounts.sql`: made-up command sign-in rows shaped like production on 2026-11-23
  (platform org with two staff who also hold `org_admin` on fender and ledlenser, plus Leads,
  Users and a removed member). Loaded before the login-roles migrations so their seed and
  clean-up run against realistic rows.
- `90_test_accounts.sql`: made-up memberships and rows, loaded after the migrations. Org A is the
  command org `fender` (`command`, sandbox client `cl_fender`, set-aside client `fmic`); org B is
  `ledlenser` (`ledlenser`, `cl_ledlenser`, `ledlenser`); a staff user (`intofocus_admin` on the
  platform org) belongs to neither. It puts at least one row in
  every client table (a generic filler that reads column types and defaults; ledlenser_private.retail_price_observations gets an explicit row), and drops CHECK
  constraints on the tables it fills so made-up values need not match URL patterns (checks do not
  affect grants, policies or views).


`load-order.txt` also loads `20261118160000_prompt_rpcs_staff_only.sql`, which predates the 2026-11-18
snapshot's structure.

On macOS, set `PG_BIN` to a Homebrew Postgres, for example
`PG_BIN=/opt/homebrew/opt/postgresql@17/bin bash supabase/tests/run.sh`.
