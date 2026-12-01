"use client";

import type { ReactNode } from "react";
import { amazonProductUrl } from "@/lib/amazon-url";

/**
 * Every on-screen ASIN. A valid ASIN opens its Amazon page in a new tab; anything else stays
 * plain text. `href` lets a table send the click to a stored product URL instead. `bare`
 * drops the chip, for an ASIN set inside running text.
 */
export function AsinLink({
  asin,
  href,
  className = "listing-link",
  bare = false,
  children,
}: {
  asin: string;
  href?: string | null;
  className?: string;
  bare?: boolean;
  children?: ReactNode;
}) {
  const label = children ?? asin;
  const chip = bare ? <span style={{ fontFamily: "var(--font-mono)" }}>{label}</span> : <span className="asin-chip">{label}</span>;
  const target = href ?? amazonProductUrl(asin);
  if (!target) return chip;
  return (
    <a
      className={className}
      href={target}
      target="_blank"
      rel="noopener noreferrer"
      data-asin-link={asin}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      {chip}
    </a>
  );
}
