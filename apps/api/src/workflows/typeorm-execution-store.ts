import { NotFoundException } from "@nestjs/common";
import type {
  ExecutionStore,
  RunRecord,
  RunTransaction,
} from "@workflow/engine";
import type { Repository } from "typeorm";
import { NodeAttemptEntity, WorkflowRunEntity } from "./run.entity";
import { WorkflowRunTransitionEntity } from "./run-transition.entity";
import { WorkflowNodeEntity } from "./workflow.entity";

export class TypeOrmExecutionStore
  implements ExecutionStore<WorkflowRunEntity>
{
  constructor(private readonly runs: Repository<WorkflowRunEntity>) {}

  create(run: Omit<RunRecord, "id">) {
    return this.runs.save(this.runs.create(run));
  }

  withRun<T>(
    runId: string,
    work: (tx: RunTransaction<WorkflowRunEntity>) => Promise<T>,
  ): Promise<T> {
    return this.runs.manager.transaction(async (manager) => {
      const run = await manager.findOne(WorkflowRunEntity, {
        where: { id: runId },
        lock: { mode: "pessimistic_write" },
      });
      if (!run) throw new NotFoundException("Workflow run not found");
      return work({
        run,
        nodes: () =>
          manager.find(WorkflowNodeEntity, {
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
          }),
        activeAttempts: () =>
          manager.find(NodeAttemptEntity, {
            where: { runId, status: "running" },
          }),
        async saveAttempt(attempt) {
          await manager.save(NodeAttemptEntity, attempt);
        },
        async saveRun(change) {
          await manager.save(run);
          await manager.save(WorkflowRunTransitionEntity, change);
        },
      });
    });
  }
}
