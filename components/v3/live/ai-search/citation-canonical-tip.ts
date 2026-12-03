/** Canonical address for a cited link's tooltip, only when it differs from the raw address. */
export function canonicalTip(row: { rawUrl: string; canonicalUrl: string }): string | null {
  return row.canonicalUrl !== row.rawUrl ? row.canonicalUrl : null;
}
