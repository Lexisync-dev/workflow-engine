import type { RunDetail, RunPage, RunSummary } from "@workflow/contracts";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  Spinner,
  StatusBadge,
} from "@workflow/ui";
import { ChevronDown, History, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { inspectRun, runHistory } from "./actions";
import s from "./history.module.css";
import { Glyph } from "./Nodes";

function timestamp(value: string) {
  return new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "medium",
  });
}
function duration(start: string, end: string) {
  const ms = Date.parse(end) - Date.parse(start);
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(2)} s`;
}

export function RunHistory({ workflowId }: { workflowId: string }) {
  const [revision, refresh] = useState(0);
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          size="sm"
          variant="ghost"
          aria-label="Execution history"
          title="Execution history"
        >
          <History />
          <span className="hidden sm:inline">History</span>
        </Button>
      </DialogTrigger>
      <DialogContent className={s.dialog}>
        <header className={s.header}>
          <div>
            <DialogTitle>Execution history</DialogTitle>
            <DialogDescription>
              Worker runs across all published versions
            </DialogDescription>
          </div>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Refresh history"
            title="Refresh history"
            onClick={() => refresh((n) => n + 1)}
          >
            <RefreshCw />
          </Button>
        </header>
        <RunList key={revision} workflowId={workflowId} />
      </DialogContent>
    </Dialog>
  );
}

function RunList({ workflowId }: { workflowId: string }) {
  const [page, setPage] = useState<RunPage>({ runs: [], next: null });
  const [query, load] = useState<{ before?: string }>({});
  const [selected, select] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let closed = false;
    async function fetchPage() {
      setLoading(true);
      setError("");
      try {
        const response = await runHistory(workflowId, query.before);
        if (closed) return;
        if ("error" in response) {
          setError(response.error);
          return;
        }
        setPage((prev) =>
          query.before
            ? { runs: [...prev.runs, ...response.runs], next: response.next }
            : response,
        );
        select((prev) => prev ?? response.runs[0]?.id);
      } catch {
        if (!closed) setError("Could not load execution history.");
      } finally {
        if (!closed) setLoading(false);
      }
    }
    void fetchPage();
    return () => {
      closed = true;
    };
  }, [workflowId, query]);

  const update = useCallback(({ id, status, finishedAt }: RunSummary) => {
    setPage((prev) => ({
      ...prev,
      runs: prev.runs.map((row) =>
        row.id === id ? { ...row, status, finishedAt } : row,
      ),
    }));
  }, []);

  if (!page.runs.length && !loading && !error)
    return (
      <p className={s.message}>
        No worker runs yet. Publish and run this workflow to see its history.
      </p>
    );
  return (
    <div className={s.layout}>
      <nav className={s.runs} aria-label="Workflow runs">
        {page.runs.map((row) => (
          <button
            key={row.id}
            type="button"
            aria-pressed={selected === row.id}
            className={s.row}
            onClick={() => select(row.id)}
          >
            <span className={s.line}>
              <StatusBadge status={row.status} className={s.status} />
              <span>v{row.versionNo}</span>
            </span>
            <time dateTime={row.queuedAt}>{timestamp(row.queuedAt)}</time>
            <span className={s.line}>
              <span>
                {row.retryOf ? "Retry" : row.rerunOf ? "Rerun" : "Run"}{" "}
                {row.id.slice(0, 8)}
              </span>
              {row.finishedAt && (
                <span>{duration(row.queuedAt, row.finishedAt)}</span>
              )}
            </span>
          </button>
        ))}
        {loading ? (
          <Spinner className="m-4" />
        ) : error ? (
          <div role="alert" className="p-2 text-sm">
            {error}
            <Button
              size="sm"
              variant="outline"
              onClick={() => load({ ...query })}
            >
              Try again
            </Button>
          </div>
        ) : (
          page.next && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => load({ before: page.next ?? undefined })}
            >
              Load older runs
            </Button>
          )
        )}
      </nav>
      {selected && (
        <SelectedRun
          key={selected}
          workflowId={workflowId}
          runId={selected}
          update={update}
        />
      )}
    </div>
  );
}

function SelectedRun({
  workflowId,
  runId,
  update,
}: {
  workflowId: string;
  runId: string;
  update: (run: RunSummary) => void;
}) {
  const [detail, setDetail] = useState<RunDetail>();
  const [error, setError] = useState("");
  useEffect(() => {
    let closed = false;
    let timer: ReturnType<typeof setTimeout>;
    async function fetchDetail() {
      try {
        const response = await inspectRun(workflowId, runId);
        if (closed) return;
        if ("error" in response) {
          setError(response.error);
          return;
        }
        setDetail(response);
        update(response);
        if (response.status === "queued" || response.status === "running")
          timer = setTimeout(fetchDetail, 2000);
      } catch {
        if (!closed)
          setError("Could not load this run. Refresh history to try again.");
      }
    }
    void fetchDetail();
    return () => {
      closed = true;
      clearTimeout(timer);
    };
  }, [workflowId, runId, update]);
  if (error)
    return (
      <p className={s.message} role="alert">
        {error}
      </p>
    );
  return detail ? (
    <RunInspector run={detail} />
  ) : (
    <div className={s.message}>
      <Spinner /> Loading run…
    </div>
  );
}

export function RunInspector({ run }: { run: RunDetail }) {
  const [expanded, expand] = useState<string | undefined>(
    () =>
      run.failedNode ??
      run.nodes.find((n) => n.attempts.length)?.id ??
      run.nodes[0]?.id,
  );
  const active = run.status === "queued" || run.status === "running";
  return (
    <section className={s.detail} aria-label="Run details">
      <div className={s.line}>
        <h3>
          Version {run.versionNo} · Run {run.id.slice(0, 8)}
        </h3>
        <StatusBadge status={run.status} className={s.status} />
      </div>
      <p className={s.meta}>
        Queued {timestamp(run.queuedAt)}
        {run.finishedAt && ` · ${duration(run.queuedAt, run.finishedAt)} total`}
      </p>
      {run.errorMessage && <p className={s.error}>{run.errorMessage}</p>}
      <details className={s.trigger}>
        <summary>Workflow input</summary>
        <pre>{JSON.stringify(run.input, null, 2)}</pre>
      </details>
      {run.nodes.map((node) => {
        const open = expanded === node.id;
        const status =
          node.attempts.at(-1)?.status ?? (active ? "pending" : "not executed");
        return (
          <article className={s.node} key={node.id}>
            <button
              type="button"
              aria-expanded={open}
              onClick={() => expand(open ? undefined : node.id)}
            >
              <Glyph kind={node.kind} />
              <span className={s.label}>
                {node.label || node.id}
                <small>
                  {node.kind} · {node.id}
                </small>
              </span>
              <StatusBadge className={s.status} status={status} />
              <ChevronDown size={16} />
            </button>
            {open && (
              <div className={s.payload}>
                {node.reusedFrom && (
                  <p className={s.meta}>Reused from run {node.reusedFrom}</p>
                )}
                {!node.attempts.length ? (
                  <p className={s.meta}>
                    {active
                      ? "No attempt yet."
                      : "This node did not execute in this run."}
                  </p>
                ) : (
                  <>
                    <div>
                      <h4>Input</h4>
                      {node.inputs.length === 0 && <p>No recorded input</p>}
                      {node.inputs.map(({ source, sourcePort, value }) => {
                        const label = run.nodes.find(
                          (n) => n.id === source,
                        )?.label;
                        return (
                          <div key={JSON.stringify([source, sourcePort])}>
                            <p className={s.meta}>
                              {source
                                ? `${label || source} · ${sourcePort}`
                                : "Trigger"}
                            </p>
                            <pre>{JSON.stringify(value, null, 2)}</pre>
                          </div>
                        );
                      })}
                    </div>
                    <div>
                      <h4>Output</h4>
                      {node.attempts.map((a) => (
                        <div key={a.attempt}>
                          <p className={s.meta}>
                            Attempt {a.attempt} · {a.status}
                            {a.finishedAt &&
                              ` · ${duration(a.startedAt, a.finishedAt)}`}
                          </p>
                          {a.errorMessage && (
                            <p className={s.error}>{a.errorMessage}</p>
                          )}
                          {a.output === null ? (
                            <p>No recorded output</p>
                          ) : (
                            <pre>{JSON.stringify(a.output, null, 2)}</pre>
                          )}
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
          </article>
        );
      })}
    </section>
  );
}
