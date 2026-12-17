import { catalog, kinds } from "./graph";
import { NodeInspector } from "./NodeInspector";
import styles from "./playground.module.css";
import type { EditorState } from "./useEditor";
export function EditorPanel(editor: EditorState) {
  const {
    nodes,
    selected,
    select,
    runId,
    worker,
    result,
    current,
    attempt,
    add,
    perform,
    execute,
    label,
  } = editor;
  return (
    <div className={styles.panel}>
      <div>
        <h2>Add node</h2>
        <div className={styles.palette}>
          {kinds.map((k) => {
            const { icon: Icon, name, color } = catalog[k];
            return (
              <button
                key={k}
                type="button"
                className="outline"
                disabled={
                  nodes.length >= 40 ||
                  (k === "manual" &&
                    nodes.some((n) => n.data.kind === "manual"))
                }
                onClick={() => add(k)}
              >
                <Icon size={17} color={color} />
                {name}
              </button>
            );
          })}
        </div>
        <p>Drag between ports or select a node to connect it below.</p>
      </div>
      {worker.offline && (
        <p role="alert">Run status unavailable. Reconnecting…</p>
      )}
      {result && (
        <section aria-live="polite">
          <h2>{runId ? "Worker run" : "Test run"}</h2>
          {runId && (
            <small>
              Run {runId.slice(0, 8)} · {result.events.join(" → ")}
            </small>
          )}
          {result.errorMessage && <p role="alert">{result.errorMessage}</p>}
          {result.status === "queued" && (
            <>
              <p>
                Waiting for a worker. If the queue was offline, retry this run.
              </p>
              <button
                type="button"
                className="outline"
                onClick={() => void perform(execute)}
              >
                Retry delivery
              </button>
            </>
          )}
          <p className={styles.summary} data-state={result.status}>
            {result.status} · {result.attempts.length} of {nodes.length} nodes ·{" "}
            {result.durationMs} ms
          </p>
          {current && (
            <>
              <strong>{label(selected)}</strong>
              <pre>
                {attempt(selected)
                  ? attempt(selected)?.status === "failed"
                    ? "Failed · check fields and data types"
                    : attempt(selected)?.status === "cancelled"
                      ? "Cancelled · no output"
                      : JSON.stringify(attempt(selected)?.output, null, 2)
                  : worker.pending
                    ? "Waiting for input"
                    : result.status === "cancelled"
                      ? "Did not run"
                      : "Skipped · no input"}
              </pre>
            </>
          )}
        </section>
      )}
      <NodeInspector {...editor} />
      {result && (
        <section>
          <h2>Node status</h2>
          {nodes.map((n) => (
            <button
              type="button"
              key={n.id}
              aria-pressed={selected === n.id}
              onClick={() => select(n.id)}
            >
              <span>{label(n.id)}</span>
              <small data-state={attempt(n.id)?.status}>
                {attempt(n.id)?.status ??
                  (worker.pending
                    ? "waiting"
                    : result.status === "cancelled"
                      ? "not run"
                      : "skipped")}
              </small>
            </button>
          ))}
        </section>
      )}
      <p className={styles.note}>
        Save a draft, publish it, then run it on a worker. Tests are temporary.
        Keep secrets out of drafts and run data.
      </p>
    </div>
  );
}
