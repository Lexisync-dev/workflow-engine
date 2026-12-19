import type { RunSummary } from "@workflow/contracts";
import { Button, Spinner, StatusBadge } from "@workflow/ui";
import { RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { runLogs } from "./actions";
import s from "./history.module.css";
import type { LogPage } from "./run-logs";

export function RunLogs({
  workflowId,
  runId,
  active,
  update,
}: {
  workflowId: string;
  runId: string;
  active: boolean;
  update: (run: RunSummary) => void;
}) {
  const [page, setPage] = useState<LogPage>();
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
        const response = await runLogs(workflowId, runId);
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
          (finishedAt &&
            Date.now() - Date.parse(finishedAt) < 15000 &&
            retries++ < 4)
        )
          timer = setTimeout(poll, 2500);
      } catch {
        if (!closed) setError("Could not load logs for this run.");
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
  }, [active, workflowId, runId, revision, update]);
  return (
    <section className={s.detail} aria-label="Run logs">
      <div className={s.line}>
        <h3 title={runId}>Run {runId.slice(0, 8)}</h3>
        {page && <StatusBadge status={page.run.status} className={s.status} />}
        <Button
          variant="ghost"
          size="icon-sm"
          className="ml-auto"
          title="Refresh logs"
          aria-label="Refresh logs"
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
        <LogEntries page={page} />
      ) : (
        <p role="status">Loading logs…</p>
      )}
    </section>
  );
}

export function LogEntries({ page }: { page: LogPage }) {
  return (
    <>
      <p className={s.meta}>
        {page.fallback
          ? page.fallback === "empty"
            ? "No logs found. Showing saved run events."
            : "Logs unavailable. Showing saved run events."
          : "API and worker logs"}
        {" · "}
        {page.limited ? "Latest 200" : page.entries.length}{" "}
        {page.entries.length === 1 ? "entry" : "entries"} · UTC
      </p>
      <ol className="mt-2 divide-y text-xs">
        {page.entries.map((entry) => (
          <li
            key={entry.key}
            className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2"
          >
            <time
              className="font-mono text-muted-foreground"
              dateTime={entry.time}
              title={entry.time}
            >
              {new Date(entry.time).toISOString().slice(11, 23)}
            </time>
            <strong className={s.level} data-level={entry.level}>
              {entry.level}
            </strong>
            <span className="font-medium">{entry.event}</span>
            {entry.node && <span>{entry.node}</span>}
            {entry.attempt !== undefined && (
              <span>Attempt {entry.attempt}</span>
            )}
            {entry.status && <span>{entry.status}</span>}
            {entry.durationMs !== undefined && (
              <span>{entry.durationMs} ms</span>
            )}
            <span className="ml-auto text-muted-foreground">
              {entry.source}
            </span>
          </li>
        ))}
      </ol>
    </>
  );
}
