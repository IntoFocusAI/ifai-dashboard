import { expect, test } from "./fixtures";

// ST-01 (decision 226): the story column replaces the X-22 bubble cards on Balanced.
test.describe("story column", () => {
  test("shows Summary at rest and the focused data spoke's story", async ({ canvas, page }) => {
    const column = page.locator("[data-story-column]");
    await expect(column).toHaveAttribute("data-story-column", "summary");
    await expect(page.locator(".metric-widget-config")).toHaveCount(0);

    // Only the four data spokes swap the story (decisions 125 to 127).
    await page.locator("[data-graph-node-id='hub']").focus();
    await expect(column).toHaveAttribute("data-story-column", "summary");

    await page.locator("[data-graph-node-id='spoke-specs']").focus();
    await expect(column).toHaveAttribute("data-story-column", "specs");
    await expect(column.locator("[data-story-name]")).toHaveText("AI Readiness");

    for (const viewport of [
      { width: 1600, height: 950 },
      { width: 1280, height: 720 },
    ]) {
      await page.setViewportSize(viewport);
      await page.locator("[data-graph-node-id='spoke-retail']").focus();
      await expect(column).toHaveAttribute("data-story-column", "retail");
      // Catalog Health reads as one focal card (Brian Magazu, 9 Dec 2026): its 40px figure shows.
      const box = await column.locator("[data-story-card-big]").boundingBox();
      expect(box && box.height).toBeGreaterThan(30);
      // Nothing scrolls: the column fits below the header at 1280x720.
      const fit = await column.evaluate((el) => ({ scroll: el.scrollHeight - el.clientHeight, bottom: el.getBoundingClientRect().bottom }));
      expect(fit.scroll).toBeLessThanOrEqual(0);
      expect(fit.bottom).toBeLessThanOrEqual(viewport.height);
    }

    const why = column.locator("[data-story-why]");
    const tab = await why.getAttribute("data-story-tab");
    await why.click();
    await expect(canvas.activeTab).toContainText(tab ?? "Retail Overview");
  });

  test("leaving the spoke returns the column to Summary; Escape does too", async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 950 });
    const column = page.locator("[data-story-column]");
    await page.locator("[data-graph-node-id='spoke-retail']").focus();
    await expect(column).toHaveAttribute("data-story-column", "retail");

    // Another spoke swaps straight to its own story.
    await page.locator("[data-graph-node-id='spoke-aeo']").focus();
    await expect(column).toHaveAttribute("data-story-column", "aeo");
    await page.keyboard.press("Escape");
    await expect(column).toHaveAttribute("data-story-column", "summary");

    // The pointer: on the spoke nearest the column, then on the column (the story stays), then off both (Summary).
    const spoke = (await page.locator("[data-graph-node-id='spoke-aeo'] .node-circle").first().boundingBox())!;
    await page.mouse.move(spoke.x + spoke.width / 2, spoke.y + spoke.height / 2, { steps: 4 });
    await expect(column).toHaveAttribute("data-story-column", "aeo");
    await page.waitForTimeout(1500); // past the hover slide
    const head = (await column.locator(".story-head").boundingBox())!;
    await page.mouse.move(head.x + 20, head.y + 10, { steps: 4 });
    await page.waitForTimeout(800);
    await expect(column).toHaveAttribute("data-story-column", "aeo");
    await page.mouse.move(1580, 930, { steps: 8 });
    await expect(column).toHaveAttribute("data-story-column", "summary");
  });

  test("the fold pill closes and opens the column, remembered", async ({ page }) => {
    await page.locator("[data-story-fold]").click();
    await expect(page.locator("[data-story-pill]")).toHaveText("This week");
    await expect(page.locator("[data-story-column]")).toHaveCount(0);
    await page.reload();
    await expect(page.locator("[data-story-pill]")).toBeVisible();
    await page.locator("[data-story-pill]").click();
    await expect(page.locator("[data-story-column]")).toHaveAttribute("data-story-column", "summary");
  });
});
