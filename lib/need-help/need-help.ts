/**
 * N-07 "Need help?": a signed-in viewer asks their IntoFocus expert about one action. Pure
 * functions only, so they unit-test without a network or a session; the server action in
 * need-help-action.ts wires them to the session, the client list and fetch.
 *
 * Delivery: the #operations Slack incoming webhook (NEED_HELP_SLACK_WEBHOOK_URL). When that is
 * missing or Slack refuses the post, an email to the account expert through Resend
 * (NEED_HELP_FALLBACK_EMAIL, NEED_HELP_EMAIL_FROM, RESEND_API_KEY). Every value is read on the
 * server; the browser never sees the webhook or the key.
 */

import { allowedClient, type ClientAccess } from "@/lib/auth/client-access";

export const NOTE_MAX = 1000;
export const TITLE_MAX = 300;
/** One request per action per user per client in this window (per server instance). */
export const RATE_WINDOW_MS = 5 * 60 * 1000;

export type HelpRequestInput = {
  clientKey: string;
  actionId: string;
  actionTitle: string;
  /** The dashboard path that opens the action, e.g. /dashboard?spoke=aeo&tab=citation-ecosystem. */
  actionPath: string;
  note?: string;
};

export type HelpMessage = {
  clientName: string;
  userName: string;
  userEmail: string;
  actionTitle: string;
  link: string;
  note: string;
};

export type HelpResult =
  | { ok: true; via: "slack" | "email" }
  | { ok: false; reason: "signed_out" | "not_allowed" | "invalid" | "too_soon" | "not_delivered" };

type FailReason = Extract<HelpResult, { ok: false }>["reason"];

/** What the viewer reads after a send, in plain English. */
export const HELP_RESULT_TEXT: Record<"sent" | FailReason, string> = {
  sent: "Sent. Your IntoFocus expert will follow up.",
  signed_out: "Sign in again to send this request.",
  not_allowed: "Your login cannot send requests for this brand.",
  invalid: "This request could not be sent. Refresh the page and try again.",
  too_soon: "You already asked about this action a few minutes ago. Your IntoFocus expert will follow up.",
  not_delivered: "Not sent. Please try again in a minute, or email your IntoFocus expert directly.",
};

export function resultText(result: HelpResult): string {
  return result.ok ? HELP_RESULT_TEXT.sent : HELP_RESULT_TEXT[result.reason];
}

/** Slack mrkdwn treats &, < and > as control characters; user text must not form links or mentions. */
export function slackEscape(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** The request as lines, shared by the Slack post and the email. */
function lines(message: HelpMessage, escape: (text: string) => string): string[] {
  const who = message.userEmail
    ? `${escape(oneLine(message.userName))} (${escape(message.userEmail)})`
    : escape(oneLine(message.userName));
  const note = message.note.trim();
  return [
    `Client: ${escape(message.clientName)}`,
    `From: ${who}`,
    `Action: ${escape(oneLine(message.actionTitle))}`,
    `Link: ${message.link}`,
    `Note: ${note ? escape(note) : "(none)"}`,
  ];
}

/** The Slack incoming-webhook body for one request. */
export function slackHelpPayload(message: HelpMessage): { text: string } {
  return {
    text: [`:raising_hand: *Need help?* request from ${slackEscape(message.clientName)}`, ...lines(message, slackEscape)].join("\n"),
  };
}

/** The fallback email's subject and plain-text body. */
export function emailHelpContent(message: HelpMessage): { subject: string; text: string } {
  return {
    subject: `Need help? ${oneLine(message.clientName)}: ${oneLine(message.actionTitle)}`.slice(0, 200),
    text: [
      "A dashboard user asked for help with an action. The #operations Slack post did not go through, so this came by email.",
      "",
      ...lines(message, (text) => text),
    ].join("\n"),
  };
}

export type HelpDeliveryConfig = {
  webhookUrl: string | null;
  fallbackEmail: string | null;
  emailFrom: string | null;
  resendApiKey: string | null;
};

function envValue(env: Record<string, string | undefined>, name: string): string | null {
  const value = env[name]?.trim();
  return value ? value : null;
}

export function deliveryConfigFromEnv(env: Record<string, string | undefined>): HelpDeliveryConfig {
  return {
    webhookUrl: envValue(env, "NEED_HELP_SLACK_WEBHOOK_URL"),
    fallbackEmail: envValue(env, "NEED_HELP_FALLBACK_EMAIL"),
    emailFrom: envValue(env, "NEED_HELP_EMAIL_FROM"),
    resendApiKey: envValue(env, "RESEND_API_KEY"),
  };
}

export const RESEND_EMAILS_URL = "https://api.resend.com/emails";

type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; status: number }>;

