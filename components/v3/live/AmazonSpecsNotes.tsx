"use client";

import { useId, useState } from "react";
import { AmazonSpecsLastChecked } from "@/components/v3/live/AmazonSpecsLastChecked";
import { AmazonSpecsRequiredFields } from "@/components/v3/live/AmazonSpecsRequiredFields";
import { MissingFieldList, type AmazonSpecRowsRead } from "@/components/v3/live/FenderSpecPanel";
import type { RequiredFieldRead } from "@/components/v3/live/useRequiredFieldSummary";
import type { CanvasReadFailure, CanvasSpecMissingRow } from "@/lib/fender-canvas/types";

const REQUIRED_LABEL = "Required fields by Amazon product type";

/**
 * The Amazon Specs hero band's notes column (X-36 round 3b, Brian Magazu 8 Dec 2026). Top missing
 * Amazon fields sits at the top, level with the hero cards; under it, Last checked and a short
 * label that opens the required-field lines for each Amazon product type (D-05). The lines keep
 * their figures, asterisks and Not available* once opened, and stay in the page while closed.
 */
export function AmazonSpecsNotes({
  specRows,
  required,
  missing,
  missingFailure,
}: {
  specRows: AmazonSpecRowsRead;
  required: RequiredFieldRead;
  missing: CanvasSpecMissingRow[];
  missingFailure: CanvasReadFailure | null;
}) {
  const [open, setOpen] = useState(false);
  const detailId = useId();
  return (
    <>
      <MissingFieldList
        missing={missing}
        specChecked={required.phase === "ready" ? required.summary.judged : null}
        missingFailure={missingFailure}
      />
      <div className="amazon-specs-meta" data-amazon-specs-meta="">
        <AmazonSpecsLastChecked read={specRows} />
        {required.phase === "loading" ? null : (
          <button
            type="button"
            className="amazon-specs-required-toggle"
            aria-expanded={open}
            aria-controls={detailId}
            data-amazon-specs-required-toggle=""
            onClick={() => setOpen((value) => !value)}
          >
            {REQUIRED_LABEL}
            <svg className="retail-explore-chevron" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
              <path
                d="M2.2 4.2 6 8l3.8-3.8"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        )}
      </div>
      <div id={detailId} hidden={!open} data-amazon-specs-required-detail="">
        <AmazonSpecsRequiredFields required={required} />
      </div>
    </>
  );
}
