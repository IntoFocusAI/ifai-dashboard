import { expect, test } from "@playwright/test";
import { signInWithCredentials } from "../scripts/review-login-core.mjs";
import { ACCOUNT_ENV, credentials, missingMessage } from "./isolation-accounts";

/* Staff-only display follows the signed-in session (Worker 34.7). A client Org User, signed in on
   a fresh context, sees no version badge and no Build prompts, and the staff check answers
   {"staff":false}. Signed-in checks need the bypass off: env -u E2E_AUTH_BYPASS. Skips without the
   isolation account. */

const BASE = process.env.E2E_BASE_URL ?? `http://localhost:${process.env.E2E_PORT ?? 3111}`;

test("@isolation a client Org User sees neither the version badge nor Build prompts", async ({ browser }) => {
  const creds = credentials(ACCOUNT_ENV.fender);
  test.skip(!creds, missingMessage(ACCOUNT_ENV.fender));
  const context = await browser.newContext({ baseURL: BASE, storageState: undefined });
  try {
    const page = await context.newPage();
    await signInWithCredentials(page, BASE, creds!);
    await page.goto("/dashboard");
    await expect(page.locator(".hdr-btn", { hasText: "Prompts" }).first()).toBeVisible({ timeout: 60_000 });
    const answer = await page.evaluate(async () => {
      const response = await fetch("/dashboard/sites-to-review/staff", { cache: "no-store" });
      return response.json();
    });
    expect(answer).toEqual({ staff: false });
    await expect(page.locator(".tag-version")).toHaveCount(0);
    await expect(page.locator(".hdr-btn", { hasText: "Build prompts" })).toHaveCount(0);
  } finally {
    await context.close();
  }
});
