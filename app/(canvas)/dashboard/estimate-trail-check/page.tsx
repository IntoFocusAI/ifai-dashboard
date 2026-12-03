import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HIGH_CONFIDENCE_RESULT, LOW_CONFIDENCE_RESULT } from "@/e2e/estimate-trail-fixtures";
import { EstimateTrailCheck } from "./EstimateTrailCheck";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Estimate trail check · IntoFocus",
  robots: { index: false, follow: false },
};

/**
 * Test-only (chunk E2): renders the estimate trail drawer on its two fixtures for the e2e suite
 * and its screenshots, until chunks E3 and E4 put the drawer behind live dollar figures. Only
 * under the e2e auth bypass on a dev server; a production build answers 404.
 */
export default function EstimateTrailCheckPage() {
  if (process.env.E2E_AUTH_BYPASS !== "1" || process.env.NODE_ENV === "production") notFound();
  return <EstimateTrailCheck high={HIGH_CONFIDENCE_RESULT} low={LOW_CONFIDENCE_RESULT} />;
}
