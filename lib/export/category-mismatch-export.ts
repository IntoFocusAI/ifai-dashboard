import { loadDashboardAsOf } from "@/lib/export/as-of";
import type { SourceRead } from "@/lib/export/types";
import { amazonFieldList } from "@/lib/findability/amazon-field-lists";
import { judgeFlaggedListings } from "@/lib/findability/category-mismatch";
import { mismatchCountLabel, mismatchJudgedLabel, mismatchLevelLabel, mismatchWrongLabel } from "@/lib/findability/category-mismatch-copy";
import { loadMismatchRead } from "@/lib/findability/listing-catalog-category";

const FAILED = "The Amazon Specs wrong-type read could not be loaded.";

/** Amazon Specs: listings filed under the wrong type or category (D-12), with their evidence. */
export async function loadCategoryMismatchSource(): Promise<SourceRead> {
  try {
    const [read, asOf] = await Promise.all([loadMismatchRead(), loadDashboardAsOf()]);
    if (read === "error" || read == null) return { ok: false, message: FAILED };
    const types = new Map(read.flags.map((flag) => [flag.asin, flag.currentType ?? ""]));
    const judgement = judgeFlaggedListings(read.flags, types, (type) => amazonFieldList(type) != null);
    return {
      ok: true,
      source: {
        table: "amazon-specs-mismatch",
        header: [
          "ASIN",
          "Title",
          "Level",
          "Filed as type",
          "Filed in category",
          "What is wrong",
          "Likely right type",
          "Kind",
          "Why",
          "Evidence source",
          "Catalog row",
          "Brand-site page",
          "Required fields",
        ],
        rows: read.flags.map((flag) => ({
          key: flag.asin,
          cells: [
            flag.asin,
            flag.title,
            mismatchLevelLabel(flag),
            flag.currentType ?? "",
            flag.currentCategory ?? "",
            mismatchWrongLabel(flag),
            flag.likelyType,
            flag.kind.label,
            flag.why,
            flag.source === "catalog" ? `Brand ${read.rules.catalog_name}` : "Listing title",
            flag.catalog ? [flag.catalog.catalog_ref, flag.catalog.catalog_name].filter(Boolean).join(" ") : "",
            flag.brandSiteUrl ?? "",
            mismatchJudgedLabel(flag, judgement),
          ],
        })),
        filter: "Listings filed under the wrong Amazon product type or category.",
        sort: "Spec read order.",
        population: `${mismatchCountLabel(read.flags, read.listings)} (Amazon spec listings).`,
        asOf: asOf.asOf,
      },
    };
  } catch {
    return { ok: false, message: FAILED };
  }
}
