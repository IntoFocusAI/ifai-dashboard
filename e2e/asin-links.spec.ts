import { expect, test, type Page } from "@playwright/test";

/* Worker 33.16: every ASIN on screen is a link to its Amazon page. Both clients, on the live
   read. Each screen must show at least one ASIN link with the right URL, opening in a new tab,
   and must not scroll sideways at 1280x720 or 1920x1080. */

type Screen = { name: string; path: string; open?: (page: Page) => Promise<void>; clients?: string[] };

const SCREENS: Screen[] = [
  {
    name: "Retail Overview, Explore all listings",
    path: "spoke=ecommerce&tab=retail-overview",
    open: async (page) => {
      await page.getByRole("button", { name: "Explore all listings" }).click();
    },
  },
  { name: "Suppressed Listings", path: "spoke=ecommerce&tab=suppressed-listings" },
  { name: "MAP listings", path: "spoke=ecommerce&tab=map-leakage" },
  { name: "Catalog Governance, splintered bundles", path: "spoke=ecommerce&tab=catalog-governance" },
  {
    name: "Catalog Governance, spec gaps",
    // Ledlenser has no spec-gap listings stored, so that table does not open for it.
    clients: ["fender"],
    path: "spoke=ecommerce&tab=catalog-governance",
    open: async (page) => {
      await page.locator("[data-catalog-spec-hero] .retail-explore").click();
    },
  },
  { name: "Out of Stock", path: "spoke=ecommerce&tab=out-of-stock" },
  { name: "Findability", path: "spoke=specs&tab=findability" },
];

const AMAZON_DP = /^https:\/\/www\.amazon\.com\/dp\/[A-Z0-9]{10}$/;

async function sidewaysScroll(page: Page): Promise<number> {
  return page.evaluate(() => {
    const worst = Array.from(document.querySelectorAll<HTMLElement>(".drilldown-panel, [data-table-id]")).map(
      (el) => el.scrollWidth - el.clientWidth,
    );
    return Math.max(document.documentElement.scrollWidth - document.documentElement.clientWidth, ...worst, 0);
  });
}

for (const client of ["fender", "ledlenser"]) {
  test.describe(`ASIN links (${client})`, () => {
    test.beforeEach(async ({ page }) => {
      await page.context().addCookies([
        { name: `ifai_guest_${client}`, value: "1", domain: "localhost", path: "/" },
        { name: "ifai_guest_fender", value: "1", domain: "localhost", path: "/" },
      ]);
    });

    for (const screen of SCREENS.filter((entry) => !entry.clients || entry.clients.includes(client))) {
      test(`${screen.name} links every ASIN to Amazon`, async ({ page }) => {
        test.setTimeout(120_000);
        const query = client === "fender" ? "" : `client=${client}&`;
        await page.goto(`/dashboard?${query}${screen.path}`);
        await expect(page.locator(".drilldown-panel")).toBeVisible({ timeout: 60_000 });
        if (screen.open) await screen.open(page);

        const links = page.locator(".drilldown-panel a[data-asin-link]");
        await expect(links.first()).toBeVisible({ timeout: 60_000 });
        const found = await links.evaluateAll((nodes) =>
          nodes.map((node) => ({
            asin: node.getAttribute("data-asin-link"),
            href: node.getAttribute("href"),
            target: node.getAttribute("target"),
            rel: node.getAttribute("rel"),
            text: node.textContent?.trim(),
          })),
        );
        for (const link of found) {
          expect(link.href).toMatch(AMAZON_DP);
          expect(link.href).toBe(`https://www.amazon.com/dp/${link.asin}`);
          expect(link.target).toBe("_blank");
          expect(link.rel).toContain("noopener");
          expect(link.text).toBe(link.asin);
        }

        // A bare 10-character ASIN shown as text with no link would be a miss.
        const plain = await page
          .locator(".drilldown-panel .asin-chip")
          .evaluateAll((chips) =>
            chips
              .filter((chip) => !chip.closest("a") && /^[A-Z0-9]{10}$/.test(chip.textContent?.trim() ?? ""))
              .map((chip) => chip.textContent?.trim()),
          );
        expect(plain).toEqual([]);

        for (const size of [
          { width: 1280, height: 720 },
          { width: 1920, height: 1080 },
        ]) {
          await page.setViewportSize(size);
          await expect.poll(() => sidewaysScroll(page), { timeout: 10_000 }).toBeLessThanOrEqual(1);
        }
      });
    }
  });
}
