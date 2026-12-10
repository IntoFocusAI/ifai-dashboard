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

  // Brian Magazu, 10 Dec 2026: the last-hovered data spoke's story stays after the pointer leaves;
  // Summary, Roadmap, Action Items or Escape return the column to Summary.
  test("the hovered spoke's story stays; Summary, Roadmap, Action Items and Escape return to Summary", async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 950 });
    const column = page.locator("[data-story-column]");
    await page.locator("[data-graph-node-id='spoke-retail']").focus();
    await expect(column).toHaveAttribute("data-story-column", "retail");

    // Another spoke swaps straight to its own story.
    await page.locator("[data-graph-node-id='spoke-aeo']").focus();
    await expect(column).toHaveAttribute("data-story-column", "aeo");
    await page.keyboard.press("Escape");
    await expect(column).toHaveAttribute("data-story-column", "summary");

    // The pointer: on the spoke, off it into empty map (the story stays), then on the column (it still stays).
    const spoke = (await page.locator("[data-graph-node-id='spoke-aeo'] .node-circle").first().boundingBox())!;
    await page.mouse.move(spoke.x + spoke.width / 2, spoke.y + spoke.height / 2);
    await expect(column).toHaveAttribute("data-story-column", "aeo");
    await page.waitForTimeout(1500); // past the hover slide
    await page.mouse.move(1580, 930);
    await page.mouse.move(1585, 935);
    await page.waitForTimeout(1500); // past the leave grace and the slide back
    await expect(column).toHaveAttribute("data-story-column", "aeo");
    const head = (await column.locator(".story-head").boundingBox())!;
    await page.mouse.move(head.x + 20, head.y + 10);
    await page.waitForTimeout(800);
    await expect(column).toHaveAttribute("data-story-column", "aeo");

    for (const back of ["hub", "spoke-roadmap", "spoke-fixes"]) {
      await page.locator("[data-graph-node-id='spoke-competitors']").focus();
      await expect(column).toHaveAttribute("data-story-column", "competitors");
      await page.locator(`[data-graph-node-id='${back}']`).focus();
      await expect(column, `${back} returns to Summary`).toHaveAttribute("data-story-column", "summary");
    }
  });

  test("every story fits the window: the lowest analysis lines drop first, never the card or action", async ({ page }) => {
    const column = page.locator("[data-story-column]");
    for (const viewport of [
      { width: 1280, height: 720 },
      { width: 1280, height: 620 },
      { width: 1920, height: 1080 },
    ]) {
      await page.setViewportSize(viewport);
      for (const bubble of ["hub", "spoke-retail", "spoke-specs", "spoke-aeo", "spoke-competitors"]) {
        await page.locator(`[data-graph-node-id='${bubble}']`).focus();
        await page.waitForTimeout(300);
        const fit = await column.evaluate((el) => {
          const lines = [...el.querySelectorAll("[data-story-fit-line]")];
          const shown = lines.filter((line) => !line.hasAttribute("data-story-dropped")).map((line) => Number(line.getAttribute("data-story-fit-line")));
          // Only analysis lines (and their emptied container) ever drop.
          const others = [...el.querySelectorAll("[data-story-dropped]")].filter((node) => !node.matches("[data-story-fit-line], .story-lines")).length;
          return { bottom: el.getBoundingClientRect().bottom, shown, lines: lines.length, others };
        });
        expect(fit.others).toBe(0);
        // Dropped lines are always the lowest-ranked ones.
        expect(fit.shown).toEqual(fit.shown.map((_, index) => index + 1));
        if (fit.shown.length) expect(fit.bottom, `${bubble} at ${viewport.width}x${viewport.height}`).toBeLessThanOrEqual(viewport.height);
        await expect(column.locator("[data-story-headline]")).toBeVisible();
        await expect(column.locator(".story-fold")).toBeVisible();
      }
    }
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
