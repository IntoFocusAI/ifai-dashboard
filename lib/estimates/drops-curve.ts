// Drops-to-units curve: what a listing sells in a month, read from how often its Amazon sales rank
// dropped in the last 30 days (Keepa), calibrated on listings SmartScout also tracks.
//
// A sales-rank drop is Keepa's sign that a sale happened: the rank improves when the listing sells.
// One drop can be one unit or several, and a sale can happen without a drop Keepa sees, so drops are
// turned into units with SmartScout's own figures, never counted as units directly.
//
// Method, in plain language: take every listing that has both a SmartScout monthly unit estimate and a
// Keepa drop count. Group them by drop count (1, 2 to 3, 4 to 10, 11 to 20, 21 to 30, 31 or more). A
// group's figure is the average SmartScout units of its listings, counting the ones SmartScout says sold
// nothing. A listing SmartScout has no units for is assumed to sell what tracked listings with the
// same drop count sell. The range is the average plus or minus two standard errors, never below zero.
// This is the rank-curve method (rank-curve.ts, decision 112) with drops in place of rank.
//
// Why groups and not a fitted line: a line through the origin on Fender's 463 listings is pulled by a
// handful of best sellers (one sells 4,070 units on 31 drops) and puts more than 4 units on a listing
// with 1 drop, where tracked listings average 0.2. Averages per group follow the data where the
// estimates are used (nearly every listing that needs one has 10 or fewer drops).

/** One calibration listing: Keepa sales-rank drops in the last 30 days and SmartScout monthly units. */
export type DropsCurvePoint = { drops: number; units: number };

export type DropsCurveBand = {
  /** Drop counts from minDrops to maxDrops, inclusive. The last band has no upper limit. */
  minDrops: number;
  maxDrops: number;
  /** Tracked listings behind the band's average. */
  listings: number;
  /** SmartScout monthly units. */
  low: number;
  mid: number;
  high: number;
};

export type DropsCurve = {
  /** The client whose tracked listings set the curve. */
  calibratedClient: string;
  /** The date the calibration listings were read. */
  calibratedOn: string;
  /** Tracked listings used, the ones with zero drops included (they set no band). */
  listings: number;
  /** Where the calibration listings came from, in words. */
  basis: string;
  /**
   * Fit: Spearman rank correlation between drops and SmartScout units on the calibration listings
   * (1 = more drops always means more units; 0 = no relation).
   */
  spearman: number;
  bands: DropsCurveBand[];
};

/** Band starts. A band runs to the next start minus one; the last has no limit. */
export const DROPS_BAND_STARTS = [1, 2, 4, 11, 21, 31] as const;
/** A band needs at least this many tracked listings; a smaller band joins the band below it. */
export const DROPS_CURVE_MIN_BAND = 10;

type Group = { minDrops: number; maxDrops: number; values: number[] };

function mean(values: number[]): number {
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function standardError(values: number[]): number {
  if (values.length < 2) return 0;
  const m = mean(values);
  const variance = values.reduce((a, b) => a + (b - m) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance / values.length);
}

function merge(a: Group, b: Group): Group {
  return { minDrops: Math.min(a.minDrops, b.minDrops), maxDrops: Math.max(a.maxDrops, b.maxDrops), values: [...a.values, ...b.values] };
}

const round4 = (x: number) => Math.round(x * 10000) / 10000;

/** Average ranks, ties sharing the mean rank. */
function ranks(values: number[]): number[] {
  const order = values.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]);
  const out = new Array<number>(values.length);
  for (let i = 0; i < order.length; ) {
    let j = i;
    while (j + 1 < order.length && order[j + 1][0] === order[i][0]) j++;
    const rank = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) out[order[k][1]] = rank;
    i = j + 1;
  }
  return out;
}

