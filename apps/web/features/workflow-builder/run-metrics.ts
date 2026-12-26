import type { RunDetail } from "@workflow/contracts";
import { isActiveStatus } from "./run-state";
import { runSummary } from "./telemetry";

function elapsed(start: string, end: number | null) {
  const ms = end === null ? NaN : end - Date.parse(start);
  return Number.isFinite(ms) && ms >= 0 ? ms : null;
}

export function measureRun(detail: RunDetail, now = Date.now()) {
  const run = runSummary(detail);
  const active = isActiveStatus(run.status);
  const end = run.finishedAt ? Date.parse(run.finishedAt) : active ? now : null;
  const totalMs = elapsed(run.queuedAt, end);
  const queueMs = run.startedAt
    ? elapsed(run.queuedAt, Date.parse(run.startedAt))
    : totalMs;
  const executionMs = run.startedAt ? elapsed(run.startedAt, end) : null;

  // A retry's history includes upstream attempts from its source run.
  const reused = detail.nodes.filter((node) => node.reusedFrom).length;
  const nodes = detail.nodes
    .filter((node) => !node.reusedFrom && node.attempts.length)
    .map((node) => {
      const attempts = node.attempts.map((a) => ({
        attempt: a.attempt,
        status: a.status,
        durationMs: elapsed(
          a.startedAt,
          a.finishedAt
            ? Date.parse(a.finishedAt)
            : active && a.status === "running"
              ? now
              : null,
        ),
      }));
      const durationMs = attempts.reduce<number | null>(
        (sum, a) =>
          sum === null || a.durationMs === null ? null : sum + a.durationMs,
        0,
      );
      return {
        id: node.id,
        label: node.label || node.id,
        kind: node.kind,
        attempts,
        durationMs,
        status: attempts[attempts.length - 1].status,
      };
    })
    .sort((a, b) => (b.durationMs ?? -1) - (a.durationMs ?? -1));
  const attempts = nodes.flatMap((node) => node.attempts);
  return {
    run,
    metrics: {
      totalMs,
      queueMs,
      executionMs,
      reused,
      nodes,
      attemptCount: attempts.length,
      failedAttempts: attempts.filter((a) => a.status === "failed").length,
    },
  };
}

export type MetricsPage = ReturnType<typeof measureRun>;
