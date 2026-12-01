import type { ReactNode } from "react";
import "@/components/v3/live/loading-mark.css";
import { isPendingFigure } from "@/lib/pending-figure";

/** The loading ring alone, sized by the font it sits in. The same ring as `LoadingMark` and the map's `HeroLoadingMark`. */
export function PendingRing({ label = "Loading" }: { label?: string }) {
  return (
    <span className="pending-figure" role="status" aria-label={label} data-loading-mark="" data-pending-figure="">
      <span className="loading-mark-spinner" aria-hidden="true" />
    </span>
  );
}

/**
 * The one way to show a figure that can still be loading. A pending value (see `isPendingFigure`)
 * becomes the loading ring; any other value shows as given. Labels around the figure stay as they are.
 * Pass `children` to draw something other than the value for a settled reading.
 */
export function PendingFigure({ value, children }: { value: unknown; children?: ReactNode }) {
  if (isPendingFigure(value)) return <PendingRing />;
  return <>{children ?? (value as ReactNode)}</>;
}