async function post(fetchImpl: FetchLike, url: string, headers: Record<string, string>, body: unknown): Promise<boolean> {
  try {
    const response = await fetchImpl(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * Slack first; email to the account expert when the webhook is missing or Slack refuses the post.
 * `log` gets one line per fallback or failure, never the webhook URL or key.
 */
export async function deliverHelpRequest(
  message: HelpMessage,
  config: HelpDeliveryConfig,
  fetchImpl: FetchLike,
  log: (line: string) => void = () => {},
): Promise<{ ok: true; via: "slack" | "email" } | { ok: false }> {
  if (config.webhookUrl) {
    if (await post(fetchImpl, config.webhookUrl, {}, slackHelpPayload(message))) return { ok: true, via: "slack" };
    log("Need help: the Slack webhook refused the post; trying the email fallback.");
  } else {
    log("Need help: NEED_HELP_SLACK_WEBHOOK_URL is not set; trying the email fallback.");
  }
  if (!config.fallbackEmail || !config.emailFrom || !config.resendApiKey) {
    log("Need help: the email fallback is not configured (NEED_HELP_FALLBACK_EMAIL, NEED_HELP_EMAIL_FROM, RESEND_API_KEY).");
    return { ok: false };
  }
  const content = emailHelpContent(message);
  const sent = await post(fetchImpl, RESEND_EMAILS_URL, { Authorization: `Bearer ${config.resendApiKey}` }, {
    from: config.emailFrom,
    to: [config.fallbackEmail],
    subject: content.subject,
    text: content.text,
    ...(message.userEmail ? { reply_to: message.userEmail } : {}),
  });
  if (sent) return { ok: true, via: "email" };
  log("Need help: the fallback email was refused.");
  return { ok: false };
}

/** Isolation: a viewer sends only for a client their login may open (staff: every client). */
export function canRequestHelp(access: ClientAccess, clientKey: string): boolean {
  return allowedClient(access, clientKey) !== null;
}

/** A dashboard path on this site, never another host: starts with /dashboard, no scheme or //. */
export function safeActionPath(path: unknown): string | null {
  if (typeof path !== "string" || path.length > 600) return null;
  if (!/^\/dashboard(\?|$)/.test(path)) return null;
  if (/[\s\\]/.test(path)) return null;
  return path;
}

/** The input with its text trimmed and bounded, or null when it cannot be sent. */
export function cleanHelpInput(input: unknown): HelpRequestInput | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as Record<string, unknown>;
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
  const clientKey = text(raw.clientKey);
  const actionId = text(raw.actionId);
  const actionTitle = text(raw.actionTitle);
  const actionPath = safeActionPath(raw.actionPath);
  const note = text(raw.note);
  if (!clientKey || !actionId || actionId.length > 200 || !actionTitle || !actionPath) return null;
  if (actionTitle.length > TITLE_MAX || note.length > NOTE_MAX) return null;
  return { clientKey, actionId, actionTitle, actionPath, note };
}

/** A light rate limit with no table: the time of each key's last sent request. */
export type RateStore = Map<string, number>;

export function rateKey(userId: string, clientKey: string, actionId: string): string {
  return `${userId}|${clientKey}|${actionId}`;
}

export function tooSoon(store: RateStore, key: string, now: number, windowMs: number = RATE_WINDOW_MS): boolean {
  const last = store.get(key);
  return last !== undefined && now - last < windowMs;
}

/** Records a sent request and drops keys older than the window so the map stays small. */
export function recordSent(store: RateStore, key: string, now: number, windowMs: number = RATE_WINDOW_MS): void {
  for (const [k, at] of store) if (now - at >= windowMs) store.delete(k);
  store.set(key, now);
}
