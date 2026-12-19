import type { RunSummary } from "@workflow/contracts";
import { Button, Spinner, StatusBadge } from "@workflow/ui";
import { RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { runLogs, runMetrics, runTraces } from "./actions";
import s from "./history.module.css";
import { LogEntries } from "./RunLogs";
import { MetricSummary } from "./RunMetrics";
import { TraceList } from "./RunTraces";
import type { LogPage } from "./run-logs";
import type { MetricsPage } from "./run-metrics";
import type { TracePage } from "./run-traces";

const readers = { logs: runLogs, traces: runTraces, metrics: runMetrics };
export type Diagnostic = keyof typeof readers;

export function RunDiagnostics({
  kind,
  workflowId,
  runId,
  active,
  update,
}: {
  kind: Diagnostic;
  workflowId: string;
  runId: string;
  active: boolean;
  update: (run: RunSummary) => void;
}) {
  const [page, setPage] = useState<LogPage | TracePage | MetricsPage>();
  const [error, setError] = useState("");
  const [revision, refresh] = useState(0);
  const [loading, setLoading] = useState(true);
  // biome-ignore lint/correctness/useExhaustiveDependencies: revision restarts polling on manual refresh.
  useEffect(() => {
    if (!active) return;
    let closed = false;
    let timer: ReturnType<typeof setTimeout>;
    let retries = 0;
    async function poll() {
      try {
        const response = await readers[kind](workflowId, runId);
        if (closed) return;
        if ("error" in response) {
          setError(response.error);
          return;
        }
        setError("");
        setPage(response);
        update(response.run);
        const { status, finishedAt } = response.run;
        // Allow for collector batching immediately after a worker finishes.
        if (
          status === "queued" ||
          status === "running" ||
          (kind !== "metrics" &&
            finishedAt &&
            Date.now() - Date.parse(finishedAt) < 15000 &&
            retries++ < 4)
        )
          timer = setTimeout(poll, 2500);
      } catch {
        if (!closed) setError(`Could not load ${kind} for this run.`);
      } finally {
        if (!closed) setLoading(false);
      }
    }
    setLoading(true);
    void poll();
    return () => {
      closed = true;
      clearTimeout(timer);
    };
  }, [kind, active, workflowId, runId, revision, update]);
  return (
    <section className={s.detail} aria-label={`Run ${kind}`}>
      <div className={s.line}>
        <h3 title={runId}>Run {runId.slice(0, 8)}</h3>
        {page && <StatusBadge status={page.run.status} className={s.status} />}
        <Button
          variant="ghost"
          size="icon-sm"
          className="ml-auto"
          title={`Refresh ${kind}`}
          aria-label={`Refresh ${kind}`}
          disabled={loading}
          onClick={() => refresh((n) => n + 1)}
        >
          {loading ? <Spinner /> : <RefreshCw />}
        </Button>
      </div>
      {error ? (
        <p role="alert" className={s.error}>
          {error}
        </p>
      ) : page ? (
        "metrics" in page ? (
          <MetricSummary page={page} />
        ) : "entries" in page ? (
          <LogEntries page={page} />
        ) : (
          <TraceList page={page} />
        )
      ) : (
        <p role="status">Loading {kind}…</p>
      )}
    </section>
  );
}
