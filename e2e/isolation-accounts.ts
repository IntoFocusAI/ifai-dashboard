import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { loadEnvConfig } from "@next/env";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/* X-16 isolation tests (Brian Magazu's condition, 30 Nov 2026): the accounts they sign in as and
   the data each client must never show to another.

   Accounts come only from environment variables; never print or log them. Each test skips when
   its account is not set, so the rest of the suite is unaffected.
     IFAI_ISO_FENDER_EMAIL                      Org User on Fender only
     IFAI_ISO_LEDLENSER_EMAIL                   Org User on Ledlenser only
     IFAI_ISO_FENDER_LEAD_EMAIL                 Org Lead on Fender only
     IFAI_ISO_PASSWORD                          shared by the three above (an IFAI_ISO_*_PASSWORD wins)
     IFAI_STAFF_EMAIL / _PASSWORD               IntoFocus Staff (run locally; not stored in the cloud);
                                                falls back to TEST_LOGIN_EMAIL / _PASSWORD
   Memberships: supabase/migrations/20261130150000_isolation_test_logins.sql. */

loadEnvConfig(process.cwd(), false, { info: () => {}, error: console.error });

export type Credentials = { email: string; password: string };
export type ClientKey = "fender" | "ledlenser";
export const CLIENTS: readonly ClientKey[] = ["fender", "ledlenser"];

export const ACCOUNT_ENV = {
  fender: "IFAI_ISO_FENDER",
  ledlenser: "IFAI_ISO_LEDLENSER",
  fenderLead: "IFAI_ISO_FENDER_LEAD",
  staff: "IFAI_STAFF",
} as const;

export function credentials(prefix: string, env: NodeJS.ProcessEnv = process.env): Credentials | null {
  const email = env[`${prefix}_EMAIL`]?.trim();
  if (prefix === "IFAI_STAFF" && !env.IFAI_STAFF_EMAIL?.trim()) {
    // A developer's own staff login, already kept in .env.local for local checks.
    return credentials("TEST_LOGIN", env);
  }
  const shared = prefix.startsWith("IFAI_ISO_") ? env.IFAI_ISO_PASSWORD : undefined;
  const password = env[`${prefix}_PASSWORD`] || shared;
  return email && password ? { email, password } : null;
}

export function missingMessage(...prefixes: string[]): string {
  return `${prefixes.map((p) => `${p}_EMAIL`).join(", ")} or their password not set (X-16 isolation accounts)`;
}

type ClientSettings = { data_schema: string; owned_domains: string[] };

export function clientSettings(client: ClientKey): ClientSettings {
  return JSON.parse(readFileSync(resolve(process.cwd(), `data/clients/${client}.json`), "utf8")) as ClientSettings;
}

/** The database the site under test reads: a copy when E2E_SUPABASE_URL is set, else production. */
function apiTarget(): { url: string; key: string } {
  const url = process.env.E2E_SUPABASE_URL?.trim() || process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key =
    process.env.E2E_SUPABASE_ANON_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL / publishable key not set");
  return { url, key };
}

/** A data-API client signed in as `creds`. Sign it out when done. */
export async function signedInApi(creds: Credentials): Promise<{ api: SupabaseClient; userId: string }> {
  const { url, key } = apiTarget();
  const api = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await api.auth.signInWithPassword(creds);
  if (error || !data.user) throw new Error(`Isolation account sign-in refused: ${error?.message ?? "no user"}`);
  return { api, userId: data.user.id };
}

/** What identifies one client's data on screen: its listings' ASINs, its prompts and its domains. */
export type ClientTokens = { asins: Set<string>; prompts: Set<string>; domains: Set<string> };

const norm = (text: string) => text.replace(/\s+/g, " ").trim().toLowerCase();

async function promptTexts(api: SupabaseClient, schema: string): Promise<string[]> {
  const db = api.schema(schema);
  const view = await db.from("canvas_ai_prompts").select("prompt_text").limit(5000);
  if (!view.error && view.data?.length) return view.data.map((r) => String(r.prompt_text ?? ""));
  const rpc = await db.rpc("ai_prompts_list");
  if (!rpc.error && Array.isArray(rpc.data)) return (rpc.data as { prompt_text?: string }[]).map((r) => String(r.prompt_text ?? ""));
  return [];
}

/** Read with the client's own Org User login, so the lists are exactly what that client may see. */
export async function clientTokens(client: ClientKey, creds: Credentials): Promise<ClientTokens> {
  const settings = clientSettings(client);
  const { api } = await signedInApi(creds);
  try {
    const listings = await api.schema(settings.data_schema).from("canvas_retail_listings").select("asin").limit(10000);
    if (listings.error) throw new Error(`${client} listings unreadable: ${listings.error.message}`);
    const asins = new Set((listings.data ?? []).map((r) => String(r.asin ?? "").trim().toLowerCase()).filter((a) => a.length === 10));
    const prompts = new Set((await promptTexts(api, settings.data_schema)).map(norm).filter((p) => p.length >= 20));
    const domains = new Set(settings.owned_domains.map((d) => d.toLowerCase()));
    return { asins, prompts, domains };
  } finally {
    await api.auth.signOut();
  }
}

/** The other client's identifiers, minus anything both clients share (a shared item is not a leak). */
export function forbiddenFor(own: ClientTokens, other: ClientTokens): ClientTokens {
  const minus = (a: Set<string>, b: Set<string>) => new Set([...a].filter((x) => !b.has(x)));
  return { asins: minus(other.asins, own.asins), prompts: minus(other.prompts, own.prompts), domains: minus(other.domains, own.domains) };
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** `token` with no letter, digit or hyphen touching it on either side. */
export function hasWord(hay: string, token: string): boolean {
  return new RegExp(`(?<![a-z0-9-])${escape(token)}(?![a-z0-9-])`).test(hay);
}

/** Every forbidden identifier found in `text`, labeled by kind. Empty means clean. */
export function leaksIn(text: string, forbidden: ClientTokens): string[] {
  const hay = norm(text);
  const hits: string[] = [];
  for (const asin of forbidden.asins) if (hasWord(hay, asin)) hits.push(`ASIN ${asin.toUpperCase()}`);
  // A domain counts on its own or as a subdomain (shop.fender.com), not inside another name
  // (combatdefender.com is not fender.com).
  for (const domain of forbidden.domains) if (hasWord(hay, domain)) hits.push(`domain ${domain}`);
  for (const prompt of forbidden.prompts) if (hay.includes(prompt)) hits.push(`prompt "${prompt.slice(0, 60)}"`);
  return hits;
}
