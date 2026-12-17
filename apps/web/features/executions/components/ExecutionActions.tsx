import type { RunDetail } from "@workflow/contracts";
import { CircleStop, RotateCcw } from "lucide-react";
import styles from "../history.module.css";
export function ExecutionActions({
  run,
  cancel,
  retry,
  busy,
}: {
  run: RunDetail;
  cancel: () => void;
  retry: () => void;
  busy: boolean;
}) {
  return (
    <>
      {" "}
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
    </>
  );
}
