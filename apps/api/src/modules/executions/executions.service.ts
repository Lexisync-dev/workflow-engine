import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import type { ExecutionFilters } from "@workflow/contracts";
import {
  localPlayground,
  WorkflowNodeEntity,
  WorkflowRunEntity,
  WorkflowVersionEntity,
} from "@workflow/database";
import { scheduleInput } from "@workflow/node-definitions";
import { DataSource, type EntityManager, IsNull, Not } from "typeorm";
import {
  DispatchError,
  RunQueueService,
} from "../../infrastructure/queue/run-queue.service";
import { createRetryRun } from "./commands/retry-run.command";
import { mapExecutionResult } from "./execution.mapper";
import { analytics } from "./queries/analytics.query";
import {
  inspectRun,
  listRunHistory,
  listWorkspaceRuns,
} from "./queries/run-history.query";
import { RunCancellationService } from "./services/run-cancellation.service";
import { WorkflowRerunService } from "./services/workflow-rerun.service";

async function getPlaygroundRun(manager: EntityManager, runId: string) {
  const run = await manager.findOneBy(WorkflowRunEntity, {
    id: runId,
    version: { workflow: localPlayground },
  });
  if (!run) throw new NotFoundException("Run not found.");
  return run;
}

@Injectable()
export class ExecutionsService {
  constructor(
    @Inject(DataSource) private readonly dataSource: DataSource,
    @Inject(RunQueueService) private readonly queue: RunQueueService,
    @Inject(RunCancellationService)
    private readonly cancellation: RunCancellationService,
    @Inject(WorkflowRerunService) private readonly reruns: WorkflowRerunService,
  ) {}

  async enqueue(
    versionId: string,
    breakpoints?: string[],
    debugPolicy?: { field?: string; equals?: string; onFailure?: boolean },
  ) {
    const version = await this.dataSource.manager.findOneBy(
      WorkflowVersionEntity,
      {
        id: versionId,
        workflow: localPlayground,
        publishedAt: Not(IsNull()),
      },
    );
    if (!version)
      throw new NotFoundException("Published workflow version not found.");
    if (
      await this.dataSource.manager.existsBy(WorkflowNodeEntity, {
        versionId,
        kind: "webhook",
      })
    )
      throw new ConflictException(
        "Send an event to the active webhook to start this workflow.",
      );
    if (
      await this.dataSource.manager.existsBy(WorkflowNodeEntity, {
        versionId,
        kind: "errorTrigger",
      })
    )
      throw new ConflictException(
        "Activate the error trigger and run its source workflow.",
      );
    if (breakpoints) {
      if (
        (!breakpoints.length && !debugPolicy?.onFailure) ||
        Boolean(debugPolicy?.field) !== (debugPolicy?.equals !== undefined)
      )
        throw new BadRequestException(
          "Select a breakpoint or break on failure and provide both condition fields.",
        );
      const nodes = await this.dataSource.manager.findBy(WorkflowNodeEntity, {
        versionId,
      });
      if (
        breakpoints.some(
          (key) => !nodes.some((n) => n.nodeKey === key && n.kind !== "wait"),
        )
      )
        throw new ConflictException("Choose existing nodes other than Wait.");
    }
    try {
      const timer = await this.dataSource.manager.findOneBy(
        WorkflowNodeEntity,
        { versionId, kind: "schedule" },
      );
      const run = await this.queue.enqueue(
        version.id,
        timer ? scheduleInput(timer.config, new Date(), "manual") : null,
        breakpoints,
        debugPolicy,
      );
      return { runId: run.id, dispatched: true };
    } catch (error) {
      if (error instanceof DispatchError)
        return { runId: error.runId, dispatched: false };
      throw error;
    }
  }

  async release(id: string, nodeKey: string, step = false, failure = false) {
    const run = await getPlaygroundRun(this.dataSource.manager, id);
    const changed = await this.dataSource.manager
      .createQueryBuilder()
      .update(WorkflowRunEntity)
      .set({
        stepPending: step && !failure,
        breakpoints: () => "array_remove(breakpoints,:key)",
        resumeAt: () => "clock_timestamp()",
      })
      .where(
        "id=:id AND status='waiting' AND wait_node=:key AND :key=ANY(breakpoints) AND ((debug_policy->'failed') IS NOT NULL)=:failure",
        { id: run.id, key: nodeKey, failure },
      )
      .execute();
    if (changed.affected !== 1)
      throw new ConflictException("This breakpoint is no longer active.");
    // Only the scheduler and leased worker may perform the resume transition.
    return { runId: id };
  }
  analytics(from: string, until: string) {
    return analytics(this.dataSource, from, until);
  }
  workspace(filters: ExecutionFilters) {
    return listWorkspaceRuns(this.dataSource.manager, filters);
  }
  history(workflowId: string, before?: string) {
    return this.dataSource.transaction("REPEATABLE READ", (manager) =>
      listRunHistory(manager, workflowId, before),
    );
  }

  inspect(workflowId: string, runId: string) {
    return this.dataSource.transaction("REPEATABLE READ", (manager) =>
      inspectRun(manager, workflowId, runId),
    );
  }

  cancel(workflowId: string, runId: string) {
    return this.cancellation.cancel(workflowId, runId);
  }
  async rerun(workflowId: string, runId: string, body: unknown = {}) {
    return this.dispatchRun(await this.reruns.rerun(workflowId, runId, body));
  }
  async retryFailed(workflowId: string, runId: string) {
    const retry = await this.dataSource.transaction((manager) =>
      createRetryRun(manager, workflowId, runId),
    );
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

  status(runId: string) {
    return this.dataSource.transaction("REPEATABLE READ", async (manager) =>
      mapExecutionResult(manager, await getPlaygroundRun(manager, runId)),
    );
  }

  async retry(runId: string) {
    const run = await getPlaygroundRun(this.dataSource.manager, runId);
    if (run.status === "queued") {
      try {
        await this.queue.dispatch(runId);
      } catch {
        throw new ServiceUnavailableException(
          "Queue unavailable. Retry delivery when Redis is online.",
        );
      }
    }
    return { runId, dispatched: true };
  }
}
