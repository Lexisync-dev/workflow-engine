import { ConflictException, Inject, Injectable } from "@nestjs/common";
import { WorkflowRunEntity } from "@workflow/database";
import { DataSource } from "typeorm";
import { RunQueueService } from "../../../infrastructure/queue/run-queue.service";
import { lockPlaygroundRun } from "../../workflows/services/version.service";

import { ExecutionEngineService } from "./execution-engine.service";

@Injectable()
export class CancellationService {
  constructor(
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(RunQueueService) private readonly queue: RunQueueService,
  ) {}

  async cancel(id: string, runId: string) {
    const waiting = await this.db.transaction(async (m) => {
      const run = await lockPlaygroundRun(m, id, runId);
      if (run.status === "cancelled") return false;
      if (run.status !== "queued" && run.status !== "running")
        throw new ConflictException("This run has already finished.");
      const engine = new ExecutionEngineService(
        m.getRepository(WorkflowRunEntity),
      );
      await engine.cancel(run.id, { source: "playground" });
      return run.status === "queued";
    });
    // A job claimed during cleanup will see the terminal state under the same run lock.
    if (waiting) await this.queue.removeWaiting(runId).catch(() => {});
    return { runId, status: "cancelled" };
  }
}
