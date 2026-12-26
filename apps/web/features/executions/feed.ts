import type { RunSummary } from "@workflow/contracts";

export function dateRange(day: string) {
  if (!day) return {};
  const start = new Date(`${day}T00:00:00`);
  if (!Number.isFinite(start.getTime())) return {};
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { from: start.toISOString(), until: end.toISOString() };
}

export function statistics(rows: RunSummary[]) {
  const durations = rows.flatMap((row) =>
    row.finishedAt
      ? [Date.parse(row.finishedAt) - Date.parse(row.queuedAt)]
      : [],
  );
  return {
    failed: rows.filter((r) => r.status === "failed").length,
    average: durations.length
      ? Math.round(durations.reduce((sum, d) => sum + d, 0) / durations.length)
      : null,
  };
}
