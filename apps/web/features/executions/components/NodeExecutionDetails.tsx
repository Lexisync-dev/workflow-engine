import type { NodeHistory, RunDetail } from "@workflow/contracts";
import { useState } from "react";
import { catalog } from "../../../lib/node-catalog";
import styles from "../history.module.css";

import { duration, Status } from "./run-format";
export function NodeExecutionDetails({
  node,
  run,
}: {
  node: NodeHistory;
  run: RunDetail;
}) {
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
