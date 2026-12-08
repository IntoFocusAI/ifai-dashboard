/**
 * FDD A-12: one brand, one row. The answer reader writes a brand as the answer spelled it, so "Boss" and
 * "BOSS", "Mesa/Boogie" and "Mesa Boogie", "Graph Tech" and "GraphTech" arrive as different strings.
 * Every place that groups or counts brands folds them by brandFoldKey and shows the most common spelling.
 *
 * The key goes one step past the database's brand_key (command.client_brand_family: lower case, every
 * run of other characters as one space): it also drops accents, the word "and" (so "&", "+" and "and"
 * read the same) and the spaces themselves. Aliases that are not spellings of one name (PRS and Paul
 * Reed Smith) are not folded.
 */

/** The fold key: no accents, lower case, letters and digits only, the word "and" dropped. */
export function brandFoldKey(brand: string): string {
  const plain = brand.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const words = plain.split(/[^a-z0-9]+/).filter(Boolean);
  const kept = words.filter((w) => w !== "and");
  const key = (kept.length > 0 ? kept : words).join("");
  // Names with no Latin letters or digits keep their own spelling as the key, so they never merge.
  return key || brand.trim().toLowerCase();
}

/**
 * The display name for each spelling: the most common spelling of its key. Ties go to a spelling that is
 * not all capitals ("Boss" over "BOSS"), then to the first in code-point order, so the pick is stable.
 */
export function brandSpellings(names: Iterable<string>): Map<string, string> {
  return brandSpellingsFromCounts([...names].map((name): [string, number] => [name, 1]));
}

/** brandSpellings from counted spellings: [spelling, how many times]. */
export function brandSpellingsFromCounts(counted: Iterable<readonly [string, number]>): Map<string, string> {
  const counts = new Map<string, Map<string, number>>();
  for (const [raw, n] of counted) {
    const name = raw.trim();
    if (!name) continue;
    const key = brandFoldKey(name);
    const spellings = counts.get(key) ?? new Map<string, number>();
    spellings.set(name, (spellings.get(name) ?? 0) + n);
    counts.set(key, spellings);
  }
  const display = new Map<string, string>();
  for (const spellings of counts.values()) {
    const best = [...spellings.entries()].sort(
      (a, b) => b[1] - a[1] || shouting(a[0]) - shouting(b[0]) || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0),
    )[0][0];
    for (const name of spellings.keys()) display.set(name, best);
  }
  return display;
}

function shouting(name: string): number {
  return /[a-z]/.test(name) ? 0 : 1;
}

/** Rows with primary_brand set to the most common spelling of its key among these rows. */
export function foldPrimaryBrands<T extends { primary_brand: string | null }>(rows: readonly T[]): T[] {
  const display = brandSpellings(rows.map((row) => row.primary_brand ?? ""));
  return rows.map((row) => {
    const name = row.primary_brand?.trim();
    const shown = name ? display.get(name) : undefined;
    return shown && shown !== row.primary_brand ? { ...row, primary_brand: shown } : row;
  });
}

/** Whether two brand names are spellings of the same brand. */
export function sameBrand(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a?.trim() || !b?.trim()) return (a ?? "").trim() === (b ?? "").trim();
  return brandFoldKey(a) === brandFoldKey(b);
}
