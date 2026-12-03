/**
 * Where an ASIN opens. Every client sells on amazon.com today and client settings carry no
 * marketplace field, so the domain is one constant here. Change it in this file, not per client.
 */
export const AMAZON_MARKETPLACE_ORIGIN = "https://www.amazon.com";

const ASIN_PATTERN = /^[A-Z0-9]{10}$/;

/** True when the text is shaped like an ASIN (ten capital letters or digits). */
export function isAsin(value: unknown): value is string {
  return typeof value === "string" && ASIN_PATTERN.test(value);
}

/** The Amazon product page for an ASIN, or null when the value is not a valid ASIN. */
export function amazonProductUrl(asin: string | null | undefined): string | null {
  return isAsin(asin) ? `${AMAZON_MARKETPLACE_ORIGIN}/dp/${asin}` : null;
}
