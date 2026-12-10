import { AI_READ_MS, expect, test } from "./fixtures";

/* AI Search tabs follow the run control. The map stays on the published run.
   These cover the run summary, evidence drill-downs, citations, and old links. */

test.describe("AI Search Visibility", () => {
  test("the bubble leads with the published Unbranded Discovery rate in its status color", async ({ page }) => {
    const bubble = page.locator(".graph-node").filter({ hasText: /AI\s*Search\s*Visibility/i });
    await expect(bubble).toContainText(/\d+\.\d%/, { timeout: AI_READ_MS });
    await expect(bubble).toContainText(/Unbranded\s*Discovery/);
    // The figure carries the status color; the status word lives on the tab (11 Nov 2026).
    await expect(bubble.locator(".node-hero-value[data-hero-status]")).toHaveAttribute("data-hero-status", /^(bad|okay|good)$/);
    await expect(bubble).not.toContainText(/\b(Poor|Fair|Good)\b/);
    await expect(bubble).not.toContainText(/51 of 63/);
    await expect(bubble).not.toContainText(/Sims/);
  });

  test("the run summary shows completeness, engines, and the win share", async ({ canvas, page }) => {
    test.slow();
    await canvas.openSpokeFromMap("AI Search Visibility");
    await expect(canvas.activeTab).toHaveText("Run Summary");
    const body = page.locator(".drilldown-body");
    await expect(page.locator("[data-ai-history-trigger]")).toContainText("Last 30 days");
    await expect(page.locator("[data-ai-window-freshness]")).toHaveCount(0);
    await expect(page.locator("[data-ai-history-banner]")).toHaveCount(0);
    await expect(page.locator("[data-ai-win-rate='unbranded_discovery']")).toHaveText(/\d+\.\d%/, { timeout: AI_READ_MS });
    await expect(page.locator("[data-ai-win-rate='branded_consideration']")).toHaveText(/\d+\.\d%/);
    await expect(page.locator("[data-ai-role='unbranded_discovery']")).toContainText(/\d+ Fender\/Squier leads/);
    await expect(page.locator("[data-ai-role='unbranded_discovery']")).toContainText(/of \d+/);
    await expect(page.locator("[data-ai-role='branded_consideration']")).toContainText(/\d+ Fender\/Squier leads/);
    await expect(page.locator("[data-ai-role='branded_consideration']")).toContainText(/of \d+/);
    // What a figure is not lives in its term's tooltip, never as a line on screen.
    await expect(body).not.toContainText("not inside Unbranded Discovery");
    await expect(body).not.toContainText("Not in either rate above");
    await expect(body).not.toContainText("51 of 63");
    await expect(page.locator(".ai-engine-table tbody tr")).not.toHaveCount(0);
    await expect(page.locator(".ai-category-table [data-category='hallucinations']")).toHaveCount(0);
    await expect(page.locator("[data-ai-window-completeness]")).toContainText("Runs in this selection");
    await expect(page.locator("[data-ai-window-calls]")).toHaveText(/^[\d,]+ answered of [\d,]+ calls?$/);
    await expect(page.locator(".ai-run-card")).not.toContainText("Expected calls");
  });

  test("the command center and metric repeat the two rates", async ({ canvas, page }) => {
    test.slow();
    await canvas.openCommandCenter();
    await expect(canvas.commandCenter).toContainText(
      /Unbranded Discovery: [^.]*? in [\d,]+ of [\d,]+ resolved answers \(\d+\.\d%\)/,
      { timeout: AI_READ_MS },
    );
    await expect(canvas.commandCenter).toContainText(/Branded Consideration: [\d,]+ of [\d,]+ resolved answers \(\d+\.\d%\)/);
    await expect(canvas.commandCenter).not.toContainText("51 of 63");
    await page.locator(".drilldown-hide-btn").click();
    await expect(page.locator(".ifai-canvas.panel-hidden")).toHaveCount(1);

    await page.locator("[data-graph-node-id='spoke-aeo']").focus();
    const story = page.locator("[data-story-column='aeo']");
    // ST-01: the AI Search Visibility story counts answers as N of M. The count of answers that
    // showed sources is a drill-down, not a column line (Brian Magazu, 10 Dec 2026).
    await expect(story.locator("[data-story-figure='aeo-top-site']")).toContainText(/in [\d,]+ of [\d,]+ answers/);
    await expect(story.locator("[data-story-figure='aeo-answers-with-sources']")).toHaveCount(0);
    await expect(story).not.toContainText("Overall AI Win Rate");
  });

  test("a headline count opens the rows behind it", async ({ canvas, page }) => {
    test.slow();
    await canvas.openSpokeFromMap("AI Search Visibility");
    await page.locator("[data-ifai-evidence='outcome:error']").first().click();
    await expect(canvas.activeTab).toHaveText("Run Details");
    await expect(page).toHaveURL(/evidence=outcome(%3A|:)error/);
    const outcomes = await canvas.simulations.evaluateAll((els) => els.map((el) => el.getAttribute("data-outcome")));
    expect(outcomes.length).toBeGreaterThan(0);
    for (const outcome of outcomes) expect(outcome).toBe("error");
  });

  test("prompts carry no engine tag and the drawer hides absent remediation", async ({ canvas, page }) => {
    test.slow();
    await canvas.openSimulations();
    for (const prompt of await page.locator("[data-ai-prompt]").allInnerTexts()) {
      expect(prompt).not.toMatch(/[[(]\s*(chatgpt|gemini|perplexity)/i);
    }
    await canvas.simulations.first().click();
    const drawer = page.locator(".ai-evidence-drawer");
    await expect(drawer).toBeVisible();
    await expect(drawer).toContainText("Model");
    await expect(drawer).toContainText("Answer ID");
    await expect(drawer.locator("[data-ai-remediation]")).toHaveCount(0);
    await expect(drawer.locator("[data-ai-root-cause]")).toHaveCount(0);
  });

  test("a copied evidence link reopens the same call", async ({ canvas, page }) => {
    test.slow();
    await canvas.openSimulations();
    const simId = await canvas.simulations.first().getAttribute("data-sim-id");
    await page.goto(`/dashboard?spoke=aeo&tab=simulations&evidence=sim:${simId}`);
    await expect(page.locator(`.ai-evidence-drawer[data-sim-id='${simId}']`)).toBeVisible({ timeout: AI_READ_MS });
  });

  test("citations drill from a domain to its cited pages", async ({ canvas, page }) => {
    test.slow();
    await canvas.openSpokeFromMap("AI Search Visibility");
    await canvas.openTab("Citation Ecosystem");
    await expect(page.locator("[data-ai-cited-answers]")).toContainText(
      /[\d,]+ of [\d,]+ shopping answers showed sources/,
      { timeout: AI_READ_MS },
    );
    const step = (name: string) => page.locator(`[data-citation-chain-step='${name}']`);
    const chainCount = async (locator: ReturnType<typeof page.locator>) => Number(await locator.getAttribute("data-chain-count"));
    const answeredInChain = await chainCount(step("answers"));
    const showedInChain = await chainCount(step("showed"));
    expect(showedInChain + (await chainCount(page.locator("[data-citation-chain-rest='none']")))).toBe(answeredInChain);
    expect((await chainCount(step("owned"))) + (await chainCount(page.locator("[data-citation-chain-rest='other']")))).toBe(
      await chainCount(step("links")),
    );
    expect(Number(await page.locator("[data-citation-top-sources]").getAttribute("data-top-sources-answered"))).toBe(answeredInChain);
    await expect(page.locator("[data-citation-chain]")).not.toContainText(/cited web sources|cited links/i);
    const ratio = await page.locator("[data-citation-hero-value]").innerText();
    const ratioMatch = ratio.replace(/,/g, "").match(/(\d+) of (\d+)/);
    expect(ratioMatch).not.toBeNull();
    const ownedAnswers = Number(ratioMatch![1]);
    const answered = Number(ratioMatch![2]);
    expect(ownedAnswers).toBeGreaterThanOrEqual(0);
    expect(answered).toBeGreaterThan(0);
    await expect(page.locator("[data-citation-hero-ratio]")).toContainText(
      /Unbranded Discovery answers cited a Fender-owned page/,
    );
    await expect(page.getByText(/Figures add \d+ runs?/)).toHaveCount(0);
    await expect(page.locator("[data-citation-hero-pct]")).toContainText(/%/);
    await expect(page.locator("[data-citation-role-lead]").first()).toBeVisible();
    const linkPie = page.locator("[data-citation-pie='classes']");
    const ownedPie = page.locator("[data-citation-pie='unbranded']");
    await expect(ownedPie).toHaveAttribute("data-pie-total", String(answered));
    const brandPie = page.locator("[data-citation-pie='brands']");
    const pies = [linkPie, ownedPie];
    if (await brandPie.count()) pies.push(brandPie);
    // The unbranded pie has no legend; its total is the hero N checked above.
    for (const pie of pies.filter((pie) => pie !== ownedPie)) {
      const total = Number(await pie.getAttribute("data-pie-total"));
      const counts = await pie.locator("[data-pie-count]").evaluateAll((els) =>
        els.map((el) => Number(el.getAttribute("data-pie-count"))),
      );
      expect(counts.reduce((sum, count) => sum + count, 0)).toBe(total);
    }
    await expect(page.locator("[data-citation-role='unbranded_discovery']")).toContainText(/\d+ of \d+/);
    await expect(page.locator("[data-citation-role='branded_consideration']")).toContainText(/\d+ of \d+/);
    for (const role of ["unbranded_discovery", "branded_consideration"]) {
      const roleRow = page.locator(`[data-citation-role="${role}"]`);
      await expect(roleRow).toBeVisible();
      const resolved = Number(await roleRow.getAttribute("data-role-resolved"));
      const groupNs = await roleRow.locator("[data-role-n]").evaluateAll((els) =>
        els.map((el) => Number(el.getAttribute("data-role-n"))),
      );
      expect(groupNs.reduce((sum, n) => sum + n, 0)).toBe(resolved);
    }
    const pctBox = await page.locator("[data-citation-hero-pct]").boundingBox();
    expect(pctBox && pctBox.height).toBeGreaterThan(20);
    const ownedBar = await page.locator("[data-citation-pie='unbranded']").boundingBox();
    const mixTrack = await page.locator("[data-citation-pie='classes'] .citation-rank-bar-track").first().boundingBox();
    expect(ownedBar && ownedBar.width).toBeGreaterThanOrEqual(120);
    expect(mixTrack && mixTrack.width).toBeGreaterThanOrEqual(24);
    await expect(page.locator("[data-ai-cited-links]")).toHaveText(/^[\d,]+$/);
    await expect(page.locator("[data-citation-lead-population]")).toContainText(
      /[\d,]+ of [\d,]+ links lead to Fender-owned sites/,
    );
    const body = page.locator(".drilldown-body");
    await expect(body).toContainText("Answers and links are separate counts");
    await expect(body).toContainText("Why this matters");
    await expect(body).toContainText("canonical product facts");
    await expect(page.locator(".drilldown-desc")).not.toContainText("\u2014");
    for (const caveat of [
      "An association, not proof of cause",
      "does not show that the site caused",
      "A low count does not prove a source had no influence",
      "not a worse outcome",
    ]) {
      await expect(body).not.toContainText(caveat);
    }
    await expect(page.locator("[data-citation-role] .citation-role-track").first()).toHaveAttribute(
      "data-ifai-tooltip-desc",
      /An association, not proof of cause\.$/,
    );
    await expect(page.locator("[data-citation-role-lead] .ifai-term").first()).toHaveAttribute(
      "data-ifai-tooltip-desc",
      /An association, not proof of cause\.$/,
    );
    await expect(page.locator(".citation-top-source-list > li").first()).toHaveAttribute(
      "data-ifai-tooltip-desc",
      /does not show that the site caused what the answer said\.$/,
    );
    await expect(page.locator("[data-citation-pie='classes'] > li").first()).toHaveAttribute(
      "data-ifai-tooltip-desc",
      /not a worse outcome than a Fender page/,
    );
    await expect(page.locator("[data-ai-citation-interpretation]")).toHaveCount(0);
    await expect(page.locator("[data-table-id='citation-engines'] th[data-col-id='links'] .ifai-term")).toHaveAttribute(
      "data-ifai-tooltip-desc",
      /A low count does not prove a source had no influence/,
    );
    await expect(body).not.toContainText("valid link");
    await expect(page.locator("[data-citation-top-sources]")).toHaveCount(1);
    await expect(page.locator("[data-citation-domains-mix]")).toHaveCount(0);
    await page.locator("[data-citation-top-measure='links']").click();
    const linkCounts = await page
      .locator("[data-citation-top-source]")
      .evaluateAll((els) => els.map((el) => Number(el.getAttribute("data-top-source-links"))));
    expect(linkCounts).toEqual([...linkCounts].sort((a, b) => b - a));
    await page.locator("[data-citation-top-measure='answers']").click();
    const marks = page.locator("[data-citation-figures] [data-citation-filtered]:not([data-citation-filtered=''])");
    await expect(marks).toHaveCount(0);
    const chip = page.locator("[data-citation-category]:not([data-citation-category='all'])").first();
    if (await chip.count()) {
      const label = (await chip.innerText()).trim();
      await chip.click();
      await expect(marks.first()).toBeVisible();
      const descs = await marks.evaluateAll((els) => els.map((el) => el.getAttribute("data-ifai-tooltip-desc")));
      expect(descs.length).toBe(4);
      for (const desc of descs) expect(desc!.startsWith(`${label} only. Clear the category to see all categories.`)).toBe(true);
      await expect(marks.first()).not.toHaveAttribute("title", /./);
      await expect(page.locator("[data-citation-figures]")).not.toContainText(` in ${label}`);
      await page.locator("[data-citation-category-clear]").click();
      await expect(marks).toHaveCount(0);
    }
    const mixClass = page.locator("[data-citation-mix-class]").first();
    const pickedClass = (await mixClass.getAttribute("data-citation-mix-class"))!;
    await mixClass.click();
    const classRows = page.locator(".ai-citation-evidence tbody tr");
    await expect(classRows.first()).toBeVisible();
    for (const c of await classRows.evaluateAll((els) => els.map((el) => el.getAttribute("data-source-class")))) {
      expect(c).toBe(pickedClass);
    }
    const domain = page.locator("[data-citation-top-source]").first();
    const picked = (await domain.getAttribute("data-citation-top-source"))!;
    await domain.click();
    const rows = page.locator(".ai-citation-evidence tbody tr");
    await expect(rows.first()).toBeVisible();
    for (const d of await rows.evaluateAll((els) => els.map((el) => el.getAttribute("data-domain")))) {
      expect(d).toBe(picked);
    }
    const roleGroup = page.locator("[data-citation-role-group]").first();
    if (await roleGroup.count()) {
      await roleGroup.click();
      await expect(page.locator(".ai-citation-evidence")).toContainText(/Fender-owned page/i);
    }
    const gap = page.locator("[data-citation-gap]").first();
    if (await gap.count()) {
      await gap.click();
      await expect(page.locator(".ai-citation-evidence")).toContainText(/gaps \(no Fender-owned page\)/i);
      await expect(rows.first()).toBeVisible();
    }
    const link = page.locator(".ai-citation-evidence a[href]").first();
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", /noopener/);
    await expect(page.locator(".drilldown-body")).not.toContainText(/\bnull\b/);
  });

  test("Citation Ecosystem engine chips and question control narrow every figure (decision 86)", async ({ page }) => {
    test.slow();
    for (const client of ["fender", "ledlenser"]) {
      const query = client === "ledlenser" ? "client=ledlenser&" : "";
      await page.goto(`/dashboard?${query}spoke=aeo&tab=citation-ecosystem`);
      await expect(page.locator("[data-citation-chain]")).toBeVisible({ timeout: AI_READ_MS });
      const questions = page.locator("[data-citation-question-choice]");
      await expect(questions).toHaveText([
        "All shopping",
        "Unbranded shopping",
        "Branded shopping",
        "Product fact checks",
        "All answers",
      ]);
      const chips = page.locator("[data-citation-engine-chip]");
      await expect(chips.first()).toHaveText(/\((search|API)\)$/);
      const labels = await chips.allInnerTexts();
      // One dashboard for every client (decision 89): both show search and API chips.
      expect(labels.some((label) => label.endsWith("(search)")), labels.join()).toBe(true);
      expect(labels.some((label) => label.endsWith("(API)")), labels.join()).toBe(true);
      // A preset sets the chips: every chip is on, and no Custom pill.
      await expect(page.locator("[data-ai-engine-choice='custom']")).toHaveCount(0);
      await expect(chips.and(page.locator("[aria-pressed='true']"))).toHaveCount(labels.length);
      const answers = async () => Number(await page.locator("[data-citation-chain-step='answers']").getAttribute("data-chain-count"));
      const before = await answers();
      await chips.first().click();
      await expect(page.locator("[data-ai-engine-choice='custom']")).toHaveText("Custom");
      await expect(page.locator("[data-citation-engine-filtered]").first()).toBeVisible();
      await expect.poll(answers).toBeLessThan(before);
      await expect(page.locator("tr[data-engine]")).toHaveCount(labels.length - 1);
      await page.locator("[data-citation-question-choice='unbranded']").click();
      await expect(page.locator("[data-citation-chain]")).toContainText(/unbranded shopping answers/i);
      await expect(page.locator("[data-citation-hero-ratio]")).toContainText(/Unbranded Discovery answers cited/);
      await expect(page.getByText(/^\d+ of \d+ rows$/).first()).toBeVisible();
      // All brings every chip back.
      await page.locator("[data-ai-engine-choice='all']").click();
      await expect(page.locator("[data-ai-engine-choice='custom']")).toHaveCount(0);
      await expect(chips.and(page.locator("[aria-pressed='true']"))).toHaveCount(labels.length);
    }
  });

  test("Citation Ecosystem shows the AI Actuation score and basis below the tab, matching Summary (SC-03)", async ({ page }) => {
    test.slow();
    for (const client of ["fender", "ledlenser"]) {
      const query = client === "ledlenser" ? "client=ledlenser&" : "";
      await page.goto(`/dashboard?${query}spoke=aeo&tab=citation-ecosystem`);
      await expect(page.locator("[data-citation-chain]")).toBeVisible({ timeout: AI_READ_MS });
      const section = page.locator("[data-citation-actuation]");
      const score = section.locator("[data-consensus-pillar-score]");
      await expect(score).toHaveText(/^\d{1,3}$/, { timeout: AI_READ_MS });
      await expect(section.locator("[data-consensus-target]")).toHaveText("Target 70");
      await expect(section.locator("[data-status]").first()).toHaveText(/^(Poor|Fair|Good)$/);
      await expect(section.locator("[data-actuation-factor]")).toHaveCount(5);
      await expect(section.locator("[data-actuation-factor='E1'] [data-actuation-factor-basis]")).toContainText("unbranded shopping answers");
      await expect(section).not.toContainText(/Awaiting|Not included/);
      // Below the hero and its owned-pages-in-unbranded figure (decision 86).
      const order = await page.evaluate(() => {
        const hero = document.querySelector("[data-citation-hero]");
        const basis = document.querySelector("[data-citation-actuation]");
        return !!hero && !!basis && hero.compareDocumentPosition(basis) === Node.DOCUMENT_POSITION_FOLLOWING;
      });
      expect(order).toBe(true);
      const shown = await score.textContent();
      await page.goto(`/dashboard?${query}spoke=hub&tab=performance`);
      await expect(page.locator("[data-consensus-lead] [data-consensus-pillar='actuation'] [data-consensus-pillar-score]")).toHaveText(shown ?? "", {
        timeout: AI_READ_MS,
      });
    }
  });

  test("AI definitions use the custom tooltip", async ({ canvas, page }) => {
    test.slow();
    await canvas.openSpokeFromMap("AI Search Visibility");
    const terms = page.locator(".ai-search-panel .ifai-term");
    await expect(terms.first()).toBeVisible({ timeout: AI_READ_MS });
    for (const term of await terms.all()) {
      expect((await term.getAttribute("data-ifai-tooltip-desc"))?.length ?? 0).toBeGreaterThan(20);
      await expect(term).not.toHaveAttribute("title");
    }
  });

  test("the citation definitions are reachable by keyboard", async ({ canvas, page }) => {
    test.slow();
    await canvas.openSpokeFromMap("AI Search Visibility");
    await canvas.openTab("Citation Ecosystem");
    await expect(page.locator("[data-ai-cited-answers]")).toBeVisible({ timeout: AI_READ_MS });
    for (const [label, fragment] of [
      ["Showed sources", "listed web pages as sources"],
      ["No sources", "without showing a web page"],
      ["Links", "One answer can list several"],
      ["To Fender-owned sites", "fender.com and other Fender-owned sites"],
      ["Fender-owned", "controlled by Fender or a brand it owns \\(Squier, Jackson, EVH, Gretsch\\)"],
      ["Source class", "brand-owned, retailer, editorial, community, video, or other"],
    ]) {
      const term = page.locator(`.ifai-term[data-ifai-tooltip-title="${label}"]`).first();
      await expect(term).toHaveAttribute("data-ifai-tooltip-desc", new RegExp(fragment));
      await expect(term).toHaveAttribute("tabindex", "0");
      await expect(term).toHaveAttribute("aria-label", new RegExp(label));
      await expect(term).not.toHaveAttribute("title");
      await term.focus();
      await expect(page.locator(".node-tooltip-definition, .node-tooltip")).toBeVisible();
    }
  });

  test("the fact-check drawer reads question, fact, source, answer, result", async ({ canvas, page }) => {
    test.slow();
    await canvas.openSimulations();
    await canvas.filterChip("Product fact checks").click();
    const checked = canvas.simulations.filter({ hasText: "No contradiction found for this fact" }).first();
    await checked.click();
    const drawer = page.locator("[data-ai-fact-check-evidence]");
    await expect(drawer).toBeVisible();
    await expect(drawer).toContainText("product questions IntoFocus sends to every engine on purpose");
    await expect(drawer).not.toContainText("randomly chosen");
    await expect(drawer).not.toContainText("not the whole answer");
    await expect(drawer.locator(".ifai-term", { hasText: "product questions" })).toHaveAttribute(
      "data-ifai-tooltip-desc",
      /is not recorded/,
    );
    // The step labels are uppercased in CSS, so compare case-insensitively.
    const order = (await drawer.innerText()).toLowerCase();
    const steps = ["question checked", "verified fender fact", "official fender source", "ai answer", "result"];
    let cursor = -1;
    for (const step of steps) {
      const at = order.indexOf(step);
      expect(at, step).toBeGreaterThan(cursor);
      cursor = at;
    }
    await expect(drawer.locator("[data-ai-fact-result-row]")).toHaveText("No contradiction found for this fact");
    await expect(drawer.locator("[data-ai-remediation]")).toHaveCount(0);
    await expect(drawer.locator("[data-ai-root-cause]")).toHaveCount(0);
  });

  test("Product Fact Checks states how its products were chosen, N of M", async ({ canvas, page }) => {
    test.slow();
    await page.goto("/dashboard?spoke=aeo&tab=product-fact-checks");
    await expect(canvas.activeTab).toHaveText("Product Fact Checks");
    await expect(page.locator("[data-ai-accuracy-figure]")).toHaveText(/\d+\.\d% Accuracy/, { timeout: 60_000 });
    const badge = page.locator("[data-ai-fact-result]");
    await expect(badge).toHaveText(/^(No contradictions found|1 contradiction|([2-9]|\d{2,}) contradictions)$/);
    // With the catalog rotation on, the method statement is the lead: N of M catalog products checked.
    await expect(page.locator("[data-ai-catalog-lead='ready']")).toContainText(/^[\d,]+ of [\d,]+\s*catalog products checked/);
    await expect(page.locator("[data-ai-accuracy-lead] [data-ai-fact-method]")).toHaveCount(0);
    const term = page.locator("[data-ai-catalog-figure] .ifai-term");
    await expect(term).toHaveAttribute("data-ifai-tooltip-title", "Catalog products checked");
    await expect(term).toHaveAttribute("data-ifai-tooltip-desc", /IntoFocus picked these products by its catalog rotation rule/);
    await expect(term).not.toHaveAttribute("data-ifai-tooltip-desc", /representative|random/i);
    await expect(term).not.toHaveAttribute("title");
    await term.focus();
    await expect(page.locator(".node-tooltip-definition, .node-tooltip")).toContainText("picked");
    const accuracy = page.locator("[data-ai-accuracy-figure] .ifai-term");
    await expect(accuracy).toHaveAttribute("data-ifai-tooltip-title", "Accuracy");
    await expect(accuracy).toHaveAttribute(
      "data-ifai-tooltip-desc",
      /^[\d,]+ of [\d,]+ answers matched\. This figure covers .+ These checks cover the selected facts only\. They do not prove every statement/,
    );
    await expect(page.locator("[data-ai-fact-scope]")).toHaveCount(0);
    const body = page.locator(".drilldown-body");
    await expect(body).not.toContainText("These checks cover the selected facts only");
    for (const qualifier of ["does not cover", "clean bill of health", "is not a buying prompt", "so they are not reported"]) {
      await expect(body).not.toContainText(qualifier);
    }
  });

  test("every non-fact-check row reads n/a in Fact check", async ({ canvas, page }) => {
    test.slow();
    await page.goto("/dashboard?spoke=aeo&tab=run-details");
    await expect(canvas.activeTab).toHaveText("Run Details");
    await expect(canvas.simulations.first()).toBeVisible({ timeout: 60_000 });
    await canvas.filterChip("All calls").click();
    // The table draws 25 rows at first; this test reads every row.
    const showAll = page.locator("#ai-simulation-list [data-table-show-all]");
    if (await showAll.count()) await showAll.click();
    await expect(page.locator("#ai-simulation-list [data-table-row-limit]")).toHaveCount(0);
    const factCells = (kind: string) =>
      page
        .locator(`#ai-simulation-list .ai-sim-row${kind} td:nth-child(6)`)
        .evaluateAll((cells) => cells.map((cell) => cell.textContent?.trim() ?? ""));
    const shopping = await factCells(":not([data-kind='probe'])");
    expect(shopping.length).toBeGreaterThan(0);
    for (const text of shopping) expect(text).toBe("n/a");
    const checks = await factCells("[data-kind='probe']");
    expect(checks.length).toBeGreaterThan(0);
    for (const text of checks) expect(text).not.toBe("n/a");

    await canvas.filterChip("Shopping prompts").click();
    await page.getByLabel("Fact-check result").selectOption("not_evaluated");
    await expect(canvas.filterChip("Product fact checks")).toHaveAttribute("aria-pressed", "true");
    await expect(canvas.simulations.first()).toBeVisible();
    const kinds = await canvas.simulations.evaluateAll((rows) => rows.map((row) => row.getAttribute("data-kind")));
    for (const kind of kinds) expect(kind).toBe("probe");
  });

  test("Run Details draws the first 25 rows, then 25 more, then every row", async ({ canvas, page }) => {
    test.slow();
    await page.goto("/dashboard?spoke=aeo&tab=run-details");
    await expect(canvas.simulations.first()).toBeVisible({ timeout: 60_000 });
    const footer = page.locator("#ai-simulation-list [data-table-row-limit]");
    await expect(canvas.simulations).toHaveCount(25);
    const total = Number(await footer.getAttribute("data-rows-total"));
    expect(total).toBeGreaterThan(25);
    await expect(footer).toContainText(`Showing 25 of ${total.toLocaleString("en-US")} rows`);
    await footer.locator("[data-table-show-more]").click();
    await expect(canvas.simulations).toHaveCount(Math.min(50, total));
    await footer.locator("[data-table-show-all]").click();
    await expect(canvas.simulations).toHaveCount(total);
    await expect(footer).toHaveCount(0);
  });
});

test.describe("Competitive Radar", () => {
  test("only commercial AI-search outcomes, no retail channels", async ({ canvas, page }) => {
    test.slow();
    await canvas.openSpokeFromMap("Competitive Radar");
    await expect(page.locator(".drilldown-tab-btn")).toHaveText([
      "Category Battlecards",
      "Competitor Wins",
      "Engine Comparison",
      "Head to head",
    ]);
    const body = page.locator(".drilldown-body");
    for (const tab of ["Category Battlecards", "Competitor Wins", "Engine Comparison"]) {
      await canvas.openTab(tab);
      await expect(page.locator(".ai-search-panel")).toBeVisible();
      await expect(body).not.toContainText(/Sweetwater|Reverb|Walmart|shelf price/i);
      await expect(body).not.toContainText(/hallucinations/i);
    }
    await expect(page.locator(".ai-engine-comparison tbody tr")).not.toHaveCount(0, { timeout: AI_READ_MS });
  });

  test("category battlecards open on a row of pies with no header sentence, and chips filter in place", async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dashboard?spoke=competitors&tab=category-battlecards");
    await expect(page.locator(".drilldown-tab-btn.active")).toHaveText("Category Battlecards");
    const cards = page.locator(".ai-battlecards");
    await expect(cards).toBeVisible({ timeout: 90_000 });
    const heroes = cards.locator(":scope > *").first();
    await expect(heroes).toHaveAttribute("data-ai-battle-heroes", "");
    const desc = page.locator(".drilldown-desc");
    await expect(desc).toBeHidden();
    await expect(desc).toHaveText(/Competitors led [\d,]+ of [\d,]+ resolved Unbranded Discovery answers/, { timeout: AI_READ_MS });
    const sentence = (await desc.textContent())?.match(/Competitors led ([\d,]+) of ([\d,]+) resolved Unbranded Discovery answers/);
    expect(sentence).not.toBeNull();
    await expect(heroes.locator("[data-ai-battle-competitor-led]")).toHaveText(
      `Competitors led ${sentence?.[1]} of ${sentence?.[2]}`,
    );
    await expect(heroes.locator("[data-ai-ontrack-figure]")).toContainText(/^\d+ of \d+$/);
    await expect(heroes.locator("[data-ai-win-rate='unbranded_discovery']")).toContainText(/\d+\.\d%/);
    await expect(heroes.locator("[data-ai-win-rate='branded_consideration']")).toContainText(/\d+\.\d%/);
    await expect(heroes.locator("[data-citation-pie-disc]")).toHaveCount(3);
    const discTops = await heroes
      .locator("[data-citation-pie-disc]")
      .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
    expect(new Set(discTops).size, "the three hero pies share one row").toBe(1);
    await expect(heroes.locator("[data-ai-on-track-hero] .ifai-term").first()).toHaveAttribute(
      "data-ifai-tooltip-desc",
      /The pie counts every category, including any the Who leads chip hides\./,
    );
    const tab = page.locator("[data-ai-battlecards-tab]");
    for (const gone of [
      "not inside Unbranded Discovery",
      "Not in either rate above",
      "stay out of both denominators",
      "No filter is on",
      "count inside",
      "Unbranded Discovery only",
    ]) {
      await expect(tab).not.toContainText(gone);
    }
    const onTrack = await heroes.locator("[data-ai-ontrack-figure]").innerText();

    const rows = cards.locator("[data-ai-on-track-category]");
    await expect(rows).not.toHaveCount(0);
    for (const row of await rows.all()) {
      const status = await row.getAttribute("data-ai-on-track-status");
      await expect(row.locator(status === "not_available" ? "[data-ai-battle-pie-empty]" : "[data-ai-battle-pie-disc]")).toHaveCount(1);
    }
    const piesBottom = await cards
      .locator("[data-ai-battle-lead-graph]")
      .evaluate((el) => el.getBoundingClientRect().bottom);
    expect(piesBottom, "hero row and category pies fit a 1440 by 900 window").toBeLessThanOrEqual(900);
    const theadTop = await cards.locator("thead").evaluate((el) => el.getBoundingClientRect().top);
    expect(theadTop, "the table header starts inside a 1440 by 900 window").toBeLessThan(900);

    // The engine group now lists the API engines too, so it wraps at 1280 wide. It must stay inside its box.
    await page.setViewportSize({ width: 1280, height: 720 });
    const chipBox = (await cards.locator("[data-ai-battle-chips]").boundingBox())!;
    for (const group of await cards.locator(".ai-battle-chip-group").all()) {
      const box = (await group.boundingBox())!;
      expect(box.x + box.width, "chip groups stay inside the chip bar at 1280 wide").toBeLessThanOrEqual(chipBox.x + chipBox.width);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    const total = await rows.count();
    const url = page.url();

    await cards.locator("[data-ai-battle-chip='lead:other']").click();
    await expect(cards.locator("[data-ai-battle-chip='lead:other']")).toHaveAttribute("aria-pressed", "true");
    for (const status of await rows.evaluateAll((els) => els.map((el) => el.getAttribute("data-ai-on-track-status")))) {
      expect(status).toBe("behind");
    }
    for (const status of await cards
      .locator("tbody tr[data-category]")
      .evaluateAll((els) => els.map((el) => el.getAttribute("data-ai-on-track-status")))) {
      expect(status).toBe("behind");
    }
    await expect(cards.locator("[data-ai-battle-active-chip]")).toHaveText("Another brand leads");
    await expect(heroes.locator("[data-ai-ontrack-figure]"), "the hero pie still counts every category").toHaveText(onTrack);

    const engine = cards.locator("[data-ai-battle-chip^='engine:']:not([data-ai-battle-chip='engine:all'])").first();
    await engine.click();
    await expect(engine).toHaveAttribute("aria-pressed", "true");
    await expect(cards.locator("[data-ai-battle-rates-scope]")).toHaveCount(0);

    await cards.locator("[data-ai-battle-clear]").first().click();
    await expect(rows).toHaveCount(total);
    await expect(cards.locator("[data-ai-battle-chip='engine:all']")).toHaveAttribute("aria-pressed", "true");
    await expect(cards.locator("[data-ai-battle-active-chip]")).toHaveCount(0);
    expect(page.url()).toBe(url);

    await page.locator(".drilldown-tab-btn", { hasText: "Engine Comparison" }).click();
    await expect(desc).toBeVisible();
    await expect(desc).toContainText(/Competitors led [\d,]+ of [\d,]+ resolved Unbranded Discovery answers/);

    // Competitor Wins (X-36): the sentence sits in the hero band beside the figure, not in the header.
    await page.locator(".drilldown-tab-btn", { hasText: "Competitor Wins" }).click();
    await expect(desc).toBeHidden();
    await expect(page.locator("[data-ai-competitor-wins-band] [data-ai-competitor-desc]")).toContainText(
      /Competitors led [\d,]+ of [\d,]+ resolved Unbranded Discovery answers/,
    );
  });

  test("a battlecard engine chip carries into each evidence link and marks the figures it narrows", async ({ page }) => {
    test.slow();
    await page.goto("/dashboard?spoke=competitors&tab=category-battlecards");
    const cards = page.locator(".ai-battlecards");
    await expect(cards).toBeVisible({ timeout: 90_000 });
    const pieLink = (key: string) => cards.locator(`[data-ai-battle-pie-disc='${key}']`).locator("xpath=ancestor::button[1]");
    const key = await cards.locator("[data-ai-battle-pie-disc]").first().getAttribute("data-ai-battle-pie-disc");
    expect(key).toBeTruthy();
    await expect(pieLink(key!)).toHaveAttribute("data-ifai-evidence", `category:${key}`);
    await expect(cards.locator(".ai-battle-engine-mark")).toHaveCount(0);
    const firstRow = cards.locator("tbody tr[data-category]").first();
    const firstKey = await firstRow.getAttribute("data-category");
    const plainRates = firstRow.locator("[data-ai-role-count='unbranded_discovery'] .ifai-evidence-link");
    if (await plainRates.count()) {
      await expect(plainRates.first(), "with no chip, a row's rate opens that row's category").toHaveAttribute(
        "data-ifai-evidence",
        `role:unbranded_discovery/fender_win,category:${firstKey}`,
      );
    }

    const chip = cards.locator("[data-ai-battle-chip^='engine:']:not([data-ai-battle-chip='engine:all'])").first();
    const engine = (await chip.getAttribute("data-ai-battle-chip"))!.slice("engine:".length);
    const engineName = (await chip.innerText()).trim();
    await chip.click();
    const marks = cards.locator(".ai-battle-engine-mark");
    await expect(marks.first()).toBeVisible();
    for (const mark of await marks.all()) {
      await expect(mark).toHaveText("*");
      // The shared partial-figure tooltip (X-25): what is left out, then how to clear it.
      await expect(mark).toHaveAttribute("data-ifai-tooltip-title", "Filtered figure");
      await expect(mark).toHaveAttribute(
        "data-ifai-tooltip-desc",
        `${engineName} only. Answers from the other engines are left out.\nClear the engine to see all engines.`,
      );
      await expect(mark).not.toHaveAttribute("title");
    }
    await expect(cards.locator("[data-ai-on-track-hero] .ai-battle-engine-mark")).toHaveCount(1);
    await expect(pieLink(key!)).toHaveAttribute("data-ifai-evidence", `category:${key},engine:${engine}`);
    const row = cards.locator("tbody tr[data-category]").first();
    const rowKey = await row.getAttribute("data-category");
    await expect(row.locator("td").first().locator(".ifai-evidence-link")).toHaveAttribute(
      "data-ifai-evidence",
      `category:${rowKey},engine:${engine}`,
    );
    const rateLinks = row.locator("[data-ai-role-count='unbranded_discovery'] .ifai-evidence-link");
    if (await rateLinks.count()) {
      await expect(rateLinks.first()).toHaveAttribute(
        "data-ifai-evidence",
        `role:unbranded_discovery/fender_win,category:${rowKey},engine:${engine}`,
      );
    }

    await pieLink(key!).click();
    await expect(page.locator(".drilldown-tab-btn.active")).toHaveText("Run Details");
    expect(new URL(page.url()).searchParams.get("evidence")).toBe(`category:${key},engine:${engine}`);
    await expect(page.locator(".ai-simulations select[aria-label='Engine']")).toHaveValue(engine);
    await expect(page.locator(".ai-simulations select[aria-label='Category']")).toHaveValue(key!);
  });

  test("engine comparison shows the two rates, not one pooled commercial win rate", async ({ canvas, page }) => {
    test.slow();
    await canvas.openSpokeFromMap("Competitive Radar");
    await canvas.openTab("Engine Comparison");
    const comparison = page.locator(".ai-engine-comparison");
    const lead = comparison.locator("[data-ai-engine-comparison-lead]");
    await expect(lead.locator("[data-ai-lead-figure='unbranded_discovery']")).toBeVisible({ timeout: AI_READ_MS });
    await expect(lead.locator("[data-ai-lead-figure='branded_consideration']")).toBeVisible();
    await expect(lead.locator("[data-ai-win-rate='unbranded_discovery']")).toContainText(/\d+\.\d%/);
    await expect(lead.locator("[data-ai-win-rate='branded_consideration']")).toContainText(/\d+\.\d%/);
    await expect(lead.locator("[data-citation-pie-disc]")).toHaveCount(2);
    // Round 3b (Brian Magazu, 8 Dec 2026): on this tab each rate's N of M sits in its tooltip only.
    for (const role of ["unbranded_discovery", "branded_consideration"]) {
      await expect(lead.locator(`[data-ai-win-rate='${role}'] .ifai-term`).first()).toHaveAttribute(
        "data-ifai-tooltip-desc",
        /[\d,]+ of [\d,]+ resolved answers/,
      );
    }
    await expect(comparison.locator("[data-ai-role-total]")).toHaveCount(0);

    const graph = comparison.locator("[data-ai-engine-unbranded-graph]");
    await expect(graph).toBeVisible();
    const marks = graph.locator("[data-ai-engine-mark]");
    await expect(marks).not.toHaveCount(0);
    const rates = await marks.locator("[data-ai-engine-rate]").allInnerTexts();
    const shares = rates.map((text) => parseFloat(text));
    for (let i = 1; i < shares.length; i++) {
      expect(shares[i]).toBeGreaterThanOrEqual(shares[i - 1]);
    }
    // X-36: the labelled counts sit in the bar's custom tooltip, not on a line under it.
    await expect(graph.locator(".ai-engine-unbranded-bar").first()).toHaveAttribute(
      "data-ifai-tooltip-desc",
      /Fender\/Squier leads: [\d,]+\. Rest of resolved answers: [\d,]+\./,
    );

    const body = page.locator(".drilldown-body");
    await expect(body).not.toContainText("51 of 63");
    await expect(body).not.toContainText("All commercial prompts");
    await expect(body).not.toContainText("Fender win share");
    await expect(body).not.toContainText("Too few to compare");
    await expect(comparison.locator("tbody [data-small-sample='true']")).toHaveCount(0);

    const cell = await comparison.locator("td").first().evaluate((el) => getComputedStyle(el).fontSize);
    const header = await comparison.locator(".ifai-sort-btn").first().evaluate((el) => getComputedStyle(el).fontSize);
    const note = await comparison.locator(".ai-role-footnote").last().evaluate((el) => getComputedStyle(el).fontSize);
    expect(parseFloat(cell)).toBeGreaterThanOrEqual(15);
    expect(parseFloat(header)).toBeGreaterThanOrEqual(13);
    expect(parseFloat(note)).toBeGreaterThanOrEqual(14);

    // Round 3b: the percentage itself opens the role's resolved answers on Run Details.
    await lead.locator("[data-ai-win-rate='unbranded_discovery'] .ifai-evidence-link").click();
    await expect(canvas.activeTab).toHaveText("Run Details");
    await expect(page.locator("[data-ai-role-filter='unbranded_discovery']")).toBeVisible();
    const roles = await canvas.simulations.evaluateAll((els) => els.map((el) => el.getAttribute("data-role")));
    expect(roles.length).toBeGreaterThan(0);
    for (const role of roles) expect(role).toBe("unbranded_discovery");

  });

  test("old tab slugs still open the renamed tabs", async ({ page }) => {
    // Each slug loads the live canvas read (20 to 40 seconds on live data), so allow for 13 of them.
    test.setTimeout(13 * AI_READ_MS);
    for (const [spoke, slug, tab] of [
      ["competitors", "multi-marketplace-channel-scope-sweetwater-reverb-walmart", "Engine Comparison"],
      ["competitors", "head-to-head-category-battlecards", "Category Battlecards"],
      ["aeo", "dual-index-scoring-executive-callout", "Run Summary"],
      ["aeo", "simulations", "Run Details"],
      ["aeo", "100-ai-simulations-interactive-explorer", "Run Details"],
      ["aeo", "ai-spec-hallucination-engine-root-causes", "Product Fact Checks"],
      ["aeo", "ai-drift", "Product Fact Checks"],
      ["aeo", "hallucination", "Product Fact Checks"],
      ["aeo", "citation-ecosystem-fender-dtc-opportunity", "Citation Ecosystem"],
      ["hub", "executive-briefing-buy-box-coverage", "Briefing"],
      ["hub", "executive-briefing", "Briefing"],
      ["hub", "division-performance-3-598-skus", "Performance"],
      ["hub", "commercial-sizing-680k-pilot-vs-38m-to-62m-enterprise", "Opportunity"],
    ]) {
      await page.goto(`/dashboard?spoke=${spoke}&tab=${slug}`);
      await expect(page.getByRole("tab", { selected: true })).toHaveText(tab, { timeout: AI_READ_MS });
    }
  });
});
