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
];
const TYPES = ["GUITARS", "INSTRUMENT_PARTS_AND_ACCESSORIES", "GUITARS", "SHIRT"];

function asinOf(index: number): string {
  return String((SPEC_ROWS[index] as Record<string, unknown>).asin);
}

test("Amazon Specs flags listings filed under the wrong type or category and leaves them out of the wrong list (D-12)", async ({
  page,
}) => {
  await mockCanvasRead(page);
  const rows = SPEC_ROWS.slice(0, 4).map((row, index) => ({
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
  await expect(finding.locator("[data-mismatch-count]")).toHaveText("3 of 4 listings");
  const neck = finding.locator(`[data-mismatch-asin='${asinOf(0)}']`);
  await expect(neck).toHaveAttribute("data-mismatch-source", "catalog");
  await expect(neck).toContainText("GUITARS");
  await expect(neck).toContainText("INSTRUMENT_PARTS_AND_ACCESSORIES");
  await expect(neck).toContainText("The dealer catalog lists it under Necks (0990215921)");
  await expect(neck.locator("[data-mismatch-evidence='listing']")).toHaveAttribute("href", /amazon\.com\/dp\//);
  await expect(neck.locator("[data-mismatch-judged]")).toHaveAttribute("data-mismatch-judged", "not-available");
  const guitar = finding.locator(`[data-mismatch-asin='${asinOf(1)}']`);
  await expect(guitar.locator("[data-mismatch-judged]")).toHaveAttribute("data-mismatch-judged", "GUITARS");
  await expect(finding.locator(`[data-mismatch-asin='${asinOf(3)}']`)).toHaveAttribute("data-mismatch-wrong", "category");
  await expect(page.locator("[data-table-toolbar='amazon-specs-mismatch']")).toContainText("3 of 3 rows");

  // Judged by the likely right type: the guitar filed as a part joins the guitars list; the neck
  // and the shirt leave every list and read Not available*.
  await expect(page.locator("[data-amazon-specs-required-list='product-type']")).toContainText("guitars (2 listings)");
  await expect(page.locator("[data-amazon-specs-required-list='mismatch']")).toContainText(
    "Required fields for 2 listings filed under the wrong type or category: Not available*",
  );
  await expect(page.locator("[data-amazon-specs-required-list='fill-rate']")).toHaveCount(0);
  const table = page.locator("#spec-readiness-by-asin");
  await expect(table.locator("[data-figure-tip='amazon-specs-mismatch-cell']")).toHaveCount(2);
});
