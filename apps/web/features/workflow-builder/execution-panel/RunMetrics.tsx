import { NativeSelect, NativeSelectOption, StatusBadge } from "@workflow/ui";
import { ChevronRight } from "lucide-react";
import { useState } from "react";
import type { MetricsPage } from "../../../lib/executions/run-metrics";
import x from "./execution.module.css";
import s from "./metrics.module.css";

function duration(ms: number | null) {
  if (ms === null) return "—";
  if (ms < 1000) return `${ms} ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(3)} s`;
  return `${Math.floor(ms / 60000)}m ${Math.floor((ms % 60000) / 1000)}s`;
}

type Timings = MetricsPage["metrics"]["nodes"];
export function sortTimings(nodes: Timings, sort: string) {
  if (sort === "name")
    return [...nodes].sort((a, b) => a.label.localeCompare(b.label));
  if (sort === "attempts")
    return [...nodes].sort((a, b) => b.attempts.length - a.attempts.length);
  return nodes;
}

export function MetricSummary({ page }: { page: MetricsPage }) {
  const {
    nodes,
    totalMs,
    queueMs,
    executionMs,
    reused,
    attemptCount,
    failedAttempts,
  } = page.metrics;
  const [sort, setSort] = useState("duration");
  const hasBreakdown =
    totalMs !== null &&
    totalMs > 0 &&
    queueMs !== null &&
    queueMs + (executionMs ?? 0) === totalMs;
  const longest = nodes[0]?.durationMs || 1;
  return (
    <div className={s.metrics}>
      <dl className={s.times}>
        <div>
          <dt>Total elapsed</dt>
          <dd>{duration(totalMs)}</dd>
        </div>
        <div>
          <dt className={s.queue}>Queue wait</dt>
          <dd>{duration(queueMs)}</dd>
        </div>
        <div>
          <dt className={s.execution}>Execution</dt>
          <dd>{duration(executionMs)}</dd>
        </div>
      </dl>
      {hasBreakdown && (
        <div className={s.breakdown} aria-hidden="true">
          <span
            className={s.queue}
            style={{ width: `${(100 * queueMs) / totalMs}%` }}
          />
          <span
            className={s.execution}
            style={{ width: `${(100 * (executionMs ?? 0)) / totalMs}%` }}
          />
        </div>
      )}
      <div className={s.counts}>
        <span>
          <b>{nodes.length}</b> {nodes.length === 1 ? "node" : "nodes"} run
        </span>
        <span>
          <b>{attemptCount}</b> {attemptCount === 1 ? "attempt" : "attempts"}
        </span>
        <span data-failed={failedAttempts > 0}>
          <b>{failedAttempts}</b> failed{" "}
          {failedAttempts === 1 ? "attempt" : "attempts"}
        </span>
        {reused > 0 && (
          <span>
            <b>{reused}</b> reused {reused === 1 ? "node" : "nodes"} excluded
          </span>
        )}
      </div>
      {nodes.length ? (
        <>
          <div className={s.heading}>
            <h4>Node time</h4>
            <NativeSelect
              aria-label="Sort node timings"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              <NativeSelectOption value="duration">
                Slowest first
              </NativeSelectOption>
              <NativeSelectOption value="attempts">
                Most attempts
              </NativeSelectOption>
              <NativeSelectOption value="name">Node name</NativeSelectOption>
            </NativeSelect>
          </div>
          <p>Includes all attempts. Parallel nodes can overlap.</p>
          {sortTimings(nodes, sort).map((node) => (
            <details
              key={node.id}
              className={s.node}
              data-outcome={node.status}
            >
              <summary>
                <span className={s.name}>
                  <ChevronRight size={14} />
                  <span>{node.label}</span>
                  {node.attempts.length > 1 && (
                    <small title="Attempts">×{node.attempts.length}</small>
                  )}
                </span>
                <StatusBadge className={x.status} status={node.status} />
                <span className={s.track} aria-hidden="true">
                  {node.durationMs !== null && (
                    <span
                      style={{ width: `${(100 * node.durationMs) / longest}%` }}
                    />
                  )}
                </span>
                <strong>{duration(node.durationMs)}</strong>
              </summary>
              <div className={s.attempts}>
                <code>
                  {node.id} · {node.kind}
                </code>
                {node.attempts.map((a) => (
                  <div key={a.attempt}>
                    <span>Attempt {a.attempt}</span>
                    <span data-status={a.status}>{a.status}</span>
                    <span>{duration(a.durationMs)}</span>
                  </div>
                ))}
              </div>
            </details>
          ))}
        </>
      ) : (
        <p role="status">
          {page.run.status === "queued"
            ? "Waiting for a worker…"
            : "No node attempts recorded for this run."}
        </p>
      )}
    </div>
  );
}
