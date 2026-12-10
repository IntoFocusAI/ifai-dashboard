// Pure helpers for lenny-events (no network), so they can be unit-tested.

const enc = new TextEncoder();

/** Slack request signing: v0=HMAC_SHA256(secret, "v0:{ts}:{body}"), hex. */
export async function slackSignature(secret: string, ts: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(`v0:${ts}:${body}`)));
  return "v0=" + Array.from(mac, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** True when the signature is valid and the timestamp is within 5 minutes of now. */
export async function verifySlack(
  secret: string,
  ts: string | null,
  sig: string | null,
  body: string,
  nowSec = Date.now() / 1000,
): Promise<boolean> {
  if (!ts || !sig || !/^\d+$/.test(ts)) return false;
  if (Math.abs(nowSec - Number(ts)) > 300) return false;
  return safeEqual(await slackSignature(secret, ts, body), sig);
}

/** Removes Lenny's own @mention and tidies whitespace. */
export function stripMention(text: string, botUserId: string | undefined): string {
  let t = text ?? "";
  if (botUserId) t = t.replaceAll(`<@${botUserId}>`, "");
  return t.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

/** The DM Lenny sends Watson for one mention. */
export function dmText(opts: {
  user: string;
  channel: string;
  request: string;
  permalink?: string;
  listNote: string;
}): string {
  const quoted = (opts.request || "(no text, just the tag)")
    .split("\n")
    .map((l) => `> ${l}`)
    .join("\n");
  const link = opts.permalink ? `\n<${opts.permalink}|Open the message>` : "";
  return `📥 <@${opts.user}> tagged Lenny in <#${opts.channel}>:\n${quoted}${link}\n${opts.listNote}`;
}

/** Slack rich_text value for a text cell. */
export function richText(text: string) {
  return [{
    type: "rich_text",
    elements: [{ type: "rich_text_section", elements: [{ type: "text", text }] }],
  }];
}

export interface ListColumns {
  request: string; // text (primary)
  from: string; // user
  channel: string; // channel
  link: string; // message
  assignee?: string; // todo_assignee (user)
}

/** initial_fields for slackLists.items.create. */
export function listFields(
  cols: ListColumns,
  v: { request: string; user: string; channel: string; permalink?: string; owner: string },
) {
  const f: Record<string, unknown>[] = [
    { column_id: cols.request, rich_text: richText(v.request.slice(0, 3000) || "(no text)") },
    { column_id: cols.from, user: [v.user] },
    { column_id: cols.channel, channel: [v.channel] },
  ];
  if (v.permalink) f.push({ column_id: cols.link, message: [v.permalink] });
  if (cols.assignee) f.push({ column_id: cols.assignee, user: [v.owner] });
  return f;
}
