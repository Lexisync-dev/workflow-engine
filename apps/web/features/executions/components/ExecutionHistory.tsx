import type { PlaygroundEntry } from "@workflow/contracts";
import { History, RefreshCw, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import styles from "../history.module.css";
import { useExecutionHistory } from "../hooks/useExecutionHistory";
import { ExecutionDetails } from "./ExecutionDetails";
import { ExecutionList } from "./ExecutionList";
export function ExecutionHistory({
  workflow,
  close,
  onNewRun,
}: {
  workflow: PlaygroundEntry;
  close: () => void;
  onNewRun: (id: string, version: number) => void;
}) {
  const [view, setView] = useState<"Nodes" | "Logs" | "Traces">("Nodes");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const history = useExecutionHistory(workflow, onNewRun);
  const {
    runs,
    setPageRequest,
    busy,
    error,
    id,
    select,
    detail,
    sending,
    actionError,
    setActionError,
    cancel,
    start,
    detailError,
  } = history;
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
          <ExecutionList {...history} />{" "}
          {detailError ? (
            <p role="alert">{detailError}</p>
          ) : detail?.id === id ? (
            <ExecutionDetails
              key={id}
              run={detail}
              workflowId={workflow.id}
              view={view}
              setView={setView}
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
