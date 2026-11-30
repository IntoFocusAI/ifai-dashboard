"use client";

import { Fragment, useState } from "react";
import { FigureTip, PartialFigureMark } from "@/components/v3/live/FigureTip";
import { ResizableTable, type RetailColumn } from "@/components/v3/live/ResizableTable";
import type { AmazonSpecsMismatch } from "@/components/v3/live/useAmazonSpecsMismatch";
import { useClientTableSort } from "@/components/v3/live/useClientTableSort";
import { READ_NOT_AVAILABLE } from "@/lib/fender-canvas/canvas-reads";
import { formatInt } from "@/lib/fender-canvas/format";
import { amazonHref } from "@/lib/fender-canvas/stock-loss";
import type { SortInput } from "@/lib/fender-canvas/table-sort";
import {
  mismatchCatalogPartial,
  mismatchCountLabel,
  mismatchFindingTip,
  mismatchJudgedLabel,
  mismatchLevelLabel,
  mismatchLevelTip,
  mismatchNotJudgedTip,
  mismatchWrongLabel,
} from "@/lib/findability/category-mismatch-copy";
import type { CategoryMismatch } from "@/lib/findability/category-mismatch";

const PAGE = 20;

const COLUMNS: RetailColumn[] = [
  { id: "listing", name: "Listing", label: "Listing", width: 280, minWidth: 180, sort: "text" },
  { id: "level", name: "Level", label: "Level", width: 150, minWidth: 120, sort: "text" },
  { id: "filed", name: "Filed as", label: "Filed as", width: 220, minWidth: 150, sort: "text" },
  { id: "likely", name: "Likely right type", label: "Likely right type", width: 220, minWidth: 150, sort: "text" },
  { id: "why", name: "Why", label: "Why", width: 360, minWidth: 220, sort: "text" },
  { id: "judged", name: "Required fields", label: "Required fields", width: 170, minWidth: 130, sort: "text" },
];

type Row = CategoryMismatch & { judged: string };

function sortValue(row: Row, columnId: string): SortInput {
  if (columnId === "listing") return `${row.asin} ${row.title}`;
  if (columnId === "level") return mismatchLevelLabel(row);
  if (columnId === "filed") return `${row.currentType ?? ""} ${row.currentCategory ?? ""}`;
  if (columnId === "likely") return `${row.likelyType} ${row.kind.label}`;
  if (columnId === "why") return row.why;
  if (columnId === "judged") return row.judged;
  return null;
}

function rowKey(row: Row): string {
  return row.asin;
}

/** Long Amazon type names (INSTRUMENT_PARTS_AND_ACCESSORIES) wrap inside their column. */
const TYPE_CHIP = { display: "inline-block", maxWidth: "100%", whiteSpace: "normal", overflowWrap: "anywhere" } as const;

function TypeChip({ type, wrong }: { type: string | null; wrong: boolean }) {
  if (!type) return null;
  return (
    <span className="asin-chip" style={TYPE_CHIP} data-mismatch-wrong={wrong ? "" : undefined}>
      {type}
    </span>
  );
}

function Evidence({ row }: { row: Row }) {
  const listing = amazonHref(row.asin);
  return (
    <>
      {row.why}
      <br />
      {listing ? (
        <a className="listing-link" href={listing} target="_blank" rel="noopener noreferrer" data-mismatch-evidence="listing">
          Amazon listing
        </a>
      ) : null}
      {row.brandSiteUrl ? (
        <>
          {" · "}
          <a
            className="listing-link"
            href={row.brandSiteUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-mismatch-evidence="brand-site"
          >
            Brand-site page
          </a>
        </>
      ) : null}
    </>
  );
}

/** The listings table's missing-fields cell for a flagged listing that is not judged (D-12). */
export function MismatchNotJudgedCell({ flag }: { flag: CategoryMismatch }) {
  return (
    <FigureTip title="Judged once refiled" desc={mismatchNotJudgedTip([flag])} testId="amazon-specs-mismatch-cell">
      {READ_NOT_AVAILABLE}
    </FigureTip>
  );
}

/** Required fields for flagged listings whose likely right type has no approved list (D-12). */
export function MismatchNotJudgedLine({ notJudged }: { notJudged: ReadonlyMap<string, CategoryMismatch> }) {
  if (notJudged.size === 0) return null;
  const count = notJudged.size;
  return (
    <p className="findability-last-checked" data-amazon-specs-required-list="mismatch" data-mismatch-not-judged={count}>
      {`Required fields for ${formatInt(count)} ${count === 1 ? "listing" : "listings"} filed under the wrong type or category: `}
      <FigureTip title="Judged once refiled" desc={mismatchNotJudgedTip([...notJudged.values()])} testId="amazon-specs-mismatch-not-judged">
        {READ_NOT_AVAILABLE}
      </FigureTip>
      .
    </p>
  );
}

function Pager({ page, total, onPage }: { page: number; total: number; onPage: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / PAGE));
  if (pages <= 1) return null;
  return (
    <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
      <button type="button" className="segmented-btn" disabled={page <= 0} onClick={() => onPage(page - 1)}>
        Previous
      </button>
      <span style={{ fontSize: 11 }}>
        {page + 1} / {pages}
      </span>
      <button type="button" className="segmented-btn" disabled={page + 1 >= pages} onClick={() => onPage(page + 1)}>
        Next
      </button>
    </div>
  );
}

