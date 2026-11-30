import { expect, test, type Browser, type Page, type Response } from "@playwright/test";
import { signInWithCredentials } from "../scripts/review-login-core.mjs";
import { EXPORT_TABLE_IDS } from "../lib/export/tables";
import {
  ACCOUNT_ENV,
  CLIENTS,
  clientTokens,
  credentials,
  forbiddenFor,
  leaksIn,
  missingMessage,
  signedInApi,
  type ClientKey,
  type ClientTokens,
  type Credentials,
} from "./isolation-accounts";

/* X-16: each login sees only its own brand (Brian Magazu's condition before the first client link,
   30 Nov 2026). Run: npx playwright test --project=isolation (accounts: e2e/isolation-accounts.ts).

   1. A single-client Org User loads every main page and spoke, and every download. Nothing on
      screen, in any data response, or in any download names the other client's ASINs, prompts or
      domains. Asking for the other client (?client=) or its downloads is refused.
   2. IntoFocus Staff switch between clients; each view shows only that client.
   3. A Fender Org Lead cannot list Ledlenser's users or invite into Ledlenser, on the page or
      straight against the database (row-level security). */

// Each test stands alone, so one failure does not hide the others.
test.describe.configure({ mode: "default" });
test.setTimeout(600_000);

const BASE = process.env.E2E_BASE_URL ?? `http://localhost:${process.env.E2E_PORT ?? 3111}`;
const PAGES = ["/dashboard", "/dashboard/actuation-records", "/dashboard/battery-builder", "/dashboard/security", "/dashboard/estimate-trail-check"];
const OTHER: Record<ClientKey, ClientKey> = { fender: "ledlenser", ledlenser: "fender" };

const tokens: Partial<Record<ClientKey, ClientTokens>> = {};

function account(client: ClientKey): Credentials | null {
  return credentials(ACCOUNT_ENV[client]);
}

test.beforeAll(async () => {
  for (const client of CLIENTS) {
    const creds = account(client);
    if (creds) tokens[client] = await clientTokens(client, creds);
  }
});

function forbidden(viewer: ClientKey): ClientTokens {
  const own = tokens[viewer];
  const other = tokens[OTHER[viewer]];
  if (!own || !other) throw new Error("both client tokens are needed");
  expect(other.asins.size, `${OTHER[viewer]} has ASINs to look for`).toBeGreaterThan(0);
  return forbiddenFor(own, other);
}

/**
 * Checks the body of every data response the page receives (Supabase and the site's own routes)
 * as it arrives, keeping only the leaks, not the bodies (four staff sweeps ran out of memory).
 * Returns a function that stops listening and waits for checks still running.
 */
function watchData(page: Page, bad: ClientTokens, leaks: string[]): () => Promise<void> {
  const pending = new Set<Promise<void>>();
  const onResponse = (response: Response) => {
    const url = response.url();
    if (/\/_next\/static\/|\.(js|css|png|svg|woff2?|ico|jpg|webp)(\?|$)/i.test(url)) return;
    const check = response
      .text()
      .then((body) => {
        for (const hit of leaksIn(body, bad)) leaks.push(`${url.slice(0, 120)} (data): ${hit}`);
      })
      .catch(() => {
        /* redirects and aborted requests have no body */
      })
      .finally(() => pending.delete(check));
    pending.add(check);
  };
  page.on("response", onResponse);
  return async () => {
    page.off("response", onResponse);
    await Promise.all([...pending]);
  };
}

/** One download request. A dropped connection is retried; a real answer (any status) is not. */
async function postExport(page: Page, table: string, client: ClientKey) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await page.request.post(`/dashboard/export/${table}?client=${client}`, { data: { keys: null }, timeout: 90_000 });
    } catch (error) {
      if (attempt >= 3) throw new Error(`${table} for ${client}: no answer after 3 tries (${(error as Error).message.split("\n")[0]})`);
    }
  }
}

async function settle(page: Page) {
  await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => {});
}

