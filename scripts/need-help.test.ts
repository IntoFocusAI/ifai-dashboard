// N-07 Need help?: the message builder, the Slack-then-email fallback, the isolation check,
// input cleaning and the light rate limit. No network: fetch is a fake.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { ClientAccess } from "../lib/auth/client-access.ts";
import {
  canRequestHelp,
  cleanHelpInput,
  deliverHelpRequest,
  deliveryConfigFromEnv,
  emailHelpContent,
  RATE_WINDOW_MS,
  rateKey,
  recordSent,
  RESEND_EMAILS_URL,
  resultText,
  safeActionPath,
  slackHelpPayload,
  tooSoon,
  type HelpDeliveryConfig,
  type HelpMessage,
} from "../lib/need-help/need-help.ts";
import { priorityActionPath } from "../components/v3/live/need-help/paths.ts";

const MESSAGE: HelpMessage = {
  clientName: "Acme Audio",
  userName: "Pat Lee",
  userEmail: "pat@acme.example",
  actionTitle: "Fix 12 suppressed listings",
  link: "https://dash.example/dashboard?spoke=retail&tab=suppressed-listings",
  note: "Which ones first?",
};

const FULL: HelpDeliveryConfig = {
  webhookUrl: "https://hooks.slack.example/T/B/x",
  fallbackEmail: "expert@intofocus.example",
  emailFrom: "Dashboard <help@intofocus.example>",
  resendApiKey: "re_test",
};

type Call = { url: string; headers: Record<string, string>; body: Record<string, unknown> };

function fakeFetch(responses: Record<string, number | "throw">) {
  const calls: Call[] = [];
  const impl = async (url: string, init: { headers: Record<string, string>; body: string }) => {
    calls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    const status = responses[url] ?? 404;
    if (status === "throw") throw new Error("network");
    return { ok: status >= 200 && status < 300, status };
  };
  return { calls, impl };
}

test("the Slack message carries client, user, action, link and note", () => {
  const { text } = slackHelpPayload(MESSAGE);
  assert.match(text, /Need help\?\* request from Acme Audio/);
  assert.match(text, /Client: Acme Audio/);
  assert.match(text, /From: Pat Lee \(pat@acme\.example\)/);
  assert.match(text, /Action: Fix 12 suppressed listings/);
  assert.match(text, /Link: https:\/\/dash\.example\/dashboard\?spoke=retail&tab=suppressed-listings/);
  assert.match(text, /Note: Which ones first\?/);
});

test("user text cannot form Slack links or mentions, and an empty note says so", () => {
  const { text } = slackHelpPayload({ ...MESSAGE, note: "  ", actionTitle: "<!channel> & <https://x|y>" });
  assert.match(text, /Action: &lt;!channel&gt; &amp; &lt;https:\/\/x\|y&gt;/);
  assert.match(text, /Note: \(none\)/);
});

test("the email has a subject naming the client and action, and the same lines unescaped", () => {
  const email = emailHelpContent({ ...MESSAGE, actionTitle: "A & B" });
  assert.equal(email.subject, "Need help? Acme Audio: A & B");
  assert.match(email.text, /Action: A & B/);
  assert.match(email.text, /From: Pat Lee \(pat@acme\.example\)/);
});

test("the webhook posts to Slack and sends no email when Slack accepts", async () => {
  const fake = fakeFetch({ [FULL.webhookUrl!]: 200 });
  assert.deepEqual(await deliverHelpRequest(MESSAGE, FULL, fake.impl), { ok: true, via: "slack" });
  assert.equal(fake.calls.length, 1);
  assert.equal(fake.calls[0]!.url, FULL.webhookUrl);
});

test("webhook missing -> email to the account expert", async () => {
  const fake = fakeFetch({ [RESEND_EMAILS_URL]: 200 });
  const logs: string[] = [];
  const result = await deliverHelpRequest(MESSAGE, { ...FULL, webhookUrl: null }, fake.impl, (l) => logs.push(l));
  assert.deepEqual(result, { ok: true, via: "email" });
  assert.equal(fake.calls.length, 1);
  const call = fake.calls[0]!;
  assert.equal(call.url, RESEND_EMAILS_URL);
  assert.equal(call.headers.Authorization, "Bearer re_test");
  assert.deepEqual(call.body.to, ["expert@intofocus.example"]);
  assert.equal(call.body.reply_to, "pat@acme.example");
  assert.match(logs.join("\n"), /NEED_HELP_SLACK_WEBHOOK_URL is not set/);
});

