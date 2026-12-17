import type {
  NodeHistory,
  PlaygroundEntry,
  RunDetail,
  RunSummary,
} from "@workflow/contracts";
import { CircleStop, History, RefreshCw, RotateCcw, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  cancelRun,
  inspectRun,
  listRuns,
  retryDelivery,
  retryFailedRun,
} from "./actions";
import { catalog } from "./graph";
import styles from "./history.module.css";

const timestamp = (date: string) =>
  new Date(date).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  });
function duration(start: string, end: string | null) {
  if (!end) return "In progress";
  const ms = Date.parse(end) - Date.parse(start);
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(2)} s`;
}

function Status({ status }: { status: string }) {
  return (
    <span className={styles.status} data-state={status}>
      {status}
    </span>
  );
}

function NodeData({ node, run }: { node: NodeHistory; run: RunDetail }) {
  const [number, setNumber] = useState<number>();
  const attempt =
    node.attempts.find((a) => a.attempt === number) ?? node.attempts.at(-1);
  return (
    <article className={styles.payload}>
      <small>{catalog[node.kind].name}</small>
      <h3>{node.label || node.id}</h3>
      {!attempt ? (
        <p>
          {!run.finishedAt
            ? "Waiting for execution."
            : run.status === "succeeded"
              ? "Skipped. No active branch reached this node."
              : "This node did not run."}
        </p>
      ) : (
        <>
          {node.reusedFrom && (
            <p>
              Reused from run {node.reusedFrom.slice(0, 8)}. Timing and output
              are from that run.
            </p>
          )}
          <div className={styles.line}>
            {node.attempts.length > 1 ? (
              <select
                aria-label="Attempt"
                value={attempt.attempt}
                onChange={(e) => setNumber(Number(e.target.value))}
              >
                {node.attempts.map((a) => (
                  <option key={a.attempt} value={a.attempt}>
                    Attempt {a.attempt}
                  </option>
                ))}
              </select>
            ) : (
              <small>Attempt {attempt.attempt}</small>
            )}
            <Status status={attempt.status} />
            <small>{duration(attempt.startedAt, attempt.finishedAt)}</small>
          </div>
          {attempt.errorMessage && <p role="alert">{attempt.errorMessage}</p>}
          <h4>Input</h4>
          {node.inputs.map((input) => (
            <div key={JSON.stringify([input.source, input.sourcePort])}>
              <small>
                {input.source === null
                  ? "Manual trigger"
                  : `${run.nodes.find((n) => n.id === input.source)?.label || input.source} · ${input.sourcePort}`}
              </small>
              <pre>{JSON.stringify(input.value, null, 2)}</pre>
            </div>
          ))}
          {!node.inputs.length && <p>No input recorded.</p>}
          <h4>Output</h4>
          {attempt.output === null ? (
            <p>No output recorded.</p>
          ) : (
            <pre>{JSON.stringify(attempt.output, null, 2)}</pre>
          )}
        </>
      )}
    </article>
  );
}

function Inspector({
  run,
  retry,
  cancel,
  busy,
}: {
  run: RunDetail;
  retry: () => void;
  cancel: () => void;
  busy: boolean;
}) {
  const [key, select] = useState<string>();
  const node =
    run.nodes.find((n) => n.id === key) ??
    run.nodes.find((n) => n.id === (run.failedNode ?? run.retryNode)) ??
    run.nodes.find((n) => n.attempts.at(-1)?.status === "failed") ??
    run.nodes[0];
  return (
    <div className={styles.inspector}>
      <div className={styles.summary}>
        <div className={styles.line}>
          <Status status={run.status} />
          <strong>Version {run.versionNo}</strong>
          <small>{duration(run.queuedAt, run.finishedAt)}</small>
        </div>
        <small>
          Queued {timestamp(run.queuedAt)} · Run {run.id}
        </small>
        {run.retryOf && (
          <div>
            <small>
              Retry of {run.retryOf.slice(0, 8)} · From{" "}
              {run.nodes.find((n) => n.id === run.retryNode)?.label ||
                run.retryNode}
            </small>
          </div>
        )}
        {run.errorMessage && <p role="alert">{run.errorMessage}</p>}
        {run.failedNode && (
          <div className={styles.retry}>
            <button
              className="primary"
              type="button"
              disabled={busy}
              onClick={retry}
            >
              <RotateCcw size={15} />
              Retry from failed node
            </button>
            <small>
              Starts at{" "}
              <strong>
                {run.nodes.find((n) => n.id === run.failedNode)?.label ||
                  run.failedNode}
              </strong>{" "}
              using version {run.versionNo} and its saved inputs. Successful
              outputs are reused.
            </small>
          </div>
        )}
        {(run.status === "queued" || run.status === "running") && (
          <div className={styles.retry}>
            <button
              type="button"
              className="destructive"
              disabled={busy}
              onClick={cancel}
            >
              <CircleStop size={16} />
              Cancel run
            </button>
            {run.status === "queued" && (
              <button
                className="outline"
                disabled={busy}
                type="button"
                onClick={retry}
              >
                Retry delivery
              </button>
            )}
          </div>
        )}
      </div>
      <div className={styles.nodes}>
        <h4>Nodes</h4>
        {run.nodes.map((n) => {
          const { icon: Icon, color } = catalog[n.kind];
          const status =
            n.attempts.at(-1)?.status ??
            (!run.finishedAt
              ? "waiting"
              : run.status === "succeeded"
                ? "skipped"
                : "not run");
          return (
            <button
              key={n.id}
              type="button"
              aria-pressed={node?.id === n.id}
              onClick={() => select(n.id)}
            >
              <Icon size={17} color={color} />
              <span>
                {n.label || n.id}
                <Status status={n.reusedFrom ? "reused" : status} />
              </span>
            </button>
          );
        })}
      </div>
      {node && <NodeData key={node.id} node={node} run={run} />}
    </div>
  );
}

export function RunHistory({
  workflow,
  close,
  onRetry,
}: {
  workflow: PlaygroundEntry;
  close: () => void;
  onRetry: (id: string, version: number) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [pageRequest, setPageRequest] = useState<{
    before?: string;
    target?: string;
  }>({});
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [id, select] = useState("");
  const [detail, setDetail] = useState<RunDetail>();
  const [sending, setSending] = useState(false);
  const [actionError, setActionError] = useState("");
  async function cancel() {
    if (
      !detail ||
      sending ||
      !window.confirm(
        `Cancel run ${detail.id.slice(0, 8)}? Completed results will be kept. Work already in progress may finish, but its output will be discarded.`,
      )
    )
      return;
    setSending(true);
    setActionError("");
    try {
      const result = await cancelRun(workflow.id, detail.id);
      if ("error" in result) setActionError(result.error);
      else setDetail(undefined);
    } catch {
      setActionError(
        "Could not confirm cancellation. Check the run status before trying again.",
      );
    } finally {
      setSending(false);
    }
  }
  async function retry() {
    if (!detail || sending) return;
    setSending(true);
    setActionError("");
    try {
      const result =
        detail.status === "queued"
          ? await retryDelivery(detail.id)
          : await retryFailedRun(workflow.id, detail.id);
      if ("error" in result) {
        setActionError(result.error);
        return;
      }
      if (!result.dispatched)
        setActionError(
          "Retry saved. Queue delivery unconfirmed. Use Retry delivery when Redis is available.",
        );
      select(result.runId);
      setPageRequest({ target: result.runId });
      if (detail.status === "failed") onRetry(result.runId, detail.versionNo);
    } catch {
      setActionError(
        "Connection interrupted. Refresh history to check whether a retry was created.",
      );
    } finally {
      setSending(false);
    }
  }
  const [detailError, setDetailError] = useState("");
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  useEffect(() => {
    let cancelled = false;
    setBusy(true);
    setError("");
    async function load() {
      const cursor = pageRequest.before;
      const page = await listRuns(workflow.id, cursor).catch(() => ({
        error: "Could not load history.",
      }));
      if (cancelled) return;
      setBusy(false);
      if ("error" in page) {
        setError(page.error);
        return;
      }
      setRuns((old) => (cursor ? [...old, ...page.runs] : page.runs));
      setNext(page.next);
      if (!cursor) select(pageRequest.target ?? page.runs[0]?.id ?? "");
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [workflow.id, pageRequest]);
  useEffect(() => {
    if (!id || sending) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    setDetailError("");
    async function read() {
      const result = await inspectRun(workflow.id, id).catch(() => ({
        error: "Could not load run.",
      }));
      if (cancelled) return;
      if ("error" in result) {
        setDetailError(result.error);
        return;
      }
      setDetail(result);
      setRuns((old) =>
        old.map((r) =>
          r.id === id
            ? {
                ...r,
                status: result.status,
                finishedAt: result.finishedAt,
                startedAt: result.startedAt,
              }
            : r,
        ),
      );
      if (!result.finishedAt) timer = setTimeout(read, 1500);
    }
    void read();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [workflow.id, id, sending]);
  return (
    <dialog
      className={styles.dialog}
      ref={dialog}
      onClose={close}
      aria-labelledby="history-title"
    >
      <header>
        <History size={21} />
        <div>
          <h2 id="history-title">Execution history</h2>
          <small>{workflow.name}</small>
        </div>
        <button
          type="button"
          aria-label="Refresh history"
          disabled={busy || sending}
          onClick={() => {
            setActionError("");
            select("");
            setPageRequest({});
          }}
        >
          <RefreshCw size={17} />
        </button>
        <button
          type="button"
          aria-label="Close history"
          onClick={() => dialog.current?.close()}
        >
          <X size={20} />
        </button>
      </header>
      {error && <p role="alert">{error}</p>}
      {actionError && <p role="alert">{actionError}</p>}
      {!runs.length ? (
        <p className={styles.empty}>
          {busy
            ? "Loading runs…"
            : error
              ? "Refresh to try again."
              : "No worker runs yet. Publish and run this workflow to record its first execution."}
        </p>
      ) : (
        <div className={styles.body}>
          <div className={styles.runs}>
            {runs.map((r) => (
              <button
                type="button"
                key={r.id}
                aria-pressed={r.id === id}
                disabled={sending}
                onClick={() => {
                  setActionError("");
                  select(r.id);
                }}
              >
                <div className={styles.line}>
                  <Status status={r.status} />
                  <small>v{r.versionNo}</small>
                </div>
                <strong>{timestamp(r.queuedAt)}</strong>
                <small>
                  {r.retryOf ? "Retry · " : ""}
                  {r.id.slice(0, 8)} · {duration(r.queuedAt, r.finishedAt)}
                </small>
              </button>
            ))}
            {next && (
              <button
                type="button"
                className="outline"
                disabled={busy || sending}
                onClick={() => setPageRequest({ before: next })}
              >
                {busy ? "Loading…" : "Load older runs"}
              </button>
            )}
          </div>
          {detailError ? (
            <p role="alert">{detailError}</p>
          ) : detail?.id === id ? (
            <Inspector
              key={id}
              run={detail}
              retry={retry}
              cancel={cancel}
              busy={sending || busy}
            />
          ) : (
            <p className={styles.empty}>Loading run…</p>
          )}
        </div>
      )}
    </dialog>
  );
}
