"use client";

import { useEffect, useMemo, useState } from "react";
import type { AmazonSpecRowsRead } from "@/components/v3/live/FenderSpecPanel";
import { activeClientKey } from "@/lib/client/active-client";
import { loadAmazonProductTypes, type AmazonProductTypesRead } from "@/lib/findability/amazon-product-types";
import { amazonFieldList } from "@/lib/findability/amazon-field-lists";
import { judgeFlaggedListings, type MismatchJudgement } from "@/lib/findability/category-mismatch";
import {
  loadCatalogCategories,
  mismatchReadFor,
  type CatalogCategoryRead,
  type MismatchRead,
} from "@/lib/findability/listing-catalog-category";

export type AmazonSpecsMismatch = {
  /** Amazon product type per ASIN, read once for the required-field lines and the finding. */
  productTypes: AmazonProductTypesRead;
  /** Null while loading, or when the client has no rules or no product types. */
  read: MismatchRead | null;
  /** Null until read; flagged listings judged by their likely right type or Not available*. */
  judgement: MismatchJudgement | null;
  /** True until the catalog read settles, so the required-field lines do not redraw. */
  pending: boolean;
};

function hasList(productType: string): boolean {
  return amazonFieldList(productType) != null;
}

/** The D-12 category mismatch for the Amazon Specs rows on screen. */
export function useAmazonSpecsMismatch(specRows: AmazonSpecRowsRead): AmazonSpecsMismatch {
  const [productTypes, setProductTypes] = useState<AmazonProductTypesRead>({ phase: "loading" });
  const [catalog, setCatalog] = useState<CatalogCategoryRead | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadAmazonProductTypes().then((result) => {
      if (!cancelled) setProductTypes(result);
    });
    void loadCatalogCategories().then((result) => {
      if (!cancelled) setCatalog(result);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const rows = specRows.phase === "ready" ? specRows.rows : null;
  const read = useMemo(
    () => (rows && catalog ? mismatchReadFor(activeClientKey(), rows, productTypes, catalog) : null),
    [rows, productTypes, catalog],
  );
  const judgement = useMemo(
    () =>
      read && productTypes.phase === "ready" ? judgeFlaggedListings(read.flags, productTypes.types, hasList) : null,
    [read, productTypes],
  );
  return { productTypes, read, judgement, pending: catalog == null };
}
