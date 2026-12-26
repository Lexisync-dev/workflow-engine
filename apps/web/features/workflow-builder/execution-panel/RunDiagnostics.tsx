import type { RunSummary } from "@workflow/contracts";
import { Button, Spinner, StatusBadge } from "@workflow/ui";
import { RefreshCw } from "lucide-react";
import { useEffect } from "react";
import { runLogs, runMetrics, runTraces } from "../../../lib/api/actions";
import type { LogPage } from "../../../lib/executions/run-logs";
import type { MetricsPage } from "../../../lib/executions/run-metrics";
import { isActiveStatus } from "../../../lib/executions/run-state";
import type { TracePage } from "../../../lib/executions/run-traces";
import { apiMessage } from "../../../lib/query/client";
import { workflowKeys } from "../../../lib/query/keys";
import { useApiQuery } from "../../../lib/query/useApi";
import x from "./execution.module.css";
import s from "./history.module.css";
import { LogEntries } from "./RunLogs";
import { MetricSummary } from "./RunMetrics";
import { TraceList } from "./RunTraces";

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
  const {
    data: page,
    error,
    isFetching: loading,
    refetch,
  } = useApiQuery<LogPage | TracePage | MetricsPage>(
    workflowKeys.diagnostic(workflowId, runId, kind),
    () => readers[kind](workflowId, runId),
    {
      enabled: active,
      gcTime: 0,
      refetchInterval: ({ state }) => {
        const run = state.data?.run;
        if (!run || state.error) return false;
        if (isActiveStatus(run.status)) return 2500;
        // Allow for collector batching after a worker finishes.
        return kind !== "metrics" &&
          run.finishedAt &&
          Date.now() - Date.parse(run.finishedAt) < 15000
          ? 2500
          : false;
      },
    },
  );
  useEffect(() => {
    if (active && page) update(page.run);
  }, [active, page, update]);
  return (
    <section className={s.detail} aria-label={`Run ${kind}`}>
      <div className={s.line}>
        <h3 title={runId}>Run {runId.slice(0, 8)}</h3>
        {page && <StatusBadge status={page.run.status} className={x.status} />}
        <Button
          variant="ghost"
          size="icon-sm"
          className="ml-auto"
          title={`Refresh ${kind}`}
          aria-label={`Refresh ${kind}`}
          disabled={loading}
          onClick={() => void refetch()}
        >
          {loading ? <Spinner /> : <RefreshCw />}
        </Button>
      </div>
      {error ? (
        <p role="alert" className={s.error}>
          {apiMessage(error, `Could not load ${kind} for this run.`)}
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
