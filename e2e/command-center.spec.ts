import { AI_READ_MS, expect, test, type Canvas, type Locator } from "./fixtures";

/** The queue's "Total in queue" figure. AI Search priorities join only when that read loads. */
async function queueTotal(canvas: Canvas) {
  return Number(await canvas.page.locator(".cc-quadrant-val").nth(1).innerText());
}

/** Opens Priorities and waits for the queue itself. Until every read the ranking needs has landed
 *  the panel shows a loading state with no figures, which takes 20 to 40 seconds on live data. */
async function openQueue(canvas: Canvas) {
  await canvas.openCommandCenter();
  await expect(canvas.page.locator(".cc-quadrant-val").nth(1)).toBeVisible({ timeout: AI_READ_MS });
  await expect(canvas.priorities.first()).toBeVisible();
}

/** One queue item by the stable id its Done button carries. The queue is live data, so titles and
 *  figures change from scan to scan; ids do not. Match an id exactly, or by prefix with `^`. */
function itemById(canvas: Canvas, id: string, prefix = false) {
  return canvas.priorities.filter({ has: canvas.page.locator(`[data-cc-done${prefix ? "^" : ""}="${id}"]`) });
}

async function itemId(item: Locator) {
  return (await item.locator("[data-cc-done]").getAttribute("data-cc-done")) as string;
}

async function setAside(item: Locator, reason: string, note: string, name: string) {
  await item.locator("[data-cc-set-aside]").click();
  const form = item.locator("[data-set-aside-form]");
  await form.locator("[data-set-aside-reason]").selectOption(reason);
  if (note) await form.locator("[data-set-aside-note]").fill(note);
  await form.locator("[data-set-aside-name]").fill(name);
  await form.locator("[data-set-aside-save]").click();
}

/* The "what do I need to worry about" queue: opens from Priorities, assignable,
   and every row a route into the detail behind it. */
