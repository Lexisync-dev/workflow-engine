import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { RerunSchema } from "@workflow/contracts";
import {
  WorkflowNodeEntity,
  WorkflowRunEntity,
  WorkflowVersionEntity,
} from "@workflow/database";
import { DataSource, type EntityManager, IsNull, Not } from "typeorm";
import { triggerInput, validateTriggerInput } from "../workflows/playground";
import {
  localPlayground,
  lockPlaygroundRun,
} from "../workflows/playground-store";
import { ExecutionEngineService } from "./execution-engine.service";
import { inspectRun, runPage } from "./playground-history";
import { createRetry } from "./playground-retry";
import { DispatchError, RunQueueService } from "./run-queue.service";
import { resultFor } from "./run-result";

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

  async rerun(id: string, runId: string, body: unknown = {}) {
    const request = RerunSchema.safeParse(body);
    if (!request.success)
      throw new BadRequestException(request.error.issues[0].message);
    const override =
      request.data.input === undefined
        ? undefined
        : validateTriggerInput(request.data.input);
    const run = await this.db.transaction(async (m) => {
      const source = await lockPlaygroundRun(m, id, runId);
      const versionId = source.versionId;
      const trigger = await m.findOneBy(WorkflowNodeEntity, {
        versionId,
        kind: "manual",
      });
      if (!trigger)
        throw new ConflictException("This version has no manual trigger.");
      const input = override ?? triggerInput(source, trigger.config.json);
      return m.save(
        m.create(WorkflowRunEntity, {
          versionId,
          rerunOf: source.id,
          useRunInput: true,
          input,
        }),
      );
    });
    return this.dispatchRun(run);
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
