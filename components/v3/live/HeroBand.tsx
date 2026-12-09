import type { ReactNode } from "react";

/** Data attributes passed through to the band or its hero column ({"data-amazon-specs-band": ""}). */
type DataAttrs = { [key: `data-${string}`]: string };

/**
 * The hero band every panel tab uses (X-36, decision 110): hero cards line up from the top left at
 * their own width, and the notes fill the space beside them. When the space left is narrower than
 * the notes' floor (280px), the notes wrap below at full width. A band with no notes lets its hero
 * cards grow to fill the row. The rule lives in `.hero-band` (lib/canvas-sdk/canvas-sdk.css), the
 * same for every client. With `equalHeights` (X-36 round 3), every hero card on a row takes the
 * row's height, and a card's detail sentence wraps to the card's width instead of widening it
 * (`.hero-band-equal`).
 */
export function HeroBand({
  heroes,
  notes,
  bandAttrs,
  heroesAttrs,
  notesAttrs,
  equalHeights = false,
}: {
  heroes: ReactNode;
  notes?: ReactNode;
  bandAttrs?: DataAttrs;
  heroesAttrs?: DataAttrs;
  notesAttrs?: DataAttrs;
  equalHeights?: boolean;
}) {
  const className = ["hero-band", notes ? null : "hero-band-no-notes", equalHeights ? "hero-band-equal" : null]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={className} data-hero-band="" {...bandAttrs}>
      <div className="hero-band-heroes" data-hero-band-heroes="" {...heroesAttrs}>
        {heroes}
      </div>
      {notes ? (
        <div className="hero-band-notes" data-hero-band-notes="" {...notesAttrs}>
          {notes}
        </div>
      ) : null}
    </div>
  );
}

/**
 * One compact hero card (X-36): the heading on top, then the figure and its pie, with the detail
 * lines beside them instead of under them, so a card leaves no blank half. When the card is too narrow
 * for both, the detail lines drop under the figure. Cards sit side by side in
 * a band (`.ai-battle-heroes`, or HeroBand's hero column). The rule lives in `.hero-compact`.
 */
export function HeroCompact({
  heading,
  figure,
  details,
  attrs,
}: {
  heading: ReactNode;
  figure: ReactNode;
  details?: ReactNode;
  attrs?: DataAttrs;
}) {
  return (
    <div className="hero-compact" data-hero-compact="" {...attrs}>
      <div className="hero-compact-title">{heading}</div>
      <div className="hero-compact-row">
        <div className="hero-compact-figure">{figure}</div>
        {details ? <div className="hero-compact-details">{details}</div> : null}
      </div>
    </div>
  );
}
