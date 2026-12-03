"use server";

import { headers } from "next/headers";
import { getClientSettings, isClientKey } from "@/lib/client/active-client";
import { loadClientAccess } from "@/lib/command/my-clients";
import { getCommandSession } from "@/lib/command/session";
import {
  canRequestHelp,
  cleanHelpInput,
  deliverHelpRequest,
  deliveryConfigFromEnv,
  rateKey,
  recordSent,
  tooSoon,
  type HelpResult,
  type RateStore,
} from "@/lib/need-help/need-help";

/** Last sent time per user, client and action. Per server instance: light, no table (N-07). */
const sentAt: RateStore = new Map();

async function siteOrigin(): Promise<string> {
  const h = await headers();
  const origin = h.get("origin");
  if (origin) return origin;
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/**
 * N-07: send one "Need help?" request to #operations (email to the account expert as fallback).
 * Only a signed-in viewer, only for a client their login may open. The webhook URL and email key
 * are read here and never reach the browser.
 */
export async function requestHelp(raw: unknown): Promise<HelpResult> {
  const input = cleanHelpInput(raw);
  if (!input || !isClientKey(input.clientKey)) return { ok: false, reason: "invalid" };

  const session = await getCommandSession().catch(() => null);
  if (!session) return { ok: false, reason: "signed_out" };
  const access = await loadClientAccess(session).catch(() => ({ kind: "none" as const }));
  if (!canRequestHelp(access, input.clientKey)) return { ok: false, reason: "not_allowed" };

  const key = rateKey(session.userId, input.clientKey, input.actionId);
  const now = Date.now();
  if (tooSoon(sentAt, key, now)) return { ok: false, reason: "too_soon" };

  const delivered = await deliverHelpRequest(
    {
      clientName: getClientSettings(input.clientKey).display_name,
      userName: session.profile?.displayName || session.email || "A dashboard user",
      userEmail: session.email ?? "",
      actionTitle: input.actionTitle,
      link: `${await siteOrigin()}${input.actionPath}`,
      note: input.note ?? "",
    },
    deliveryConfigFromEnv(process.env),
    fetch,
    (line) => console.warn(line),
  );
  if (!delivered.ok) return { ok: false, reason: "not_delivered" };
  recordSent(sentAt, key, now);
  return { ok: true, via: delivered.via };
}
