"use client";

import "@/components/v3/live/page-found.css";
import type { RequiredFieldRead } from "@/components/v3/live/useRequiredFieldSummary";
import { FigureTip, PartialFigureMark } from "@/components/v3/live/FigureTip";
import { READ_NOT_AVAILABLE } from "@/lib/fender-canvas/canvas-reads";
import { formatInt } from "@/lib/fender-canvas/format";
import {
  noListTooltip,
  productTypeCoverageLabel,
  productTypeCoveragePartial,
  productTypeListingLabel,
  productTypeRequiredTooltip,
  requiredFieldsByProductType,
  type ProductTypeCoverage,
} from "@/lib/findability/product-type-required-fields";
import type { NoListGroup } from "@/lib/findability/required-field-coverage";

const LISTS_UNAVAILABLE_TIP =
  "The required field lists, the listings' Amazon product types, or the spec rows did not load, so no listing is judged against a list. No other list is used.";

function ProductTypeTerm({ coverage }: { coverage: ProductTypeCoverage }) {
  const desc = productTypeRequiredTooltip(coverage);
  const title = `Required fields for ${coverage.list.label}`;
  return (
    <span data-amazon-specs-product-type={coverage.list.productType}>
      <span
        className="ifai-term"
        data-ifai-tooltip-title={title}
        data-ifai-tooltip-desc={desc}
        tabIndex={0}
        aria-label={`${title}: ${desc}`}
        data-amazon-specs-required-fields={coverage.list.fields.map((field) => field.field).join(";")}
      >
        {productTypeListingLabel(coverage)}
      </span>
      {", "}
      <PartialFigureMark partial={productTypeCoveragePartial(coverage)} testId="amazon-specs-not-yet-read">
        <span data-amazon-specs-coverage={`${coverage.complete}/${coverage.judged}`}>{productTypeCoverageLabel(coverage)}</span>
      </PartialFigureMark>
    </span>
  );
}

/** Listings of a product type with no list: Not available*, no fallback list. */
function NoListLine({ groups }: { groups: readonly NoListGroup[] }) {
  if (groups.length === 0) return null;
  const names = groups
    .map((group) => `${group.label} (${formatInt(group.listings)} ${group.listings === 1 ? "listing" : "listings"})`)
    .join("; ");
  return (
    <p
      className="findability-last-checked"
      data-amazon-specs-required-list="no-list"
      data-amazon-specs-no-list-types={groups.map((group) => group.productType ?? "none").join(";")}
    >
      {`Required fields for ${names}: `}
      <FigureTip title="No required field list" desc={noListTooltip(groups)} testId="amazon-specs-no-list">
        {READ_NOT_AVAILABLE}
      </FigureTip>
      .
    </p>
  );
}

/**
 * Names the required fields Amazon Specs judges (D-05, decision 221): the list for each listing's
 * Amazon product type, from public.amazon_required_fields, with how many judged listings fill every
 * field. Listings whose product type has no list read Not available*. Listings flagged Potentially
 * Miscategorized (D-12) stay judged on the list for the type they are filed under, as Amazon judges them.
 */
export function AmazonSpecsRequiredFields({ required }: { required: RequiredFieldRead }) {
  if (required.phase === "loading") return null;
  if (required.phase === "unavailable") {
    return (
      <p className="findability-last-checked" data-amazon-specs-required-list="unavailable">
        {"Required fields by Amazon product type: "}
        <FigureTip title="Required fields not read" desc={LISTS_UNAVAILABLE_TIP} testId="amazon-specs-required-unavailable">
          {READ_NOT_AVAILABLE}
        </FigureTip>
        .
      </p>
    );
  }
  const split = requiredFieldsByProductType(required.summary);
  return (
    <>
      {split.coverage.length > 0 ? (
        <p
          className="findability-last-checked"
          data-amazon-specs-required-list="product-type"
          data-amazon-specs-product-types={split.coverage.length}
        >
          {"Required fields by Amazon product type: "}
          {split.coverage.map((coverage, index) => (
            <span key={coverage.list.productType}>
              {index > 0 ? "; " : null}
              <ProductTypeTerm coverage={coverage} />
            </span>
          ))}
          .
        </p>
      ) : null}
      <NoListLine groups={split.noList} />
    </>
  );
}
