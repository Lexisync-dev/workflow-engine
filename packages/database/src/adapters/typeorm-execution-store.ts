import type {
  ExecutionStore,
  RunRecord,
  RunTransaction,
} from "@workflow/engine";
import type { Repository } from "typeorm";
import { NodeAttemptEntity } from "../entities/node-attempt.entity";
import { WorkflowRunTransitionEntity } from "../entities/run-transition.entity";
import { WorkflowNodeEntity } from "../entities/workflow-node.entity";
import { WorkflowRunEntity } from "../entities/workflow-run.entity";
import { enqueueFailureHandler } from "../repositories/error-handler.repository";

import { reusedAttempts } from "./retry-outputs";

export interface WorkerLease {
  token: string;
  durationMs: number;
  maxRecoveries: number;
  replayableKinds: ReadonlySet<string>;
}

export class LeaseLostError extends Error {}

export class TypeOrmExecutionStore
  implements ExecutionStore<WorkflowRunEntity>
{
  constructor(
    private readonly runs: Repository<WorkflowRunEntity>,
    private readonly lease?: WorkerLease,
  ) {}

  create(run: Omit<RunRecord, "id">) {
    return this.runs.save(this.runs.create(run));
  }

  withRun<T>(
    runId: string,
    work: (tx: RunTransaction<WorkflowRunEntity>) => Promise<T>,
    purpose?: "claim",
  ): Promise<T> {
    return this.runs.manager.transaction(async (manager) => {
      const run = await manager.findOne(WorkflowRunEntity, {
        where: { id: runId },
        lock: { mode: "pessimistic_write" },
      });
      if (!run) throw new Error("Workflow run not found");
      let recovery: RunTransaction<WorkflowRunEntity>["recovery"];
      let resuming = false;
      let lockedAt: Date | undefined;
      const lease = this.lease;
      if (lease) {
        const [{ now }] = await manager.query(
          "SELECT clock_timestamp() AS now",
        );
        lockedAt = now;
        if (purpose === "claim") {
          resuming =
            run.status === "waiting" && !!run.resumeAt && run.resumeAt <= now;
          if (
            resuming ||
            (run.status === "running" &&
              run.leaseUntil &&
              run.leaseUntil <= now)
          ) {
            recovery = {
              attempts: await manager.find(NodeAttemptEntity, {
                where: { runId },
              }),
              exhausted: !resuming && run.recoveryCount >= lease.maxRecoveries,
              replayableKinds: lease.replayableKinds,
            };
            if (!resuming && !recovery.exhausted) run.recoveryCount++;
          }
          if (run.status === "queued" || recovery) {
            run.workerToken = lease.token;
            run.leaseUntil = new Date(now.getTime() + lease.durationMs);
            // Only an expired lease takeover stays running without an FSM transition.
            if (recovery && !resuming) await manager.save(run);
          }
        } else if (
          run.status === "running" &&
          (run.workerToken !== lease.token ||
            !run.leaseUntil ||
            run.leaseUntil <= now)
        ) {
          throw new LeaseLostError("Worker no longer owns this run.");
        }
      }
      return work({
        run,
        recovery,
        resuming,
        lockedAt,
        retry:
          purpose === "claim" && run.retryNode
            ? {
                nodeKey: run.retryNode,
                attempts: await reusedAttempts(manager, run),
              }
            : undefined,
        nodes: async () => {
          const nodes = await manager.find(WorkflowNodeEntity, {
            where: { versionId: run.versionId },
            relations: { outgoing: true },
            order: {
              nodeKey: "ASC",
              outgoing: {
                targetKey: "ASC",
                sourcePort: "ASC",
                targetPort: "ASC",
              },
            },
          });
          // Override only this execution plan. The published node stays immutable.
          if (run.useRunInput) {
            for (const node of nodes)
              if (node.kind === "manual")
                node.config = {
                  ...node.config,
                  json: JSON.stringify(run.input),
                };
          }
          return nodes;
        },
        activeAttempts: () =>
          manager.find(NodeAttemptEntity, {
            where: { runId, status: "running" },
          }),
        async saveAttempt(attempt) {
          await manager.save(NodeAttemptEntity, attempt);
        },
        async saveRun(change) {
          if (change.toStatus !== "waiting") run.resumeAt = null;
          if (run.finishedAt) run.waitNode = null;
          if (change.toStatus !== "running") {
            run.workerToken = null;
            run.leaseUntil = null;
          }
          await manager.save(run);
          await manager.save(WorkflowRunTransitionEntity, change);
          if (change.toStatus === "failed")
            await enqueueFailureHandler(manager, change);
        },
      });
    });
  }
}