/** Spearman rank correlation, ties averaged. */
export function spearman(xs: number[], ys: number[]): number {
  const rx = ranks(xs);
  const ry = ranks(ys);
  const mx = mean(rx);
  const my = mean(ry);
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < rx.length; i++) {
    num += (rx[i] - mx) * (ry[i] - my);
    dx += (rx[i] - mx) ** 2;
    dy += (ry[i] - my) ** 2;
  }
  return dx > 0 && dy > 0 ? num / Math.sqrt(dx * dy) : 0;
}

/**
 * Builds the band table from tracked listings. Steps: fixed drop bands; a band with under
 * DROPS_CURVE_MIN_BAND listings joins the band below it (the first joins the next); then any band
 * that averages less than the band below it is pooled with it, so units never fall as drops rise.
 * Listings with zero drops count toward the fit and the listing total but set no band: a listing
 * with no drops is "no sales seen", never an estimate.
 */
export function calibrateDropsCurve(
  points: DropsCurvePoint[],
  meta: { calibratedClient: string; calibratedOn: string; basis: string },
): DropsCurve | null {
  const clean = points.filter(
    (p) => Number.isInteger(p.drops) && p.drops >= 0 && Number.isFinite(p.units) && p.units >= 0,
  );
  const withDrops = clean.filter((p) => p.drops >= 1);
  if (withDrops.length < DROPS_CURVE_MIN_BAND) return null;

  const groups: Group[] = DROPS_BAND_STARTS.map((start, i) => ({
    minDrops: start,
    maxDrops: i + 1 < DROPS_BAND_STARTS.length ? DROPS_BAND_STARTS[i + 1] - 1 : Number.POSITIVE_INFINITY,
    values: withDrops.filter((p) => p.drops >= start && (i + 1 >= DROPS_BAND_STARTS.length || p.drops < DROPS_BAND_STARTS[i + 1])).map((p) => p.units),
  }));

  for (let i = groups.length - 1; i >= 1; i--) {
    if (groups[i].values.length < DROPS_CURVE_MIN_BAND) groups.splice(i - 1, 2, merge(groups[i - 1], groups[i]));
  }
  while (groups.length > 1 && groups[0].values.length < DROPS_CURVE_MIN_BAND) groups.splice(0, 2, merge(groups[0], groups[1]));

  let pooled = true;
  while (pooled) {
    pooled = false;
    for (let i = 0; i < groups.length - 1; i++) {
      if (mean(groups[i + 1].values) < mean(groups[i].values)) {
        groups.splice(i, 2, merge(groups[i], groups[i + 1]));
        pooled = true;
        break;
      }
    }
  }

  const bands = groups.map((g, i): DropsCurveBand => {
    const mid = mean(g.values);
    const se = standardError(g.values);
    return {
      minDrops: g.minDrops,
      maxDrops: i === groups.length - 1 ? Number.POSITIVE_INFINITY : g.maxDrops,
      listings: g.values.length,
      low: round4(Math.max(0, mid - 2 * se)),
      mid: round4(mid),
      high: round4(mid + 2 * se),
    };
  });
  return {
    ...meta,
    listings: clean.length,
    spearman: round4(spearman(clean.map((p) => p.drops), clean.map((p) => p.units))),
    bands,
  };
}

/** The band a drop count falls in, or null for zero, negative or missing drops. */
export function dropsCurveBand(curve: DropsCurve, drops: number | null | undefined): DropsCurveBand | null {
  if (drops == null || !Number.isInteger(drops) || drops < 1) return null;
  return curve.bands.find((b) => drops >= b.minDrops && drops <= b.maxDrops) ?? curve.bands[curve.bands.length - 1];
}

/** "1", "2 to 3", "31 or more". */
export function dropsBandLabel(band: Pick<DropsCurveBand, "minDrops" | "maxDrops">): string {
  if (!Number.isFinite(band.maxDrops)) return `${band.minDrops} or more`;
  if (band.minDrops === band.maxDrops) return String(band.minDrops);
  return `${band.minDrops} to ${band.maxDrops}`;
}
