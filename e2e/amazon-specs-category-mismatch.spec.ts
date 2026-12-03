import { expect, test, type Page } from "@playwright/test";
import { Canvas } from "./fixtures";
import { mockCanvasRead, SPEC_ROWS } from "./spec-read-mock";

async function openAmazonSpecs(page: Page) {
  const canvas = new Canvas(page);
  await canvas.open();
  await expect(async () => {
    await page.locator(".graph-node").filter({ hasText: /AI\s*Readiness/i }).click({ force: true });
    await expect(page.locator(".ifai-canvas.column-layout")).toHaveCount(1, { timeout: 2000 });
  }).toPass({ timeout: 20_000 });
  await expect(canvas.panel).toBeVisible();
  await canvas.openTab("Amazon Specs");
}

function fulfill(rows: unknown[]) {
  return {
    status: 200,
    contentType: "application/json",
    headers: {
      "content-range": rows.length ? `0-${rows.length - 1}/${rows.length}` : "*/0",
      "access-control-allow-origin": "*",
      "access-control-expose-headers": "content-range",
    },
    body: JSON.stringify(rows),
  };
}

const TITLES = [
  "Fender American Channel Bound Telecaster Neck, Modern C",
  "Fender Thinline Electric Guitar - Surf Green",
  "Fender Player II Stratocaster, Black",
  "Fender Spaghetti Logo T-Shirt, Olympic White, XL",
  "Squier Classic Vibe 60s Precision Bass Guitar, 3-Color Sunburst",
];
const TYPES = ["GUITARS", "INSTRUMENT_PARTS_AND_ACCESSORIES", "GUITARS", "SHIRT", "STRINGED_INSTRUMENTS"];

/** The four mock rows plus a copy under a new ASIN for the bass. */
const BASE_ROWS = [...SPEC_ROWS.slice(0, 4), { ...(SPEC_ROWS[3] as Record<string, unknown>), asin: "B00BASS001" }];

function asinOf(index: number): string {
  return String((BASE_ROWS[index] as Record<string, unknown>).asin);
}

test("Amazon Specs flags Potentially Miscategorized listings and judges them as filed (D-12)", async ({
  page,
}) => {
  await mockCanvasRead(page);
  const rows = BASE_ROWS.map((row, index) => ({
    ...row,
    title: TITLES[index],
    category: "Solid Body",
    amazon_checked: true,
    amazon_missing_fields: "back_material;body_material",
    amazon_spec_values: { color: "Black" },
  }));
  const types = rows.map((_row, index) => ({ asin: asinOf(index), product_type: TYPES[index] }));
  const catalog = [
    {
      asin: asinOf(0),
      catalog_category: "Necks",
      catalog_group: "Guitar and Bass Parts",
      catalog_ref: "0990215921",
      catalog_name: "American Channel Bound Telecaster Neck",
    },
  ];
  await page.route("**/rest/v1/canvas_spec_readiness**", (route) => route.fulfill(fulfill(rows)));
  await page.route("**/rest/v1/canvas_amazon_product_types**", (route) => route.fulfill(fulfill(types)));
  await page.route("**/rest/v1/canvas_listing_catalog_category**", (route) => route.fulfill(fulfill(catalog)));
  await openAmazonSpecs(page);

  const finding = page.locator("[data-amazon-specs-mismatch]");
  await expect(finding.locator(".content-box-title [data-figure-tip='amazon-specs-mismatch']")).toHaveText("Potentially Miscategorized");
  await expect(finding.locator("[data-mismatch-count]")).toHaveText("3 likely, 1 possible of 5 listings");
  const neck = finding.locator(`[data-mismatch-asin='${asinOf(0)}']`);
  await expect(neck).toHaveAttribute("data-mismatch-source", "catalog");
  await expect(neck).toContainText("GUITARS");
  await expect(neck).toContainText("INSTRUMENT_PARTS_AND_ACCESSORIES");
  await expect(neck).toContainText("The dealer catalog lists it under Necks (0990215921)");
  await expect(neck.locator("[data-mismatch-evidence='listing']")).toHaveAttribute("href", /amazon\.com\/dp\//);
  const guitar = finding.locator(`[data-mismatch-asin='${asinOf(1)}']`);
  await expect(guitar).toHaveAttribute("data-mismatch-level", "likely");
  await expect(finding.locator(`[data-mismatch-asin='${asinOf(3)}']`)).toHaveAttribute("data-mismatch-wrong", "category");
  await expect(neck).toHaveAttribute("data-mismatch-level", "likely");
  await expect(neck.locator("[data-mismatch-level-label]")).toHaveText("Likely miscategorized");
  // A bass filed as STRINGED_INSTRUMENTS fits better as GUITARS: listed as a maybe.
  const bass = finding.locator(`[data-mismatch-asin='${asinOf(4)}']`);
  await expect(bass).toHaveAttribute("data-mismatch-level", "possible");
  await expect(bass.locator("[data-mismatch-level-label]")).toHaveText("Possibly miscategorized");
  await expect(page.locator("[data-table-toolbar='amazon-specs-mismatch']")).toContainText("4 of 4 rows");

  await expect(finding.locator("thead")).not.toContainText("Required fields");

  // Brian Magazu, 30 Nov 2026: flagged listings stay judged on the list for the type they are
  // filed under. The neck filed as GUITARS counts on the guitars list with the Stratocaster; the
  // guitar filed as a part does not, and no listing reads Not available* for being flagged.
  await expect(page.locator("[data-amazon-specs-required-list='product-type']")).toContainText("guitars (2 listings)");
  await expect(page.locator("[data-amazon-specs-required-list='mismatch']")).toHaveCount(0);
  const table = page.locator("#spec-readiness-by-asin");
  await expect(table.locator("[data-figure-tip='amazon-specs-mismatch-cell']")).toHaveCount(0);
});
