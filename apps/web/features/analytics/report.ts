import type { RunAnalytics } from "@workflow/contracts";
export const date = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export function interval(start: string, end: string) {
  const a = Date.parse(start),
    b = Date.parse(end);
  if (!(a <= b && b - a < 93 * 86400000)) return;
  return {
    from: new Date(a).toISOString(),
    until: new Date(b + 86400000).toISOString(),
  };
}
export function outcomes(days: RunAnalytics["days"]) {
  const totals = { succeeded: 0, failed: 0, cancelled: 0, total: 0 };
  for (const row of days)
    for (const key of Object.keys(totals) as (keyof typeof totals)[])
      totals[key] += row[key];
  return {
    ...totals,
    active: totals.total - totals.failed - totals.cancelled - totals.succeeded,
  };
}
