"use client";

import { AiReadinessLead } from "@/components/v3/live/AiReadinessLead";
import { AmazonSpecsMismatchFinding } from "@/components/v3/live/AmazonSpecsMismatchFinding";
import { AmazonSpecsNotes } from "@/components/v3/live/AmazonSpecsNotes";
import { FenderSpecPanel, useAmazonSpecRows } from "@/components/v3/live/FenderSpecPanel";
import { HeroBand } from "@/components/v3/live/HeroBand";
import { EstimateLineCard } from "@/components/v3/live/estimates/EstimateLineFigure";
import { useAmazonSpecsMismatch } from "@/components/v3/live/useAmazonSpecsMismatch";
import { useRequiredFieldSummary } from "@/components/v3/live/useRequiredFieldSummary";
import { readFailure } from "@/lib/fender-canvas/canvas-reads";
import { requiredMissingFieldRows } from "@/lib/findability/product-type-required-fields";
import type { CanvasBundle } from "@/lib/fender-canvas/types";

/**
 * Amazon Specs tab: the shared hero band (X-36). The content-sized completeness hero sits at the
 * top left; Top missing Amazon fields, Last checked, and the label that opens the required-field
 * lines fill the space beside it (AmazonSpecsNotes). The full-width Amazon listings table follows,
 * above the wrong-type finding (D-12), so the table starts above the fold (round 3b). One spec read
 * feeds the hero totals, Last checked, and the table.
 */
export function CatalogReadinessSpec({ bundle }: { bundle: CanvasBundle }) {
  const specRows = useAmazonSpecRows();
  const mismatch = useAmazonSpecsMismatch(specRows);
  const required = useRequiredFieldSummary(specRows, mismatch.productTypes);
  // D-05: top missing fields count against each listing's product type list, over judged listings.
  const missing = required.phase === "ready" ? requiredMissingFieldRows(required.summary) : [];
  const missingFailure =
    required.phase === "unavailable" ? readFailure("missing", "The required field lists or product types did not load.") : null;
  return (
    <div className="readiness-surface" data-amazon-specs="">
      <HeroBand
        equalHeights
        bandAttrs={{ "data-amazon-specs-band": "" }}
        heroesAttrs={{ "data-amazon-specs-hero-col": "" }}
        heroes={
          <>
            <AiReadinessLead bundle={bundle} specRows={specRows} />
            <EstimateLineCard lineId="missing_specs" />
          </>
        }
        notes={
          <AmazonSpecsNotes specRows={specRows} required={required} missing={missing} missingFailure={missingFailure} />
        }
      />
      <FenderSpecPanel catalogReadiness read={specRows} required={required} />
      <AmazonSpecsMismatchFinding mismatch={mismatch} />
    </div>
  );
}
