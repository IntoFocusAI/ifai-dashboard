# Pipeline watch protocol for any number of clients (live for Ledlenser and Fender, 7 Dec 2026)

For Brian Magazu's ask of 3 Dec 2026: new clients are added through a client list, not by editing alert code.
Registry: `supabase/migrations/20261207161712_pipeline_watch_registry.sql`, seed rows in `20261207161730_pipeline_watch_seed_ledlenser.sql` and `20261207200052_pipeline_watch_seed_fender.sql`.
Watchdog code: `docs/toolbelt/client_pipeline_watchdog.js` (every client except Fender) and `docs/toolbelt/fender_slack_watchdog.v16.js` (Fender, the hub).

## Live ids

| Client | Assistant | Wrench `client_pipeline_watchdog` | Workflow | Schedule |
|---|---|---|---|---|
| Ledlenser | 2b7f7953-4eb9-4873-a636-3706d4ce3cd0 | d9d80efd-13de-4adf-9a50-c5c7f2091aa8 (v2) | c47be4c0-3ef5-4d51-b28f-06f250c84708, "Pipeline watchdog: Ledlenser to #data-alerts" | hourly at :35 UTC, step timeout 240000 ms |
| Fender (hub) | 8a2db70d-9381-421f-a057-e47fba63a5f1 (FenderTest) | `fender_slack_watchdog` ba72bbdd-3ee7-40d4-b8f3-3eca38c77363 (v16), reads the registry | e2212998-b1a4-4987-bb5e-f36d1ef87ad1, "Slack watchdog: pipeline health to #data-alerts" | hourly at :25 UTC, step timeout 240000 ms |

State file in each assistant's storage: `watchdog/pipeline_watchdog_state.json` (Fender: `watchdog/slack_watchdog_state.json`, unchanged from v15). Rollback for one client: pause its watchdog workflow (workflow delete is disabled for assistants).

## Rules

1. **One registry, in the database.** `command.pipeline_watchers` has one row per client assistant.
   `command.pipeline_jobs` has one row per scheduled job. Both have RLS on and no anon or authenticated access. These move to `core` with `tenant_id` when the core migration lands.
2. **Schedule client jobs only as workflows** with a wrench step and `timeoutMs`. Do not use prompt or wrench scheduled tasks. Fender's 20 legacy tasks stay registered as they are.
3. **One watchdog per client assistant, all running the same code** (`client_pipeline_watchdog`). Toolbelt workflows and their executions can only be read from their own workspace. From Fender, `list_executions` on a Ledlenser workflow returns `[]`, which looks like "never ran", and `get` is refused.
4. **Fender's watchdog is the hub** (live 7 Dec 2026, `is_hub = true` on the Fender row). Each hourly run it reads the newest 100 run chats of every other active watcher's assistant with `list_chats` (this works from inside a Fender wrench across assistants; tested 7 Dec 2026). It alerts 🟠 *Watchdog not running: <Client>* when the newest `Workflow: Pipeline watchdog...` run chat is over 3 hours old, and 🟠 *Watchdog failed: <Client>* when the newest finished one has no "Workflow Completed" message. No database heartbeat is needed, so client watchdogs write nothing. Without a hub row, each client watchdog posts one 🟠 *No hub check* alert.
5. **Nothing goes unwatched without a warning.** A scheduled job with no registry row raises 🟠 *Unregistered job*. A registry row whose job is paused or deleted raises 🟠 *Registered job missing or paused*.
6. **Alerts name the client.** The first line reads `🔴 [Ledlenser] Job not running: Walmart price checker`. Fender's alerts keep their v15 wording with no prefix, so open alerts were not posted again at the switch-over. The client name comes from `command.organizations`. All clients post to #data-alerts (C0CGQ6EBL5V) unless the watcher row names another channel.
7. **Every client with an AI battery gets the stall rules.** Set `pipeline_watchers.battery_check` to give its tables, start days and start hour. The rules are: (a) not published within 72 h (a run closed as failed is skipped, so closing an abandoned run resolves it); (b) no answer saved for 3 h; (c) no run started on a start day; (d) sub-chat lane missing or stuck.