test("webhook error -> email; a thrown fetch counts as an error too", async () => {
  for (const slack of [500, "throw"] as const) {
    const fake = fakeFetch({ [FULL.webhookUrl!]: slack, [RESEND_EMAILS_URL]: 200 });
    assert.deepEqual(await deliverHelpRequest(MESSAGE, FULL, fake.impl), { ok: true, via: "email" });
    assert.deepEqual(fake.calls.map((c) => c.url), [FULL.webhookUrl, RESEND_EMAILS_URL]);
  }
});

test("no webhook and no email settings -> not delivered, nothing posted; logs never hold secrets", async () => {
  const fake = fakeFetch({});
  const logs: string[] = [];
  const config = deliveryConfigFromEnv({ NEED_HELP_FALLBACK_EMAIL: " " });
  assert.deepEqual(await deliverHelpRequest(MESSAGE, config, fake.impl, (l) => logs.push(l)), { ok: false });
  assert.equal(fake.calls.length, 0);
  const failed = fakeFetch({ [FULL.webhookUrl!]: 500, [RESEND_EMAILS_URL]: 422 });
  assert.deepEqual(await deliverHelpRequest(MESSAGE, FULL, failed.impl, (l) => logs.push(l)), { ok: false });
  assert.ok(!logs.some((l) => l.includes("hooks.slack") || l.includes("re_test")));
});

test("deliveryConfigFromEnv reads the four server variables, blank as missing", () => {
  assert.deepEqual(
    deliveryConfigFromEnv({
      NEED_HELP_SLACK_WEBHOOK_URL: " https://hooks/x ",
      NEED_HELP_FALLBACK_EMAIL: "a@b.c",
      NEED_HELP_EMAIL_FROM: "",
      RESEND_API_KEY: "k",
    }),
    { webhookUrl: "https://hooks/x", fallbackEmail: "a@b.c", emailFrom: null, resendApiKey: "k" },
  );
});

const member = (keys: string[]): ClientAccess => ({
  kind: "member",
  clients: keys.map((clientKey) => ({ clientKey, organizationId: `org-${clientKey}`, organizationName: clientKey, role: "org_viewer" as const })),
});

test("isolation: a member sends only for their own clients; no access sends for none", () => {
  assert.equal(canRequestHelp(member(["acme"]), "acme"), true);
  assert.equal(canRequestHelp(member(["acme"]), "other"), false);
  assert.equal(canRequestHelp({ kind: "none" }, "acme"), false);
  const staff: ClientAccess = { kind: "staff", clients: [...member(["acme", "other"]).clients] };
  assert.equal(canRequestHelp(staff, "other"), true);
});

test("input cleaning: only dashboard paths, bounded text", () => {
  const base = { clientKey: "acme", actionId: "finding:x", actionTitle: " Fix it ", actionPath: "/dashboard?spoke=aeo", note: " hi " };
  assert.deepEqual(cleanHelpInput(base), { ...base, actionTitle: "Fix it", note: "hi" });
  for (const actionPath of ["https://evil.example/dashboard", "//evil.example", "/dashboardx", "/settings", "/dashboard?x=1 2"]) {
    assert.equal(safeActionPath(actionPath), null, actionPath);
    assert.equal(cleanHelpInput({ ...base, actionPath }), null);
  }
  assert.equal(safeActionPath("/dashboard"), "/dashboard");
  assert.equal(cleanHelpInput({ ...base, note: "x".repeat(1001) }), null);
  assert.equal(cleanHelpInput({ ...base, actionTitle: "" }), null);
  assert.equal(cleanHelpInput(null), null);
});

test("rate limit: one per user, client and action per window", () => {
  const store = new Map<string, number>();
  const key = rateKey("u1", "acme", "finding:x");
  assert.equal(tooSoon(store, key, 1000), false);
  recordSent(store, key, 1000);
  assert.equal(tooSoon(store, key, 1000 + RATE_WINDOW_MS - 1), true);
  assert.equal(tooSoon(store, rateKey("u1", "acme", "finding:y"), 1000), false);
  assert.equal(tooSoon(store, key, 1000 + RATE_WINDOW_MS), false);
  recordSent(store, rateKey("u2", "acme", "z"), 1000 + RATE_WINDOW_MS);
  assert.equal(store.has(key), false, "old keys are dropped");
});

test("plain-English results", () => {
  assert.equal(resultText({ ok: true, via: "slack" }), "Sent. Your IntoFocus expert will follow up.");
  assert.match(resultText({ ok: false, reason: "not_delivered" }), /^Not sent\./);
});

test("a Priorities card links to its spoke and tab, or to Priorities", () => {
  assert.equal(priorityActionPath({ spokeId: "aeo", subTab: "Citation Ecosystem" }, "acme", "acme"), "/dashboard?spoke=aeo&tab=citation-ecosystem");
  assert.equal(priorityActionPath({}, "other", "acme"), "/dashboard?client=other&priorities=1");
});
