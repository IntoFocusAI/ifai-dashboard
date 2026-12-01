import { expect, test } from "./fixtures";

/* The zoom in, zoom out and recenter buttons belong to the main map. They leave while a panel
   (Priorities, a spoke tab, the Roadmap) covers the map, so they never sit over panel content
   such as the Reopen button in the set-aside history, and they return when the panel closes. */

const CLIENTS = [
  { name: "Fender", query: "" },
  { name: "Ledlenser", query: "client=ledlenser" },
];
const VIEWPORTS = [
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
];

for (const client of CLIENTS) {
  for (const viewport of VIEWPORTS) {
    test(`${client.name} ${viewport.width}x${viewport.height}: map zoom controls and Guided tour button only on the main map`, async ({ page }) => {
      await page.setViewportSize(viewport);
      const url = (extra: string) => `/dashboard?${[client.query, extra].filter(Boolean).join("&")}`;
      const controls = page.locator(".canvas-hud-controls");
      const tour = page.locator(".tour-launcher");
      const zoomIn = page.getByRole("button", { name: "Zoom in" });
      const close = page.locator(".drilldown-hide-btn");

      await page.goto(url(""));
      await expect(page.locator(".ifai-canvas.panel-hidden")).toHaveCount(1);
      await expect(zoomIn).toBeVisible();
      await expect(tour).toBeVisible();
      await expect(page.getByRole("button", { name: "Zoom out" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Center and overview" })).toBeVisible();

      // Priorities open: the controls are gone from the page, so nothing focusable is left behind.
      await page.locator(".hdr-btn", { hasText: "Priorities" }).click();
      await expect(page.locator(".command-center")).toBeVisible();
      await expect(controls).toHaveCount(0);
      await expect(tour).toHaveCount(0);
      await close.click();
      await expect(page.locator(".ifai-canvas.panel-hidden")).toHaveCount(1);
      await expect(zoomIn).toBeVisible();
      await expect(tour).toBeVisible();

      // A spoke tab open.
      await page.goto(url("spoke=specs"));
      await expect(page.locator(".drilldown-panel")).toBeVisible();
      await expect(controls).toHaveCount(0);
      await expect(tour).toHaveCount(0);
      await close.click();
      await expect(zoomIn).toBeVisible();
      await expect(tour).toBeVisible();

      // The Roadmap.
      await page.goto(url("spoke=roadmap&tab=30-60-90-days"));
      await expect(page.locator(".drilldown-panel")).toBeVisible();
      await expect(controls).toHaveCount(0);
      await expect(tour).toHaveCount(0);
      await close.click();
      await expect(zoomIn).toBeVisible();
      await expect(tour).toBeVisible();
    });
  }
}
