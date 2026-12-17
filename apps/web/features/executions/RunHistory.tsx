import type {
  PlaygroundEntry,
  RunDetail,
  RunSummary,
} from "@workflow/contracts";
import { History, RefreshCw, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  cancelRun,
  inspectRun,
  listRuns,
  rerunWorkflow,
  retryDelivery,
  retryFailedRun,
} from "./actions";
import styles from "./history.module.css";
import { Inspector } from "./Inspector";
import { duration, Status, timestamp } from "./run-format";
export function RunHistory({
  workflow,
  close,
  onNewRun,
}: {
  workflow: PlaygroundEntry;
  close: () => void;
  onNewRun: (id: string, version: number) => void;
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
  async function start(mode: "retry" | "rerun", text?: string) {
    if (!detail || sending) return;
    setSending(true);
    setActionError("");
    try {
      const result =
        mode === "rerun"
          ? await rerunWorkflow(workflow.id, detail.id, text)
          : detail.status === "queued"
            ? await retryDelivery(detail.id)
            : await retryFailedRun(workflow.id, detail.id);
      if ("error" in result) {
        setActionError(result.error);
        return;
      }
      if (!result.dispatched)
        setActionError(
          "Run saved. Queue delivery unconfirmed. Use Retry delivery when Redis is available.",
        );
      select(result.runId);
      setPageRequest({ target: result.runId });
      if (mode === "rerun" || detail.status === "failed")
        onNewRun(result.runId, detail.versionNo);
    } catch {
      setActionError(
        "Connection interrupted. Refresh history to check the run status.",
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
                  {r.retryOf ? "Retry · " : r.rerunOf ? "Rerun · " : ""}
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
              retry={() => void start("retry")}
              rerun={(text) => void start("rerun", text)}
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
