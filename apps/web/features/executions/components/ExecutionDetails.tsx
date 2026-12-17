import type { RunDetail } from "@workflow/contracts";
import { Play } from "lucide-react";
import { useState } from "react";
import { catalog } from "../../../lib/node-catalog";
import styles from "../history.module.css";
import { ExecutionActions } from "./ExecutionActions";
import { NodeExecutionDetails } from "./NodeExecutionDetails";
import { RerunForm } from "./RerunForm";
import { duration, Status, timestamp } from "./run-format";
export function ExecutionDetails({
  run,
  retry,
  rerun,
  cancel,
  busy,
}: {
  run: RunDetail;
  retry: () => void;
  rerun: (text?: string) => void;
  cancel: () => void;
  busy: boolean;
}) {
  const [key, select] = useState<string>();
  const [editing, setEditing] = useState(false);
  if (editing)
    return (
      <RerunForm
        run={run}
        busy={busy}
        back={() => setEditing(false)}
        submit={rerun}
      />
    );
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
          <button
            type="button"
            className={`outline ${styles.rerunButton}`}
            disabled={busy}
            onClick={() => setEditing(true)}
          >
            <Play size={14} />
            Rerun
          </button>
        </div>
        <small>
          Queued {timestamp(run.queuedAt)} · Run {run.id}
        </small>
        {run.rerunOf && (
          <div>
            <small>Rerun of {run.rerunOf.slice(0, 8)}</small>
          </div>
        )}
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
        <ExecutionActions {...{ run, cancel, retry, busy }} />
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
      {node && <NodeExecutionDetails key={node.id} node={node} run={run} />}
    </div>
  );
}
