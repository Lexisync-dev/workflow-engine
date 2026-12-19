import { ChevronRight } from "lucide-react";
import s from "./metrics.module.css";
import type { MetricsPage } from "./run-metrics";

function duration(ms: number | null) {
  if (ms === null) return "—";
  if (ms < 1000) return `${ms} ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(3)} s`;
  return `${Math.floor(ms / 60000)}m ${Math.floor((ms % 60000) / 1000)}s`;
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
  const longest = nodes[0]?.durationMs || 1;
  return (
    <div className={s.metrics}>
      <dl className={s.times}>
        <div>
          <dt>Total elapsed</dt>
          <dd>{duration(totalMs)}</dd>
        </div>
        <div>
          <dt>Queue wait</dt>
          <dd>{duration(queueMs)}</dd>
        </div>
        <div>
          <dt>Execution</dt>
          <dd>{duration(executionMs)}</dd>
        </div>
      </dl>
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
          <h4>Node time</h4>
          <p>
            Slowest first, including all attempts. Parallel nodes can overlap.
          </p>
          {nodes.map((node) => (
            <details key={node.id} className={s.node}>
              <summary>
                <span className={s.name}>
                  <ChevronRight size={14} />
                  <span>{node.label}</span>
                </span>
                <span data-status={node.status}>{node.status}</span>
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
