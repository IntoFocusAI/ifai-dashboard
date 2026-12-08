"use client";

import { useEffect, useMemo, useState } from "react";
import type { AmazonSpecRowsRead } from "@/components/v3/live/FenderSpecPanel";
import { loadAmazonFieldLists, type AmazonFieldListsRead } from "@/lib/findability/amazon-field-lists";
import type { AmazonProductTypesRead } from "@/lib/findability/amazon-product-types";
import { requiredFieldSummary, type RequiredFieldSummary } from "@/lib/findability/required-field-coverage";

export type RequiredFieldRead =
  | { phase: "loading" }
  /** The spec rows, the product types, or the lists did not load: required-field figures read Not available*. */
  | { phase: "unavailable" }
  | { phase: "ready"; summary: RequiredFieldSummary };

/**
 * The D-05 judgment of every Amazon Specs row against its product type's required field list
 * (public.amazon_required_fields), read once for the tab's required-field line, top missing fields,
 * and listings table.
 */
export function useRequiredFieldSummary(read: AmazonSpecRowsRead, productTypes: AmazonProductTypesRead): RequiredFieldRead {
  const [lists, setLists] = useState<AmazonFieldListsRead>({ phase: "loading" });
  useEffect(() => {
    let cancelled = false;
    void loadAmazonFieldLists().then((result) => {
      if (!cancelled) setLists(result);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return useMemo<RequiredFieldRead>(() => {
    if (read.phase === "loading" || productTypes.phase === "loading" || lists.phase === "loading") return { phase: "loading" };
    if (read.phase === "error" || productTypes.phase === "unavailable" || lists.phase === "unavailable") return { phase: "unavailable" };
    return { phase: "ready", summary: requiredFieldSummary(read.rows, { lists: lists.lists, productTypes: productTypes.types }) };
  }, [read, productTypes, lists]);
}