test.describe("command center", () => {
  // The queue waits on the live reads, so every test here gets the longer limit.
  test.beforeEach(() => {
    test.slow();
  });

  test("opens from the priorities control", async ({ canvas, page }) => {
    await openQueue(canvas);
    await expect(canvas.commandCenter).toBeVisible();
    const total = await queueTotal(canvas);
    expect(total).toBeGreaterThan(0);
    await expect(canvas.priorities).toHaveCount(total);
    // Every card names its own figure as "N of M", read from the scan rather than typed in.
    for (const impact of await canvas.priorities.locator(".cc-impact").allInnerTexts()) {
      expect(impact).toMatch(/[\d,]+ of [\d,]+/);
    }
    // Retired wording from the first draft of the queue must not come back.
    await expect(canvas.commandCenter).not.toContainText("Fourteen");
    await expect(canvas.commandCenter).not.toContainText("14 catalog");
    await expect(canvas.commandCenter).not.toContainText("Discounted bundles");
    await expect(canvas.commandCenter.locator(".cc-summary-body")).toContainText(/First move: .+\./);
    await expect(canvas.page.locator(".drilldown-title")).toContainText(
      "What do I need to worry about?",
    );
  });

  test("every priority explains why it is top of the list", async ({ canvas }) => {
    await openQueue(canvas);
    const whys = canvas.page.locator(".cc-why p");
    await expect(whys).toHaveCount(await queueTotal(canvas));
    for (const text of await whys.allInnerTexts()) {
      expect(text.trim().length).toBeGreaterThan(40);
    }
  });

  test("counts reflect the queue", async ({ canvas, page }) => {
    await openQueue(canvas);
    const quadrants = page.locator(".cc-quadrant-val");
    const total = await canvas.priorities.count();
    const critical = await canvas.priorities.locator(".cc-sev-badge-critical").count();
    await expect(quadrants.nth(1)).toHaveText(String(total));
    await expect(quadrants.nth(0)).toHaveText(String(critical));

    // Setting the first card aside drops the total by one, and Critical by one only if it was critical.
    const first = canvas.priorities.first();
    const firstWasCritical = (await first.locator(".cc-sev-badge-critical").count()) > 0;
    await setAside(first, "discontinued", "", "Test Person");
    await expect(canvas.priorities).toHaveCount(total - 1);
    await expect(quadrants.nth(1)).toHaveText(String(total - 1));
    await expect(quadrants.nth(0)).toHaveText(String(firstWasCritical ? critical - 1 : critical));
    await expect(page.locator(".cc-cleared summary")).toContainText("0 done · 1 set aside");
  });

  test("set aside needs a reason and a name, and is stored server-side", async ({ canvas, page, setAsides }) => {
    await openQueue(canvas);
    const total = await queueTotal(canvas);
    const item = itemById(canvas, "buybox-suppression");
    await item.locator("[data-cc-set-aside]").click();
    const form = item.locator("[data-set-aside-form]");
    await form.locator("[data-set-aside-save]").click();
    await expect(form.locator(".set-aside-error")).toHaveText("Pick a reason.");

    await form.locator("[data-set-aside-reason]").selectOption("other");
    await form.locator("[data-set-aside-name]").fill("Test Person");
    await form.locator("[data-set-aside-save]").click();
    await expect(form.locator(".set-aside-error")).toContainText("needs a note");
    expect(setAsides.calls).toHaveLength(0);

    await form.locator("[data-set-aside-note]").fill("Handled on the retailer side");
    await form.locator("[data-set-aside-save]").click();
    await expect(canvas.priorities).toHaveCount(total - 1);
    expect(setAsides.calls[0]).toMatchObject({
      fn: "set_aside_issue",
      body: {
        p_client_key: "fmic",
        p_check_key: "command_center_queue",
        p_entity_key: "buybox-suppression",
        p_reason_code: "other",
        p_name: "Test Person",
        p_note: "Handled on the retailer side",
      },
    });

    await page.locator(".cc-cleared summary").click();
    await expect(page.locator(".cc-cleared")).toContainText("Other · Handled on the retailer side — Test Person");
  });

  test("done needs only a name and is counted apart from set aside", async ({ canvas, page, setAsides }) => {
    await openQueue(canvas);
    const total = await queueTotal(canvas);
    const item = itemById(canvas, "buybox-suppression");
    await item.locator("[data-cc-done]").click();
    const form = item.locator("[data-done-form]");
    await form.locator("[data-set-aside-name]").fill("Test Person");
    await form.locator("[data-set-aside-note]").fill("Walmart price fixed");
    await form.locator("[data-done-save]").click();
    await expect(canvas.priorities).toHaveCount(total - 1);
    expect(setAsides.calls[0]).toMatchObject({
      fn: "mark_issue_done",
      body: { p_check_key: "command_center_queue", p_entity_key: "buybox-suppression", p_name: "Test Person" },
    });
    // Worker 35.3: the Done also saves the estimate the item showed (or no_estimate), after the Done.
    await expect
      .poll(() => setAsides.calls.find((call) => call.fn === "save_done_estimate_snapshot")?.body)
      .toMatchObject({ p_check_key: "command_center_queue", p_entity_key: "buybox-suppression", p_benchmark_version: expect.stringMatching(/^bm-[0-9a-f]{8}$/) });
    await expect(page.locator(".cc-cleared summary")).toContainText("1 done · 0 set aside");
    await page.locator(".cc-cleared summary").click();
    await expect(page.locator(".cc-cleared")).toContainText("Done · Walmart price fixed — Test Person");
  });

  test("reopen updates the same set-aside row", async ({ canvas, page, setAsides }) => {
    await openQueue(canvas);
    const total = await queueTotal(canvas);
    await setAside(canvas.priorities.first(), "discontinued", "", "Test Person");
    await expect(canvas.priorities).toHaveCount(total - 1);

    await page.locator(".cc-cleared summary").click();
    await page.locator("[data-cc-reopen]").first().click();
    // The name is remembered from the set-aside.
    await expect(page.locator("[data-reopen-form] [data-set-aside-name]")).toHaveValue("Test Person");
    await page.locator("[data-reopen-save]").click();
    await expect(canvas.priorities).toHaveCount(total);
    await expect(page.locator(".cc-cleared summary")).toContainText("0 done · 0 set aside · 1 reopened");
    expect(setAsides.rows).toHaveLength(1);
    expect(setAsides.rows[0].status).toBe("reopened");

    await setAside(canvas.priorities.first(), "discontinued", "", "Test Person");
    expect(setAsides.rows).toHaveLength(1);
    expect(setAsides.rows[0].status).toBe("active");
  });

  test("work can be assigned and survives a reload", async ({ canvas }) => {
    await openQueue(canvas);
    const first = canvas.priorities.first();
    const id = await itemId(first);
    // Assign the owner this card does not have yet, so the click is a real change.
    const owner = (await first.locator(".cc-owner-btn.active").count()) > 0 &&
      (await first.locator(".cc-owner-btn.active").innerText()).trim() === "Client team"
      ? "IntoFocus AI"
      : "Client team";

    await first.locator(".cc-owner-btn", { hasText: owner }).click();
    await expect(first.locator(".cc-owner-btn.active")).toHaveText(owner);

    await canvas.reload();
    await openQueue(canvas);
    await expect(itemById(canvas, id).locator(".cc-owner-btn.active")).toHaveText(owner);
  });

  test("clicking the active owner clears the assignment", async ({ canvas }) => {
    await openQueue(canvas);
    const item = canvas.priorities.first();
    // Give the card an owner if it has none, then click that owner again.
    if ((await item.locator(".cc-owner-btn.active").count()) === 0) {
      await item.locator(".cc-owner-btn", { hasText: "IntoFocus AI" }).click();
    }
    const active = item.locator(".cc-owner-btn.active");
    await expect(active).toHaveCount(1);
    await active.click();
    await expect(item.locator(".cc-owner-btn.active")).toHaveCount(0);
  });

  /* Each priority must land on the tab that actually holds its evidence. Cards are found by the id
     they carry, never by wording, because the queue is live data. */
  const routes = [
    ["Buy Box withheld", "buybox-suppression", false, "Suppressed Listings"],
    ["offers below MAP", "map-leakage", false, "MAP Leakage"],
    ["fender.com product-page specs", "own:pages", false, "Brand-Site Specs"],
    ["Amazon A+ content", "estimate:aplus", false, "Amazon A+ Matrix"],
    ["Amazon bullet copy", "signal:amazon_bullets", false, "Amazon A+ Matrix"],
    ["cited-source outreach", "source:", true, "Citation Ecosystem"],
  ] as const;

  for (const [label, id, prefix, tab] of routes) {
    test(`the ${label} priority opens the ${tab} tab`, async ({ canvas }) => {
      await openQueue(canvas);
      const item = itemById(canvas, id, prefix).first();
      await expect(item).toBeVisible();
      await item.locator(".cc-open-btn", { hasText: "Open details" }).click();
      await expect(canvas.page.locator(".drilldown-back-btn")).toBeVisible();
      await expect(canvas.page.getByRole("tab", { selected: true })).toHaveText(tab);
    });
  }

  test("the back control returns to the queue", async ({ canvas }) => {
    await openQueue(canvas);
    const total = await queueTotal(canvas);
    await canvas.priorities.first().locator(".cc-open-btn", { hasText: "Open details" }).click();
    await expect(canvas.page.locator(".drilldown-back-btn")).toBeVisible();
    await canvas.backToPriorities();
    await expect(canvas.priorities).toHaveCount(total);
  });

  test("the header Priorities button reopens the queue from a spoke", async ({
    canvas,
    page,
  }) => {
    await openQueue(canvas);
    await canvas.priorities.first().locator(".cc-open-btn", { hasText: "Open details" }).click();
    await expect(page.locator(".drilldown-back-btn")).toBeVisible();
    await page.locator(".hdr-btn", { hasText: "Priorities" }).click();
    await expect(canvas.commandCenter).toBeVisible();
  });
});
