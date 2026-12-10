// lenny-events: receives Slack Events API calls for the Lenny app.
//
// When someone writes @Lenny in a channel or group DM Lenny is in:
//   1. Lenny adds 👀 to the message
//   2. a row goes into the "Lenny inbox" Slack List (assigned to Watson)
//   3. Lenny replies in the thread: "✅ Added to Watson's to-do list."
//   4. Lenny DMs Watson the text, a link, and whether the list row was added
//
// Secrets (Supabase → Edge Functions → Secrets): LENNY_BOT_TOKEN, LENNY_SIGNING_SECRET.
// Not secret, set below (env overrides allowed): owner user id, list id, list column ids.
// Setup, tests and rollback: README.md in this folder.
// Deploy with JWT check off: Slack signs its requests and the function verifies the signature.

import { dmText, type ListColumns, listFields, stripMention, verifySlack } from "./lenny.ts";

const OWNER_USER_ID = Deno.env.get("LENNY_OWNER_USER_ID") ?? "U0BUPGZ3ADN"; // Brian Watson
// "Lenny inbox" Slack List, created by Lenny 10 Dec 2026 and shared with Watson as owner.
const LIST_ID = Deno.env.get("LENNY_LIST_ID") ?? "F0CRB6G101H";
const LIST_COLUMNS: ListColumns = Deno.env.get("LENNY_LIST_COLUMNS")
  ? JSON.parse(Deno.env.get("LENNY_LIST_COLUMNS")!) as ListColumns
  : {
    request: "Col0CRFE340KY",
    from: "Col0CRC4D66AZ",
    channel: "Col0CRK9SF4V7",
    link: "Col0CR22306ET",
    assignee: "Col01",
  };

function env(name: string): string {
  const v = Deno.env.get(name);
  if (!v) throw new Error(`missing env ${name}`);
  return v;
}

// deno-lint-ignore no-explicit-any
async function slack(method: string, payload: Record<string, unknown>): Promise<any> {
  const res = await fetch(`https://slack.com/api/${method}`, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${env("LENNY_BOT_TOKEN")}`,
      "Content-Type": "application/json; charset=utf-8",
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10_000),
  });
  const json = await res.json().catch(() => ({ ok: false, error: `http ${res.status}` }));
  return json;
}

async function permalink(channel: string, ts: string): Promise<string | undefined> {
  const url = `https://slack.com/api/chat.getPermalink?channel=${encodeURIComponent(channel)}&message_ts=${encodeURIComponent(ts)}`;
  const res = await fetch(url, {
    headers: { "Authorization": `Bearer ${env("LENNY_BOT_TOKEN")}` },
    signal: AbortSignal.timeout(10_000),
  });
  const json = await res.json().catch(() => ({}));
  return json.ok ? json.permalink : undefined;
}

// deno-lint-ignore no-explicit-any
async function handleMention(ev: any, botUserId: string | undefined): Promise<void> {
  if (!ev.user || ev.bot_id || ev.user === botUserId) return;
  const channel: string = ev.channel;
  const ts: string = ev.ts;
  const request = stripMention(ev.text ?? "", botUserId);

  const [react, link] = await Promise.all([
    slack("reactions.add", { channel, timestamp: ts, name: "eyes" }),
    permalink(channel, ts),
  ]);
  if (!react.ok && react.error !== "already_reacted") console.error("reactions.add", react.error);

  let listNote = "";
  if (LIST_ID) {
    const item = await slack("slackLists.items.create", {
      list_id: LIST_ID,
      initial_fields: listFields(LIST_COLUMNS, {
        request,
        user: ev.user,
        channel,
        permalink: link,
        owner: OWNER_USER_ID,
      }),
    });
    listNote = item.ok ? "✅ Added to Watson's to-do list." : `⚠️ Not added to Watson's to-do list: ${item.error}`;
    if (!item.ok) console.error("slackLists.items.create", JSON.stringify(item));
  }

  // Tell the person who asked, under their message.
  const reply = await slack("chat.postMessage", {
    channel,
    thread_ts: ev.thread_ts ?? ts,
    text: listNote.startsWith("✅") ? listNote : "📨 Sent to Watson.",
  });
  if (!reply.ok) console.error("thread reply", reply.error);

  const dm = await slack("chat.postMessage", {
    channel: OWNER_USER_ID,
    text: dmText({ user: ev.user, channel, request, permalink: link, listNote }),
    unfurl_links: false,
    unfurl_media: false,
  });
  if (!dm.ok) console.error("chat.postMessage", dm.error);
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("ok");
  const body = await req.text();
  const ok = await verifySlack(
    env("LENNY_SIGNING_SECRET"),
    req.headers.get("x-slack-request-timestamp"),
    req.headers.get("x-slack-signature"),
    body,
  );
  if (!ok) return new Response("bad signature", { status: 401 });

  const payload = JSON.parse(body);
  if (payload.type === "url_verification") {
    return new Response(payload.challenge, { headers: { "Content-Type": "text/plain" } });
  }
  // Slack retries when we're slow; the first delivery already did the work.
  if (req.headers.get("x-slack-retry-num")) return new Response("ok");

  if (payload.type === "event_callback" && payload.event?.type === "app_mention") {
    const botUserId: string | undefined = payload.authorizations?.[0]?.user_id;
    const work = handleMention(payload.event, botUserId).catch((e) => console.error("mention", e));
    // Answer Slack within 3 seconds; finish the work in the background.
    // deno-lint-ignore no-explicit-any
    const rt = (globalThis as any).EdgeRuntime;
    if (rt?.waitUntil) rt.waitUntil(work);
    else await work;
  }
  return new Response("ok");
});
