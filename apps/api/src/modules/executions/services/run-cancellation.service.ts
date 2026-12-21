import { ConflictException, Inject, Injectable } from "@nestjs/common";
import { WorkflowRunEntity } from "@workflow/database";
import { DataSource } from "typeorm";
import { RunQueueService } from "../../../infrastructure/queue/run-queue.service";
import { lockPlaygroundRun } from "../queries/run-lock.query";

import { ExecutionEngineService } from "./execution-engine.service";

@Injectable()
export class RunCancellationService {
  constructor(
    @Inject(DataSource) private readonly dataSource: DataSource,
    @Inject(RunQueueService) private readonly queue: RunQueueService,
  ) {}

  async cancel(workflowId: string, runId: string) {
    const waiting = await this.dataSource.transaction(async (manager) => {
      const run = await lockPlaygroundRun(manager, workflowId, runId);
      if (run.status === "cancelled") return false;
      if (
        run.status !== "queued" &&
        run.status !== "running" &&
        run.status !== "waiting"
      )
        throw new ConflictException("This run has already finished.");
      const engine = new ExecutionEngineService(
        manager.getRepository(WorkflowRunEntity),
      );
      await engine.cancel(run.id, { source: "playground" });
      return run.status === "queued" || run.status === "waiting";
    });
    // A job claimed during cleanup will see the terminal state under the same run lock.
    if (waiting) await this.queue.removeWaiting(runId).catch(() => {});
    return { runId, status: "cancelled" };
  }
}
