import type { RunDetail } from "@workflow/contracts";
import { CircleStop, Play, RotateCcw } from "lucide-react";
import { useState } from "react";
import { catalog } from "../../lib/node-catalog";
import styles from "./history.module.css";
import { NodeData } from "./NodeData";
import { RerunForm } from "./RerunForm";
import { duration, Status, timestamp } from "./run-format";
export function Inspector({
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
