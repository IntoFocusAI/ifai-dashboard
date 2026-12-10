import { createServerClient } from "@supabase/ssr";
import { credentials, ACCOUNT_ENV, type Credentials } from "./isolation-accounts";

/* Since the X-16 lockdown (23 Nov 2026) a browser that is not signed in reads none of the client
   views, so the parity run's real clients drew "permission denied" and no screen. The run keeps the
   E2E_AUTH_BYPASS server (it lets the made-up client open, which has no org in the database) and
   adds a real Supabase session to the browser for the clients with data, so their reads pass the
   database's row-level security.

   Account: IFAI_REVIEW_EMAIL / _PASSWORD (Org User on every client), else IFAI_STAFF_EMAIL /
   _PASSWORD, else TEST_LOGIN_EMAIL / _PASSWORD. Never print or log them. */

function parityCredentials(env: NodeJS.ProcessEnv = process.env): Credentials | null {
  if (env.IFAI_REVIEW_EMAIL?.trim() && env.IFAI_REVIEW_PASSWORD) {
    return { email: env.IFAI_REVIEW_EMAIL.trim(), password: env.IFAI_REVIEW_PASSWORD };
  }
  return credentials(ACCOUNT_ENV.staff, env);
}

export type AuthCookie = { name: string; value: string; domain: string; path: string };

/** The Supabase auth cookies for a signed-in session, as @supabase/ssr writes them, or null with no account. */
export async function parityAuthCookies(domain: string): Promise<AuthCookie[] | null> {
  const creds = parityCredentials();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!creds || !url || !key) return null;
  const jar = new Map<string, string>();
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (cookies) => cookies.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
    },
  });
  const { error } = await supabase.auth.signInWithPassword(creds);
  if (error) throw new Error(`Parity sign-in failed: ${error.message}`);
  return [...jar].map(([name, value]) => ({ name, value, domain, path: "/" }));
}
