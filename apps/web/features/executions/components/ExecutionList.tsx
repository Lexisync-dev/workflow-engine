import styles from "../history.module.css";
import type { useExecutionHistory } from "../hooks/useExecutionHistory";
import { duration, Status, timestamp } from "./run-format";
export function ExecutionList({
  runs,
  next,
  setPageRequest,
  busy,
  id,
  select,
  sending,
  setActionError,
}: ReturnType<typeof useExecutionHistory>) {
  return (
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
  );
}
