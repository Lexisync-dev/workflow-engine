import { transitionAttempt } from "@workflow/fsm";
import type { RunRecord, RunTransaction } from "../interfaces/run-transaction";
import {
  InvalidPlan,
  type Outputs,
  type WorkflowNode,
} from "../planning/execution-plan";

// Runs under the same lock as the lease takeover. A failed claim cannot leave
// half the interrupted attempts closed.
export async function restoreAttempts<R extends RunRecord>(
  tx: RunTransaction<R>,
  nodes: readonly WorkflowNode[],
  previous: Map<string, number>,
) {
  const { run, recovery } = tx;
  const completed = new Map<string, Outputs>();
  for (const attempt of tx.retry?.attempts ?? []) {
    if (
      attempt.status !== "succeeded" ||
      !attempt.output ||
      attempt.versionId !== run.versionId
    )
      throw new InvalidPlan("Invalid saved retry output.");
    completed.set(attempt.nodeKey, attempt.output);
  }
  if (recovery) {
    if (run.status !== "running") throw new Error("Invalid recovery claim.");
    if (recovery.exhausted)
      throw new InvalidPlan("Worker recovery limit reached.");
    const kinds = new Map(nodes.map((node) => [node.nodeKey, node.kind]));
    const at = new Date();
    for (const attempt of recovery.attempts) {
      const key = attempt.nodeKey;
      previous.set(key, Math.max(previous.get(key) ?? 0, attempt.attempt));
      if (attempt.status === "succeeded") {
        if (!attempt.output)
          throw new InvalidPlan("Missing saved node output.");
        completed.set(key, attempt.output);
      }
      if (attempt.status === "running") {
        const kind = kinds.get(key);
        if (!kind || !recovery.replayableKinds.has(kind))
          throw new InvalidPlan(
            `Interrupted node requires manual review: ${key}.`,
          );
        Object.assign(attempt, transitionAttempt(attempt, "fail", at));
        attempt.errorMessage = "Worker lease expired.";
        await tx.saveAttempt(attempt);
      }
    }
  }
  return completed;
}