const NO_ROWS: Row[] = [];

/**
 * D-12 finding on Amazon Specs: listings whose Amazon product type or category does not match what
 * the product is, with the current type, the likely right type, and why. Hidden for a client with
 * no rule file or while the reads load.
 */
export function AmazonSpecsMismatchFinding({ mismatch }: { mismatch: AmazonSpecsMismatch }) {
  const [page, setPage] = useState(0);
  const { read, judgement } = mismatch;
  const rows: Row[] =
    read && judgement
      ? read.flags.map((flag) => ({ ...flag, judged: mismatchJudgedLabel(flag, judgement) }))
      : NO_ROWS;
  const sorted = useClientTableSort(rows, COLUMNS, sortValue, rowKey);
  if (!read || !judgement) return null;
  const shown = Math.min(page, Math.max(0, Math.ceil(sorted.rows.length / PAGE) - 1));
  const slice = sorted.rows.slice(shown * PAGE, shown * PAGE + PAGE);
  const likely = read.flags.filter((flag) => flag.level === "likely").length;

  return (
    <div className="content-box" style={{ marginTop: 12 }} id="amazon-specs-category-mismatch" data-amazon-specs-mismatch="">
      <div className="content-box-title">
        <FigureTip title="Filed under the wrong type or category" desc={mismatchFindingTip(read)} testId="amazon-specs-mismatch">
          <span>Filed under the wrong type or category</span>
        </FigureTip>
        <span
          className="tag-badge tag-neutral"
          data-mismatch-count={read.flags.length}
          data-mismatch-likely={likely}
          data-mismatch-listings={read.listings}
        >
          <PartialFigureMark partial={mismatchCatalogPartial(read)} testId="amazon-specs-mismatch-partial">
            {mismatchCountLabel(read.flags, read.listings)}
          </PartialFigureMark>
        </span>
      </div>
      <ResizableTable
        tableId="amazon-specs-mismatch"
        columns={COLUMNS}
        fillColumnId="why"
        wrapColumnIds={["listing", "level", "filed", "likely", "judged"]}
        freezeHeader
        maxHeight={520}
        sort={sorted.sort}
        controls={sorted.controls}
        onSort={(columnId) => {
          setPage(0);
          sorted.onSort(columnId);
        }}
      >
        <tbody>
          {slice.length === 0 ? (
            <tr>
              <td colSpan={COLUMNS.length}>Every listing is filed under a type and category that match the product.</td>
            </tr>
          ) : (
            slice.map((row) => (
              <Fragment key={row.asin}>
                <tr
                  data-mismatch-asin={row.asin}
                  data-mismatch-source={row.source}
                  data-mismatch-wrong={row.wrong}
                  data-mismatch-level={row.level}
                >
                  <td>
                    <span className="asin-chip">{row.asin}</span>
                    <br />
                    {row.title}
                  </td>
                  <td>
                    <FigureTip title={mismatchLevelLabel(row)} desc={mismatchLevelTip(row)} testId="amazon-specs-mismatch-level">
                      <span data-mismatch-level-label="">{mismatchLevelLabel(row)}</span>
                    </FigureTip>
                  </td>
                  <td>
                    <TypeChip type={row.currentType} wrong={row.wrong !== "category"} />
                    {row.currentCategory ? (
                      <>
                        <br />
                        {row.currentCategory}
                      </>
                    ) : null}
                    <br />
                    <span data-mismatch-wrong-label="">{mismatchWrongLabel(row)}</span>
                  </td>
                  <td>
                    <TypeChip type={row.likelyType} wrong={false} />
                    <br />
                    {row.kind.label}
                  </td>
                  <td>
                    <Evidence row={row} />
                  </td>
                  <td data-mismatch-judged={
                      judgement.notJudged.has(row.asin) ? "not-available" : row.level === "likely" ? row.likelyType : "as-filed"
                    }>
                    {judgement.notJudged.has(row.asin) ? (
                      <MismatchNotJudgedCell flag={row} />
                    ) : (
                      row.judged
                    )}
                  </td>
                </tr>
              </Fragment>
            ))
          )}
        </tbody>
      </ResizableTable>
      <Pager page={shown} total={sorted.rows.length} onPage={setPage} />
    </div>
  );
}
