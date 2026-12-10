import { assert, assertEquals } from "@std/assert";
import { dmText, listFields, slackSignature, stripMention, verifySlack } from "./lenny.ts";

// Example from Slack's "Verifying requests from Slack" docs.
const SECRET = "8f742231b10e8888abcd99yyyzzz85a5";
const TS = "1531420618";
const BODY =
  "token=xyzz0WbapA4vBCDEFasx0q6G&team_id=T1DC2JH3J&team_domain=testteamnow&channel_id=G8PSS9T3V&channel_name=foobar&user_id=U2CERLKJA&user_name=roadrunner&command=%2Fwebhook-collect&text=&response_url=https%3A%2F%2Fhooks.slack.com%2Fcommands%2FT1DC2JH3J%2F397700885554%2F96rGlfmibIGlgcZRskXaIFfN&trigger_id=398738663015.47445629121.803a0bc887a14d10d2c447fce8b6703c";
const SIG = "v0=a2114d57b48eac39b9ad189dd8316235a7b4a8d21a10bd27519666489c69b503";

Deno.test("signature matches Slack's documented example", async () => {
  assertEquals(await slackSignature(SECRET, TS, BODY), SIG);
  assert(await verifySlack(SECRET, TS, SIG, BODY, Number(TS) + 10));
});

Deno.test("rejects old timestamps, wrong signatures and missing headers", async () => {
  assert(!(await verifySlack(SECRET, TS, SIG, BODY, Number(TS) + 301)));
  assert(!(await verifySlack(SECRET, TS, SIG.replace("a", "b"), BODY, Number(TS))));
  assert(!(await verifySlack(SECRET, null, SIG, BODY, Number(TS))));
  assert(!(await verifySlack(SECRET, TS, SIG, BODY + "x", Number(TS))));
});

Deno.test("strips Lenny's mention only", () => {
  assertEquals(stripMention("<@ULENNY>  can you check <@UOTHER>'s PR?", "ULENNY"), "can you check <@UOTHER>'s PR?");
});

Deno.test("DM quotes every line and links the message", () => {
  const t = dmText({ user: "U1", channel: "C1", request: "a\nb", permalink: "https://x/p1", listNote: "✅" });
  assertEquals(t, "📥 <@U1> tagged Lenny in <#C1>:\n> a\n> b\n<https://x/p1|Open the message>\n✅");
});

Deno.test("list fields: assignee and link only when present", () => {
  const cols = { request: "Cr", from: "Cf", channel: "Cc", link: "Cl" };
  const f = listFields(cols, { request: "hi", user: "U1", channel: "C1", owner: "UW" });
  assertEquals(f.length, 3);
  const g = listFields({ ...cols, assignee: "Ca" }, { request: "hi", user: "U1", channel: "C1", permalink: "p", owner: "UW" });
  assertEquals(g.length, 5);
});
