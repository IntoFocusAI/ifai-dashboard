# lenny-events

Lenny is a Slack bot that posts for Brian Watson. When Claude writes a message for Watson, it goes out
as Lenny instead of Watson's own account, so people can tell the two apart. Not dashboard code.

This function handles **@Lenny mentions**. When someone writes @Lenny in a channel or group DM that
Lenny is in:

1. Lenny adds 👀 to the message.
2. A row is added to the **Lenny inbox** Slack List (`F0CRB6G101H`): Request, From, Channel, Message,
   with Assignee set to Watson. Watson owns the list.
3. Lenny replies under the message: "✅ Added to Watson's to-do list." If adding the row failed, it
   replies "📨 Sent to Watson." instead.
4. Lenny DMs Watson the text, a link to the message, and whether the list row was added.

Slack retries a delivery if the function is slow to answer. Those retries are ignored, so one mention
gives one row and one DM.

## Setup (done 10 Dec 2026)

1. **Slack app** "Lenny". Bot scopes: `chat:write`, `reactions:write`, `im:write`,
   `app_mentions:read`, `lists:write`. Event subscription `app_mention`, with the request URL
   `https://<project-ref>.supabase.co/functions/v1/lenny-events`.
2. **Function secrets** (Supabase → Edge Functions → Secrets):
   - `LENNY_BOT_TOKEN`: Lenny's `xoxb-…` token. This is not `SLACK_BOT_TOKEN`, which belongs to
     status-alerts.
   - `LENNY_SIGNING_SECRET`: from the app's Basic Information page.
   - Optional overrides: `LENNY_OWNER_USER_ID`, `LENNY_LIST_ID`, `LENNY_LIST_COLUMNS` (JSON
     `{request, from, channel, link, assignee}`). The defaults are set in `index.ts`.
3. **Deploy** with the JWT check off. The function checks Slack's signature itself.

   ```sh
   supabase functions deploy lenny-events --no-verify-jwt --project-ref <project-ref>
   ```

## Local checks

```sh
cd supabase/functions/lenny-events
deno test --no-lock && deno check --no-lock index.ts && deno lint
```

## Rollback

- **Pause:** turn off Event Subscriptions in the Slack app. Mentions then stop arriving.
- **Remove:** `supabase functions delete lenny-events`, then delete the two `LENNY_*` secrets.
