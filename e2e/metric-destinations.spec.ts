import { expect, test } from "@playwright/test";
import { Canvas } from "./fixtures";
import { mockCanvasRead } from "./spec-read-mock";

const BUBBLES = [
  "spoke-retail",
  "spoke-aeo",
  "spoke-specs",
  "spoke-competitors",
];

// ST-01: every story's rows, action and Why link open their evidence tab.
test("every story link opens its evidence tab", async ({ page }) => {
  test.setTimeout(120_000);
  await mockCanvasRead(page);
  const canvas = new Canvas(page);
  await canvas.open();

  for (const id of BUBBLES) {
    await page.locator(`[data-graph-node-id='${id}']`).focus();
    // A line dropped so the column fits the window is not on screen (useStoryFit).
    const links = "[data-story-column] [data-story-tab]:not([data-story-tab='']):not([data-story-dropped])";
    const count = await page.locator(links).count();
    expect(count, `${id}: the story has links`).toBeGreaterThan(1);
    for (let index = 0; index < count; index += 1) {
      await page.locator(`[data-graph-node-id='${id}']`).focus();
      const slot = page.locator(links).nth(index);
      const tab = await slot.getAttribute("data-story-tab");
      expect(tab).toBeTruthy();
      await slot.click();
      await expect(canvas.activeTab).toContainText(tab!);
      await page.getByRole("button", { name: "Show full map" }).click();
      await expect(page.locator(".ifai-canvas.panel-hidden")).toHaveCount(1);
    }
  }
});
