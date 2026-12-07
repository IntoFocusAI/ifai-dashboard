# Pipeline watch protocol for any number of clients (live for Ledlenser, 7 Dec 2026)

For Brian Magazu's ask of 3 Dec 2026: new clients are added through a client list, not by editing alert code.
Registry: `supabase/migrations/20261207120000_pipeline_watch_registry.sql`, seed rows in `20261207120100_pipeline_watch_seed_ledlenser.sql`.
Watchdog code: `docs/toolbelt/client_pipeline_watchdog.js`.

## Live ids

| Client | Assistant | Wrench `client_pipeline_watchdog` | Workflow | Schedule |
|---|---|---|---|---|
| Ledlenser | 2b7f7953-4eb9-4873-a636-3706d4ce3cd0 | d9d80efd-13de-4adf-9a50-c5c7f2091aa8 (v2) | c47be4c0-3ef5-4d51-b28f-06f250c84708, "Pipeline watchdog: Ledlenser to #data-alerts" | hourly at :35 UTC, step timeout 240000 ms |
| Fender | 8a2db70d (FenderTest) | not yet: Fender still runs `fender_slack_watchdog` (ba72bbdd) with its own job list | | |

State file in each assistant's storage: `watchdog/pipeline_watchdog_state.json`. Rollback for one client: pause its watchdog workflow (workflow delete is disabled for assistants).

## Rules

1. **One registry, in the database.** `command.pipeline_watchers` has one row per client assistant.
   `command.pipeline_jobs` has one row per scheduled job. Both have RLS on and no anon or authenticated access. These move to `core` with `tenant_id` when the core migration lands.
2. **Schedule client jobs only as workflows** with a wrench step and `timeoutMs`. Do not use prompt or wrench scheduled tasks. Fender's 20 legacy tasks stay registered as they are.
3. **One watchdog per client assistant, all running the same code** (`client_pipeline_watchdog`). Toolbelt workflows and their executions can only be read from their own workspace. From Fender, `list_executions` on a Ledlenser workflow returns `[]`, which looks like "never ran", and `get` is refused.
4. **Fender's watchdog is the hub** (after its switch-over, not yet). It also checks that every other client's watchdog has run in the last 3 hours. It does this with `list_chats` on that client's assistant, which does work across assistants. Until a watcher row has `is_hub = true`, each client watchdog posts one 🟠 *No hub check* alert, so the gap is visible; it resolves when the hub row exists.
5. **Nothing goes unwatched without a warning.** A scheduled job with no registry row raises 🟠 *Unregistered job*. A registry row whose job is paused or deleted raises 🟠 *Registered job missing or paused*.
6. **Alerts name the client.** The first line reads `🔴 [Ledlenser] Job not running: Walmart price checker`. The client name comes from `command.organizations`. All clients post to #data-alerts (C0CGQ6EBL5V) unless the watcher row names another channel.
7. **Every client with an AI battery gets the stall rules.** Set `pipeline_watchers.battery_check` to give its tables, start days and start hour. The rules are: (a) not published within 72 h (a run closed as failed is skipped, so closing an abandoned run resolves it); (b) no answer saved for 3 h; (c) no run started on a start day; (d) sub-chat lane missing or stuck.

## Onboarding checklist for a new client

1. Add the client to `command.organizations` and `command.client_organizations` (login roles work).
2. Create the client's Toolbelt assistant. Connect Slack and `/invite @Toolbelt` to #data-alerts.
3. Add a `command.pipeline_watchers` row with the assistant id and `battery_check` (or null). This is a migration file in `supabase/migrations`.
4. Build each pipeline job as a workflow. Add one `command.pipeline_jobs` row per workflow in the same migration. Each row needs a stale time of about 2× the interval plus 1 h, a severity, plain "what this affects" text, and a `freshness` record if the job writes `job_state`.
5. Save `client_pipeline_watchdog` in the assistant (copy the code exactly, plus the connect-retry block). Create its hourly workflow at a free minute, with the inputs `assistantId` and `selfWrenchId`.
6. Run the watchdog once with `dryRun: true`. Expect no *Unregistered job* lines. If a workflow read comes back empty while workflows are registered, the watchdog reports one *Watchdog check failed* instead of a *missing* alert per job (that is what a cross-assistant read looks like).
7. Put the watchdog workflow id in `pipeline_watchers.watchdog_workflow_id`. The hub starts checking it.
8. Run one live check and read #data-alerts back to confirm the post landed. Toolbelt reports "sent" even when nothing posts.
9. Record it in the client's onboarding notes and in WATSON-TODO.

## Ledlenser go-live (7 Dec 2026)

- 12 scheduled workflows, all registered in `command.pipeline_jobs`; the manual-only `zz_tmp_ledlenser_probe_workflow` is skipped by name. 0 scheduled tasks.
- Dry run: no *Unregistered job* lines, no check errors, battery rules 0 open. Every job's last run was inside its stale time.
- Battery runs 3308440d (27 Nov) and c1f7d8fe (30 Nov) were closed as failed at 16:16 UTC that day. Before the close, rule (a) flagged both; after it, neither.
- First live run (16:22 UTC) posted one message to #data-alerts, read back from Slack: 🟠 *[Ledlenser] No hub check: this watchdog*.
