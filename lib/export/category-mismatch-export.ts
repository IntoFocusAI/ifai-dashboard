import { specRowsQuery } from "@/lib/canvasData";
import { loadDashboardAsOf } from "@/lib/export/as-of";
import type { SourceRead } from "@/lib/export/types";
import { mismatchCountLabel, mismatchLevelLabel, mismatchWrongLabel } from "@/lib/findability/category-mismatch-copy";
import { loadMismatchRead } from "@/lib/findability/listing-catalog-category";

const FAILED = "The Amazon Specs wrong-type read could not be loaded.";

/** Amazon Specs: Potentially Miscategorized listings (D-12), with their evidence. */
export async function loadCategoryMismatchSource(): Promise<SourceRead> {
  try {
    const [read, asOf] = await Promise.all([loadMismatchRead((page, size) => specRowsQuery(page, size)), loadDashboardAsOf()]);
    if (read === "error" || read == null) return { ok: false, message: FAILED };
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
          "Catalog peers",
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
            flag.peers ? `${flag.peers.peerCount} of ${flag.peers.categoryCount} in ${flag.peers.category} filed as ${flag.peers.peerType}` : "",
          ],
        })),
        filter: "Potentially Miscategorized: listings Amazon files under a product type or category that belongs to a different kind of product.",
        sort: "Spec read order.",
        population: `${mismatchCountLabel(read.flags, read.listings)} (Amazon spec listings).`,
        asOf: asOf.asOf,
      },
    };
  } catch {
    return { ok: false, message: FAILED };
  }
}
