"use client";

import "@/components/v3/live/page-found.css";
import { useMemo, useState } from "react";
import type { AmazonSpecRowsRead } from "@/components/v3/live/FenderSpecPanel";
import type { AmazonSpecsMismatch } from "@/components/v3/live/useAmazonSpecsMismatch";
import { MismatchNotJudgedLine } from "@/components/v3/live/AmazonSpecsMismatchFinding";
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
  type NoListGroup,
  type ProductTypeCoverage,
} from "@/lib/findability/product-type-required-fields";
import {
  categoryListingLabel,
  categoryRequiredTooltip,
  REQUIRED_FIELDS_PER_CATEGORY,
  requiredSpecListsByCategory,
  type CategoryRequiredList,
} from "@/lib/findability/required-spec-fields";

/** Flagged listings the spec check read: the required-field lines judge checked listings only. */
function checkedOnly<T>(notJudged: ReadonlyMap<string, T>, rows: ReadonlyArray<{ asin: string; amazon_checked?: boolean | null }>) {
  const checked = new Map<string, T>();
  for (const row of rows) {
    const flag = row.amazon_checked === false ? undefined : notJudged.get(row.asin.trim());
    if (flag) checked.set(row.asin.trim(), flag);
  }
  return checked;
}

/** Categories named before the rest fold behind "N more categories". */
const SHOWN_CATEGORIES = 4;

function Term({
  title,
  desc,
  children,
  data,
}: {
  title: string;
  desc: string;
  children: string;
  data: Record<string, string>;
}) {
  return (
    <span
      className="ifai-term"
      data-ifai-tooltip-title={title}
      data-ifai-tooltip-desc={desc}
      tabIndex={0}
      aria-label={`${title}: ${desc}`}
      {...data}
    >
      {children}
    </span>
  );
}

function ProductTypeTerm({ coverage }: { coverage: ProductTypeCoverage }) {
  return (
    <span data-amazon-specs-product-type={coverage.list.productType}>
      <Term
        title={`Required fields for ${coverage.list.label}`}
        desc={productTypeRequiredTooltip(coverage)}
        data={{
          "data-amazon-specs-required-fields": coverage.list.fields.map((field) => field.field).join(";"),
          "data-amazon-specs-checked-fields": coverage.checked.map((field) => field.field).join(";"),
        }}
      >
        {productTypeListingLabel(coverage)}
      </Term>
      {", "}
      <PartialFigureMark partial={productTypeCoveragePartial(coverage)} testId="amazon-specs-unchecked-fields">
        <span data-amazon-specs-coverage={`${coverage.checked.length}/${coverage.list.fields.length}`}>
          {productTypeCoverageLabel(coverage)}
        </span>
      </PartialFigureMark>
    </span>
  );
}

/** Listings of a product type with no approved list yet: Not available*, no fallback list. */
function NoListLine({ groups }: { groups: NoListGroup[] }) {
  if (groups.length === 0) return null;
  const names = groups
    .map((group) => `${group.label} (${formatInt(group.listings)} ${group.listings === 1 ? "listing" : "listings"})`)
    .join("; ");
  return (
    <p
      className="findability-last-checked"
      data-amazon-specs-required-list="no-list"
      data-amazon-specs-no-list-types={groups.map((group) => group.productType).join(";")}
    >
      {`Required fields for ${names}: `}
      <FigureTip title="No approved field list" desc={noListTooltip(groups)} testId="amazon-specs-no-list">
        {READ_NOT_AVAILABLE}
      </FigureTip>
      .
    </p>
  );
}

function CategoryTerm({ list }: { list: CategoryRequiredList }) {
  return (
    <Term
      title={`${list.category} required fields`}
      desc={categoryRequiredTooltip(list)}
      data={{
        "data-amazon-specs-required-category": list.category,
        "data-amazon-specs-required-fields": list.fields.map((fill) => fill.field).join(";"),
      }}
    >
      {categoryListingLabel(list)}
    </Term>
  );
}

/** Listings whose Amazon product type has no list keep the top 10 by fill rate in their category. */
function CategoryFallback({ lists, others }: { lists: CategoryRequiredList[]; others: boolean }) {
  const [open, setOpen] = useState(false);
  if (lists.length === 0) return null;
  // One hidden category is named, not folded.
  const shown = open || lists.length <= SHOWN_CATEGORIES + 1 ? lists : lists.slice(0, SHOWN_CATEGORIES);
  const hidden = lists.length - shown.length;
  const rule = `top ${REQUIRED_FIELDS_PER_CATEGORY} by fill rate in ${lists.length === 1 ? "" : "each category. "}`;
  const lead = others ? `Other listings, required fields: ${rule}` : `Required fields: ${rule}`;

  return (
    <p
      className="findability-last-checked"
      data-amazon-specs-required-list="fill-rate"
      data-amazon-specs-required-categories={lists.length}
    >
      {lead}
      {shown.map((list, index) => (
        <span key={list.category}>
          {index > 0 ? "; " : null}
          <CategoryTerm list={list} />
        </span>
      ))}
      {hidden > 0 ? (
        <>
          {"; "}
          <button
            type="button"
            className="amazon-specs-required-more"
            data-amazon-specs-required-more=""
            onClick={() => setOpen(true)}
          >
            Show {formatInt(hidden)} more {hidden === 1 ? "category" : "categories"}
          </button>
        </>
      ) : null}
      .
    </p>
  );
}

/**
 * Names the required fields Amazon Specs judges (D-05): the list for each listing's Amazon product
 * type, with how many of those fields the spec check records. Listings whose product type has no
 * list, or every listing when the product types cannot be read, keep the top 10 by fill rate in
 * their category. Listings flagged as filed under the wrong type or category (D-12) are judged by
 * their likely right type, or read Not available* when that type has no list.
 */
export function AmazonSpecsRequiredFields({ read, mismatch }: { read: AmazonSpecRowsRead; mismatch: AmazonSpecsMismatch }) {
  const { productTypes, judgement, pending } = mismatch;
  const rows = read.phase === "ready" ? read.rows : null;
  const split = useMemo(() => {
    if (!rows || productTypes.phase === "loading" || pending) return null;
    if (productTypes.phase === "unavailable") return { coverage: [], noList: [], unlisted: rows };
    // D-12: a flagged listing is judged by its likely right type, or not at all until refiled.
    const judged = judgement ? rows.filter((row) => !judgement.notJudged.has(row.asin.trim())) : rows;
    return requiredFieldsByProductType(judged, judgement?.types ?? productTypes.types);
  }, [rows, productTypes, judgement, pending]);
  const fallback = useMemo(() => (split ? requiredSpecListsByCategory(split.unlisted) : []), [split]);
  if (!split) return null;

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
      {judgement && rows ? <MismatchNotJudgedLine notJudged={checkedOnly(judgement.notJudged, rows)} /> : null}
      <CategoryFallback lists={fallback} others={split.coverage.length > 0 || split.noList.length > 0} />
    </>
  );
}
