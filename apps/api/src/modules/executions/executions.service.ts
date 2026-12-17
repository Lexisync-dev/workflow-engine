import {
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import {
  localPlayground,
  WorkflowRunEntity,
  WorkflowVersionEntity,
} from "@workflow/database";
import { DataSource, type EntityManager, IsNull, Not } from "typeorm";
import {
  DispatchError,
  RunQueueService,
} from "../../infrastructure/queue/run-queue.service";

import { resultFor } from "./execution.mapper";
import { CancellationService } from "./services/cancellation.service";
import { inspectRun, runPage } from "./services/history.service";
import { RerunService } from "./services/rerun.service";
import { createRetry } from "./services/retry.service";

async function scopedRun(m: EntityManager, id: string) {
  const run = await m.findOneBy(WorkflowRunEntity, {
    id,
    version: { workflow: localPlayground },
  });
  if (!run) throw new NotFoundException("Run not found.");
  return run;
}

@Injectable()
export class ExecutionsService {
  constructor(
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(RunQueueService) private readonly queue: RunQueueService,
    @Inject(CancellationService)
    private readonly cancellation: CancellationService,
    @Inject(RerunService) private readonly reruns: RerunService,
  ) {}

  async enqueue(id: string) {
    const version = await this.db.manager.findOneBy(WorkflowVersionEntity, {
      id,
      workflow: localPlayground,
      publishedAt: Not(IsNull()),
    });
    if (!version)
      throw new NotFoundException("Published workflow version not found.");
    try {
      const run = await this.queue.enqueue(version.id);
      return { runId: run.id, dispatched: true };
    } catch (error) {
      if (error instanceof DispatchError)
        return { runId: error.runId, dispatched: false };
      throw error;
    }
  }

  history(id: string, before?: string) {
    return this.db.transaction("REPEATABLE READ", (m) =>
      runPage(m, id, before),
    );
  }

  inspect(id: string, runId: string) {
    return this.db.transaction("REPEATABLE READ", (m) =>
      inspectRun(m, id, runId),
    );
  }

  cancel(id: string, runId: string) {
    return this.cancellation.cancel(id, runId);
  }
  async rerun(id: string, runId: string, body: unknown = {}) {
    return this.dispatchRun(await this.reruns.rerun(id, runId, body));
  }
  async retryFailed(id: string, runId: string) {
    const retry = await this.db.transaction((m) => createRetry(m, id, runId));
    return this.dispatchRun(retry);
  }
  private async dispatchRun(run: WorkflowRunEntity) {
    if (run.status === "queued") {
      try {
        await this.queue.dispatch(run.id);
      } catch {
        return { runId: run.id, dispatched: false };
      }
    }
    return { runId: run.id, dispatched: true };
  }

  status(id: string) {
    return this.db.transaction("REPEATABLE READ", async (m) =>
      resultFor(m, await scopedRun(m, id)),
    );
  }

  async retry(id: string) {
    const run = await scopedRun(this.db.manager, id);
    if (run.status === "queued") {
      try {
        await this.queue.dispatch(id);
      } catch {
        throw new ServiceUnavailableException(
          "Queue unavailable. Retry delivery when Redis is online.",
        );
      }
    }
    return { runId: id, dispatched: true };
  }
}