async function spokeIds(page: Page): Promise<string[]> {
  const ids = await page.locator('[data-graph-node-id^="spoke-"]').evaluateAll((nodes) =>
    nodes.map((n) => (n.getAttribute("data-graph-node-id") ?? "").replace(/^spoke-/, "")),
  );
  return [...new Set(ids.filter(Boolean))];
}

/** Visits every main page and dashboard spoke for `client`; fails on any leak of `bad`. */
async function sweepPages(page: Page, client: ClientKey, bad: ClientTokens, clientParam: boolean) {
  const q = (extra: string) => {
    const params = new URLSearchParams(extra);
    if (clientParam) params.set("client", client);
    const text = params.toString();
    return text ? `?${text}` : "";
  };
  const leaks: string[] = [];
  const stopWatching = watchData(page, bad, leaks);
  const check = async (where: string) => {
    const shown = await page.locator("body").innerText().catch(() => "");
    for (const hit of leaksIn(shown, bad)) leaks.push(`${where} (screen): ${hit}`);
  };

  await page.goto(`/dashboard${q("")}`);
  await settle(page);
  const spokes = await spokeIds(page);
  expect(spokes.length, "the dashboard lists its spokes").toBeGreaterThan(0);
  for (const path of PAGES) {
    await page.goto(`${path}${q("")}`);
    await settle(page);
    await check(path);
  }
  for (const spoke of spokes) {
    await page.goto(`/dashboard${q(`spoke=${spoke}`)}`);
    await settle(page);
    await check(`spoke ${spoke}`);
  }
  await stopWatching();
  expect(leaks.slice(0, 20), `${client} view shows nothing of ${OTHER[client]}`).toEqual([]);
}

/** Every download for `client` is checked for `bad`; returns the status per table. */
async function sweepExports(page: Page, client: ClientKey, bad: ClientTokens) {
  const leaks: string[] = [];
  let read = 0;
  for (const table of EXPORT_TABLE_IDS) {
    const res = await postExport(page, table, client);
    if (!res.ok()) continue;
    read += 1;
    for (const hit of leaksIn(await res.text(), bad)) leaks.push(`${table}: ${hit}`);
  }
  expect(read, `some ${client} downloads were readable`).toBeGreaterThan(0);
  expect(leaks.slice(0, 20), `${client} downloads hold nothing of ${OTHER[client]}`).toEqual([]);
}

async function signedInPage(browser: Browser, creds: Credentials): Promise<Page> {
  // A fresh context: never the review-bot session, which can see every client.
  const context = await browser.newContext({ baseURL: BASE, storageState: undefined });
  const page = await context.newPage();
  await signInWithCredentials(page, BASE, creds);
  return page;
}

for (const client of CLIENTS) {
  test(`@isolation ${client} Org User sees only ${client}`, async ({ browser }) => {
    const creds = account(client);
    test.skip(!creds || !account(OTHER[client]), missingMessage(ACCOUNT_ENV.fender, ACCOUNT_ENV.ledlenser));
    const bad = forbidden(client);
    const page = await signedInPage(browser, creds!);
    try {
      await sweepPages(page, client, bad, false);
      await sweepExports(page, client, bad);

      // Asking for the other client: the page stays on (or returns to) this client, and every
      // download for the other client is refused.
      await page.goto(`/dashboard?client=${OTHER[client]}`);
      await settle(page);
      expect(page.url()).not.toContain(`client=${OTHER[client]}`);
      expect(leaksIn(await page.locator("body").innerText(), bad)).toEqual([]);
      for (const table of EXPORT_TABLE_IDS) {
        const res = await postExport(page, table, OTHER[client]);
        expect(res.status(), `${table} for ${OTHER[client]}`).toBe(403);
      }
    } finally {
      await page.context().close();
    }
  });
}

