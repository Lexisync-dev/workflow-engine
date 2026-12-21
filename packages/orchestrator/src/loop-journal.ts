import {
  LeaseLostError,
  LoopBatchEntity,
  NodeAttemptEntity,
  WorkflowRunEntity,
} from "@workflow/database";
import type { NodeContext } from "@workflow/engine";
import type { LoopJournal } from "@workflow/nodes";
import type { EntityManager } from "typeorm";
import type { Runs } from "./lease";

// A batch and a cancellation/takeover serialize on the same run row.
// The immutable version and input are fixed for this run, even after recovery.
export function loopJournal(
  runs: Runs,
  workerToken: string,
  ctx: NodeContext,
): LoopJournal {
  const { runId, nodeKey, attempt, signal } = ctx;
  const locked = <T>(work: (manager: EntityManager) => Promise<T>) =>
    runs.manager.transaction(async (manager) => {
      signal?.throwIfAborted();
      const run = await manager.findOneOrFail(WorkflowRunEntity, {
        where: { id: runId },
        select: { id: true, status: true, workerToken: true, leaseUntil: true },
        lock: { mode: "pessimistic_write" },
      });
      const [{ now }] = await manager.query("SELECT clock_timestamp() AS now");
      if (
        run.status !== "running" ||
        run.workerToken !== workerToken ||
        !run.leaseUntil ||
        run.leaseUntil <= now ||
        !(await manager.existsBy(NodeAttemptEntity, {
          runId,
          nodeKey,
          attempt,
          status: "running",
        }))
      )
        throw new LeaseLostError("Inactive loop attempt.");
      signal?.throwIfAborted();
      return work(manager);
    });
  return {
    load: () =>
      locked((manager) =>
        manager.find(LoopBatchEntity, {
          where: { runId, nodeKey },
          order: { batch: "ASC" },
        }),
      ),
    save: ({ batch, items }) =>
      locked(async (manager) => {
        await manager.query(
          "INSERT INTO loop_batches (run_id,node_key,attempt,batch,items) VALUES ($1,$2,$3,$4,$5::jsonb)",
          [runId, nodeKey, attempt, batch, JSON.stringify(items)],
        );
      }),
  };
}