## Onboarding checklist for a new client

1. Add the client to `command.organizations` and `command.client_organizations` (login roles work).
2. Create the client's Toolbelt assistant. Connect Slack and `/invite @Toolbelt` to #data-alerts.
3. Add a `command.pipeline_watchers` row with the assistant id and `battery_check` (or null). This is a migration file in `supabase/migrations`.
4. Build each pipeline job as a workflow. Add one `command.pipeline_jobs` row per workflow in the same migration. Each row needs a stale time of about 2× the interval plus 1 h, a severity, plain "what this affects" text, and a `freshness` record if the job writes `job_state`.
5. Save `client_pipeline_watchdog` in the assistant (copy the code exactly, plus the connect-retry block). Create its hourly workflow at a free minute, with the inputs `assistantId` and `selfWrenchId`. Name the workflow `Pipeline watchdog: <Client> to #data-alerts`: the hub finds its runs by that name.
6. Run the watchdog once with `dryRun: true`. Expect no *Unregistered job* lines. If a workflow read comes back empty while workflows are registered, the watchdog reports one *Watchdog check failed* instead of a *missing* alert per job (that is what a cross-assistant read looks like).
7. Put the watchdog workflow id in `pipeline_watchers.watchdog_workflow_id`. The hub starts checking it.
8. Run one live check and read #data-alerts back to confirm the post landed. Toolbelt reports "sent" even when nothing posts.
9. Record it in the client's onboarding notes and in WATSON-TODO.

## Ledlenser go-live (7 Dec 2026)

- 12 scheduled workflows, all registered in `command.pipeline_jobs`; the manual-only `zz_tmp_ledlenser_probe_workflow` is skipped by name. 0 scheduled tasks.
- Dry run: no *Unregistered job* lines, no check errors, battery rules 0 open. Every job's last run was inside its stale time.
- Battery runs 3308440d (27 Nov) and c1f7d8fe (30 Nov) were closed as failed at 16:16 UTC that day. Before the close, rule (a) flagged both; after it, neither.
- First live run (16:22 UTC) posted one message to #data-alerts, read back from Slack: 🟠 *[Ledlenser] No hub check: this watchdog*.

## Fender switch-over and hub (7 Dec 2026)

- Migration `20261207200052_pipeline_watch_seed_fender.sql`, applied 20:00:52 UTC: the Fender watcher row (`is_hub = true`), 26 `pipeline_jobs` rows (the 20 active scheduled tasks and 6 scheduled workflows), and two new nullable columns `pipeline_jobs.schedule_label` and `alert_ref` so workflow alerts read as before.
- Newly watched: R-15 price-match search (3ac09760), the daily cost report (0e8ca226), and the AI engine error check (985ced2d, created that afternoon; it runs for all clients from Fender's assistant). A workflow that is newer than its stale time and has not run yet is not reported as *not running*.
- `fender_slack_watchdog` v16 reads its job list from the registry: tasks by task id, workflows by workflow id. Thresholds come from `stale_after_hours`. The v15 lists stay in the code as a fallback: if the registry read fails, v16 uses them and posts one 🟠 *Watchdog check failed: registry*. Copy drift and copy write failures stay Fender-only checks. Battery stall rules for Fender stay in `fender_ai_battery_stall_alert` (a7e26aad), so the Fender row has `battery_check` null.
- Parity: v15 and v16 were dry-run side by side, now and with `testAutomationAsOf` replays at 12:00 and 15:20 UTC. They produced the same alerts and messages. The one difference is the sub-chat lane's listed stale time while idle (2 h instead of 0.5 h, no alert). Further dry runs showed the registry fallback and the hub alert working.
- Scheduled tasks are still legacy (rule 2). Moving them to workflows is separate work.
- First live runs: Fender v16 at 20:25 UTC posted nothing (0 new, 0 resolved; hub saw Ledlenser complete). Ledlenser at 20:35 UTC posted ✅ *Resolved: [Ledlenser] No hub check*, read back from #data-alerts.