test("@isolation IntoFocus Staff switching clients sees only the chosen client", async ({ browser }) => {
  test.setTimeout(30 * 60_000); // two full sweeps (pages, spokes, downloads) and two switch-backs
  const creds = credentials(ACCOUNT_ENV.staff);
  test.skip(!creds || !account("fender") || !account("ledlenser"), missingMessage(ACCOUNT_ENV.staff, ACCOUNT_ENV.fender, ACCOUNT_ENV.ledlenser));
  const page = await signedInPage(browser, creds!);
  try {
    // Full sweep of each client, then switch back to each one and check the main page and its
    // data again, so a stale read after a switch shows up.
    for (const client of CLIENTS) {
      const bad = forbidden(client);
      await sweepPages(page, client, bad, true);
      await sweepExports(page, client, bad);
    }
    for (const client of CLIENTS) {
      const bad = forbidden(client);
      const leaks: string[] = [];
      const stopWatching = watchData(page, bad, leaks);
      await page.goto(`/dashboard?client=${client}`);
      await settle(page);
      for (const hit of leaksIn(await page.locator("body").innerText(), bad)) leaks.push(`switch back (screen): ${hit}`);
      await stopWatching();
      expect(leaks.slice(0, 20), `switching back to ${client} shows nothing of ${OTHER[client]}`).toEqual([]);
    }
  } finally {
    await page.context().close();
  }
});

test("@isolation a Fender Org Lead cannot list or invite Ledlenser's users", async ({ browser }) => {
  const lead = credentials(ACCOUNT_ENV.fenderLead);
  const ledlenserUser = account("ledlenser");
  test.skip(!lead || !ledlenserUser, missingMessage(ACCOUNT_ENV.fenderLead, ACCOUNT_ENV.ledlenser));

  // Ledlenser's organization id, read with Ledlenser's own login.
  const ledlenser = await signedInApi(ledlenserUser!);
  const { data: clients } = await ledlenser.api.schema("command").rpc("my_clients");
  await ledlenser.api.auth.signOut();
  const ledlenserOrgId = (clients as { client_key: string; organization_id: string }[] | null)?.find(
    (c) => c.client_key === "ledlenser",
  )?.organization_id;
  expect(ledlenserOrgId, "Ledlenser's organization id").toBeTruthy();

  // Database, as the lead: no Ledlenser membership rows are visible, and adding one is refused.
  const asLead = await signedInApi(lead!);
  try {
    const seen = await asLead.api
      .schema("command")
      .from("organization_memberships")
      .select("id")
      .eq("organization_id", ledlenserOrgId!);
    expect(seen.data ?? [], "Ledlenser memberships visible to a Fender Org Lead").toEqual([]);
    const added = await asLead.api
      .schema("command")
      .from("organization_memberships")
      .insert({ organization_id: ledlenserOrgId, user_id: asLead.userId, role: "org_viewer", status: "active" })
      .select("id");
    if (!added.error && added.data?.length) {
      // Should never happen; undo it before failing.
      await asLead.api.schema("command").from("organization_memberships").delete().eq("id", added.data[0].id);
    }
    expect(added.error, "row-level security refuses the insert").not.toBeNull();
  } finally {
    await asLead.api.auth.signOut();
  }

  // Page, as the lead: Manage users never offers or shows Ledlenser, even when asked by URL.
  const page = await signedInPage(browser, lead!);
  try {
    await page.goto("/settings/users?org=ledlenser");
    await expect(page.locator("[data-manage-users]")).toBeVisible();
    await expect(page.locator(".manage-users-org-title")).not.toContainText(/ledlenser/i);
    await expect(page.locator(".manage-users-orgs")).toHaveCount(0);
    await expect(page.locator("[data-manage-users]")).not.toContainText(ledlenserUser!.email);

    // A forged invite into Ledlenser (the hidden organization field changed) is refused.
    const form = page.locator("form").filter({ has: page.locator('input[name="email"]') });
    await form.locator('input[name="organizationId"]').evaluate((el, id) => ((el as HTMLInputElement).value = id), ledlenserOrgId!);
    await form.locator('input[name="email"]').fill("x16-forged-invite@intofocus.ai");
    await form.locator('button[type="submit"]').click();
    await expect(form.locator('[role="alert"]')).toHaveText("Your login cannot make this change.");
  } finally {
    await page.context().close();
  }
});
