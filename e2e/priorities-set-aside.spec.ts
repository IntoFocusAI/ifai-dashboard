import { writeFileSync } from "node:fs";
import { expect, test } from "./fixtures";
import { LIVE_READ_TIMEOUT } from "./figure-first-page";

/* Brian, 30 Nov 2026: every to-do can be set aside or marked done. The set-aside endpoints are the
   in-memory mock (no live row is written) and, like the database check, it rejects an entity key
   outside ^[a-z0-9-]{2,60}$. For each client, three items that are not Buy Box or MAP are set aside,
   marked done and reopened, and the key each request carried is recorded. */

const CLIENTS = [
  { name: "Fender", query: "" },
  { name: "Ledlenser", query: "client=ledlenser" },
];
const KEPT = new Set(["buybox-suppression", "map-leakage"]);
const KEY = /^[a-z0-9-]{2,60}$/;

for (const client of CLIENTS) {
  test(`${client.name}: Priorities items other than Buy Box can be set aside, marked done and reopened`, async ({ page, setAsides }, info) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(`/dashboard${client.query ? `?${client.query}` : ""}`);
    await page.locator(".hdr-btn", { hasText: "Priorities" }).click();
    const panel = page.locator(".command-center");
    await expect(panel).toBeVisible({ timeout: LIVE_READ_TIMEOUT });
    await expect(panel.locator(".cc-item").first()).toBeVisible({ timeout: LIVE_READ_TIMEOUT });
    await expect(page.locator(".cc-skeleton, [data-cc-loading]")).toHaveCount(0, { timeout: LIVE_READ_TIMEOUT });

    const ids = (await panel.locator("[data-cc-set-aside]").evaluateAll((els) => els.map((el) => el.getAttribute("data-cc-set-aside") ?? "")))
      .filter((id) => !KEPT.has(id));
    expect(ids.length, `${client.name} items other than Buy Box and MAP: ${ids.join(", ")}`).toBeGreaterThanOrEqual(3);
    const [asideId, doneId, thirdId] = ids as [string, string, string];

    const item = (id: string) => panel.locator(".cc-item", { has: page.locator(`[data-cc-set-aside="${id}"]`) });
    const before = await panel.locator(".cc-item").count();

    // Set aside.
    await item(asideId).locator("[data-cc-set-aside]").click();
    let form = item(asideId).locator("[data-set-aside-form]");
    await form.locator("[data-set-aside-reason]").selectOption({ index: 1 });
    await form.locator("[data-set-aside-name]").fill("Test Person");
    await form.locator("[data-set-aside-save]").click();
    await expect(item(asideId)).toHaveCount(0);

    // Done.
    await item(doneId).locator("[data-cc-done]").click();
    const done = item(doneId).locator("[data-done-form]");
    await done.locator("[data-set-aside-name]").fill("Test Person");
    await done.locator("[data-done-save]").click();
    await expect(item(doneId)).toHaveCount(0);

    // A third item, set aside.
    await item(thirdId).locator("[data-cc-set-aside]").click();
    form = item(thirdId).locator("[data-set-aside-form]");
    await form.locator("[data-set-aside-reason]").selectOption({ index: 1 });
    await form.locator("[data-set-aside-name]").fill("Test Person");
    await form.locator("[data-set-aside-save]").click();
    await expect(item(thirdId)).toHaveCount(0);
    await expect(panel.locator(".cc-item")).toHaveCount(before - 3);

    // Reopen the first.
    await panel.locator("[data-cc-set-aside-history] summary").click();
    await panel.locator(`[data-cc-reopen="${asideId}"]`).click();
    await panel.locator("[data-reopen-form] [data-set-aside-name]").fill("Test Person");
    await panel.locator("[data-reopen-save]").click();
    await expect(item(asideId)).toHaveCount(1);
    await expect(panel.locator(".cc-item")).toHaveCount(before - 2);

    const writes = setAsides.calls.filter((call) => call.fn === "set_aside_issue" || call.fn === "mark_issue_done");
    expect(writes.length).toBe(3);
    // Worker 35.3: each Done also saves the estimate the item showed, under the same key.
    const doneKey = String(writes[1]!.body.p_entity_key);
    await expect
      .poll(() => setAsides.calls.filter((call) => call.fn === "save_done_estimate_snapshot").map((call) => String(call.body.p_entity_key)))
      .toEqual([doneKey]);
    for (const call of writes) expect(String(call.body.p_entity_key), `${call.fn} key`).toMatch(KEY);
    const lines = [asideId, doneId, thirdId].map((id, index) => `${client.name} ${id} -> ${String(writes[index]!.body.p_entity_key)} (${writes[index]!.fn})`);
    writeFileSync(info.outputPath(`${client.name.toLowerCase()}-keys.txt`), lines.join("\n"));
    console.log(`[evidence] ${lines.join(" | ")}`);
  });
}
