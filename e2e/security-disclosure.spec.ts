import type { BrowserContext } from "@playwright/test";
import { expect, test } from "./fixtures";

test.use({ viewport: { width: 1280, height: 720 } });

const E2E_EMAIL = "security-e2e@intofocus.ai";

function base64url(value: string) {
  return Buffer.from(value).toString("base64url");
}

/**
 * The user menu renders only for a signed-in browser session. This writes the
 * cookie the Supabase browser client reads, so no real login or network call is
 * needed. The canvas reads its data with the public key either way.
 */
async function addBrowserSession(context: BrowserContext, baseURL: string) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) throw new Error("NEXT_PUBLIC_SUPABASE_URL must be set for the dashboard e2e suite");
  const projectRef = new URL(supabaseUrl).hostname.split(".")[0];
  const expiresAt = Math.floor(Date.now() / 1000) + 60 * 60 * 24;
  const user = {
    id: "00000000-0000-4000-8000-000000000e2e",
    aud: "authenticated",
    role: "authenticated",
    email: E2E_EMAIL,
    app_metadata: { provider: "email" },
    user_metadata: {},
    created_at: new Date().toISOString(),
  };
  const accessToken = [
    base64url(JSON.stringify({ alg: "HS256", typ: "JWT" })),
    base64url(JSON.stringify({ sub: user.id, email: E2E_EMAIL, role: "authenticated", exp: expiresAt })),
    "e2e",
  ].join(".");
  const session = {
    access_token: accessToken,
    token_type: "bearer",
    expires_in: 60 * 60 * 24,
    expires_at: expiresAt,
    refresh_token: "e2e-refresh",
    user,
  };
  await context.addCookies([
    {
      name: `sb-${projectRef}-auth-token`,
      value: `base64-${base64url(JSON.stringify(session))}`,
      url: baseURL,
    },
  ]);
}

test.describe("Security disclosure", () => {
  test("the user menu opens the Security page", async ({ page, baseURL }) => {
    await addBrowserSession(page.context(), baseURL!);
    await page.reload();
    await expect(page.locator(".ifai-canvas")).toBeVisible();

    const trigger = page.locator(".user-menu-trigger");
    await expect(trigger).toContainText("security-e2e");
    await trigger.click();

    const menu = page.getByRole("menu");
    await expect(menu.getByRole("menuitem")).toContainText(["Profile settings", "Security"]);
    await menu.getByRole("menuitem", { name: "Security" }).click();

    await expect(page).toHaveURL(/\/dashboard\/security\/?$/);
    await expect(page.getByRole("heading", { level: 1, name: "Security" })).toBeVisible();

    const section = (name: string) => page.getByRole("region", { name });
    await expect(section("Who can see your data").locator("li")).toHaveText([
      /You must log in to see the dashboard\.\s*Signed out, the dashboard shows only the login screen/,
      /Each login sees only its own brand's data\.\s*IntoFocus staff can see every brand\./,
      /There are three kinds of login: Org User, Org Lead and IntoFocus staff\.\s*Org Users use/,
      /Org Leads can add people only to their own organization, and only as Org Users\.\s*A Lead cannot/,
      /A removed login sees no brand data\.\s*The database checks a login's membership on every request/,
    ]);
    await expect(section("How your data is protected").locator("li")).toHaveText([
      /The database itself keeps brands apart, on every client table and view\.\s*Each row is checked/,
      /Without a login, the database gives out no brand data\.\s*The public key a browser uses cannot read or change/,
      /No secret keys ship in the browser bundle\.\s*The browser holds only the public key\./,
      /Your browser receives only your own brand's settings\.\s*Signed out, it receives none\./,
      /No brand's data is built into the shared browser code\.\s*Brand data reaches your browser only from the server/,
      /Your password is not stored by IntoFocus\.\s*Passwords are kept and checked by our sign-in service\./,
      "IntoFocus's internal notes never appear in your evidence views.",
    ]);
    await expect(section("How we check it").locator("li")).toHaveText([
      /Automated database tests run on every proposed database change\.\s*They build a private copy/,
      /Every proposed change to the dashboard runs the automated test suite\.\s*It includes a check/,
      /Browser tests sign in with test logins for two brands\.\s*They open every page, panel and download/,
    ]);
    await expect(section("In place now")).toHaveCount(0);
    await expect(section("Planned")).toHaveCount(0);
    await expect(section("Not decided yet")).toHaveCount(0);

    // Nothing on the page talks about fees or commercial terms.
    await expect(page.locator("main")).not.toContainText(/fee|pric|retainer|monthly|commercial|\$/i);

    // The page fits the laptop width without sideways scrolling.
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);

    await page.getByRole("link", { name: "Back to dashboard" }).click();
    await expect(page).toHaveURL(/\/dashboard\/?$/);
    await expect(page.locator(".ifai-canvas")).toBeVisible();
  });
});
