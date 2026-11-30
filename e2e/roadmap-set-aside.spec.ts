import { readFileSync, writeFileSync } from "node:fs";
import { expect, test } from "./fixtures";
import { LIVE_READ_TIMEOUT } from "./figure-first-page";

/* S-05: a Roadmap item can be set aside (the set-aside endpoints are the in-memory mock, so no
   live row is written), it leaves the plan and the columns rebalance under the half cap, it is
   restored from the history, and Download CSV lists every visible item. */

const CLIENTS = [
  { name: "Fender", query: "" },
  { name: "Ledlenser", query: "client=ledlenser&" },
];

function sum(counts: number[]): number {
  return counts.reduce((a, b) => a + b, 0);
}

function underHalf(counts: number[]) {
  const total = sum(counts);
  if (total < 6) return;
  for (const count of counts) expect(count, `a column holds ${count} of ${total}`).toBeLessThanOrEqual(total / 2);
}

for (const client of CLIENTS) {
  test(`${client.name}: set aside a Roadmap item, restore it, and download the plan`, async ({ page, setAsides }, info) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(`/dashboard?${client.query}spoke=roadmap&tab=30-60-90-days`);
    const plan = page.locator(".drilldown-panel [data-roadmap-plan]");
    await expect(plan).toHaveAttribute("data-roadmap-sources", "ready", { timeout: 180_000 });
    await expect(plan).toHaveAttribute("data-roadmap-columns", /\[/, { timeout: LIVE_READ_TIMEOUT });
    const columns = async () => JSON.parse((await plan.getAttribute("data-roadmap-columns")) ?? "[]") as number[];

    const before = await columns();
    expect(sum(before)).toBeGreaterThan(0);
    underHalf(before);
    expect(await plan.locator("[data-roadmap-item]").count()).toBe(sum(before));

    // Set aside the first item of Days 1 to 30.
    const button = plan.locator("[data-roadmap-phase] [data-set-aside-open]").first();
    const key = String(await button.getAttribute("data-set-aside-open"));
    expect(key).toMatch(/^[a-z0-9-]{2,60}$/);
    const id = await button.locator("xpath=ancestor::li[@data-roadmap-item]").getAttribute("data-roadmap-item");
    await button.click();
    const form = plan.locator(`[data-roadmap-set-aside-form="${key}"]`);
    await expect(form).toBeInViewport({ ratio: 0.99 });
    const formBox = await form.boundingBox();
    const gridBox = await plan.locator(".roadmap-phases").boundingBox();
    expect(formBox!.width).toBeGreaterThanOrEqual(gridBox!.width - 2);
    await page.screenshot({ path: info.outputPath(`${client.name.toLowerCase()}-form.png`) });
    await form.locator("[data-set-aside-reason]").selectOption("discontinued");
    await form.locator("[data-set-aside-name]").fill("Test Person");
    await form.locator("[data-set-aside-save]").click();

    await expect(plan.locator(`[data-roadmap-item="${id}"]`)).toHaveCount(0);
    await expect(plan).toHaveAttribute("data-roadmap-set-aside", "1");
    const after = await columns();
    expect(sum(after)).toBe(sum(before) - 1);
    underHalf(after);
    expect(setAsides.calls[0]!.body).toMatchObject({ p_check_key: "command_center_queue", p_entity_key: key });

    // The CSV lists every visible item: four provenance rows, the header, one line per item.
    const download = page.waitForEvent("download");
    await plan.locator('[data-table-download="roadmap-plan"]').click();
    const file = await (await download).path();
    const text = readFileSync(file, "utf8");
    writeFileSync(info.outputPath(`${client.name.toLowerCase()}-plan.csv`), text);
    writeFileSync(
      info.outputPath(`${client.name.toLowerCase()}-screen-ids.json`),
      JSON.stringify(await plan.locator("[data-roadmap-item]").evaluateAll((els) => els.map((el) => el.getAttribute("data-roadmap-item")))),
    );
    const csv = text.trim().split("\n");
    expect(csv[4]).toBe("Phase,#,What to do,Owner,Finding,Status,Action,Evidence,Evidence link,Cited pages");
    const rows = csv.slice(5).filter((line) => /^"?Days /.test(line));
    expect(rows.length).toBe(sum(after));
    info.annotations.push({ type: "evidence", description: `${client.name} before ${JSON.stringify(before)} after ${JSON.stringify(after)} csv ${rows.length}` });
    console.log(`[evidence] ${client.name} before ${JSON.stringify(before)} after ${JSON.stringify(after)} csv ${rows.length}`);

    // Restore from the history: the item and the counts come back.
    const history = plan.locator('[data-set-aside-history="command_center_queue"]');
    await history.locator("summary").click();
    await history.locator(`[data-set-aside-reopen="${key}"]`).click();
    await history.locator("[data-reopen-form] [data-set-aside-name]").fill("Test Person");
    await history.locator("[data-reopen-save]").click();
    await expect(plan.locator(`[data-roadmap-item="${id}"]`)).toHaveCount(1);
    await expect(plan).toHaveAttribute("data-roadmap-set-aside", "0");
    expect(await columns()).toEqual(before);
  });
}
