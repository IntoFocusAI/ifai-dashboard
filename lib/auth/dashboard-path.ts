/** Canonical path for the Fender / brand intelligence canvas. */
export const DASHBOARD_PATH = "/dashboard";

/** The Combo layout: the same data and login gate as the canvas, in a page-and-card layout. */
export const COMBO_DASHBOARD_PATH = "/dashboard/combo";

export function isDashboardPath(pathname: string): boolean {
  const normalized = pathname.replace(/\/$/, "") || "/";
  return normalized === DASHBOARD_PATH || normalized.endsWith(DASHBOARD_PATH);
}
