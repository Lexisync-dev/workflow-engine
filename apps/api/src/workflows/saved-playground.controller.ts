import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  ServiceUnavailableException,
} from "@nestjs/common";
import type { PlaygroundDraft, SavedPlayground } from "@workflow/contracts";
import { RerunSchema, type Revision } from "@workflow/contracts";
import { DataSource, type EntityManager, IsNull, Not } from "typeorm";
import { LOCAL_WORKSPACE_ID } from "../database/workspace.entity";
import { DispatchError, RunQueueService } from "../queue/run-queue.service";
import { ExecutionEngineService } from "./execution-engine.service";
import {
  triggerInput,
  validateDraft,
  validateGraph,
  validateTriggerInput,
} from "./playground";
import { inspectRun, runPage } from "./playground-history";
import { createRetry } from "./playground-retry";
import {
  current,
  localPlayground,
  lockPlaygroundRun,
  metadata,
  readGraph,
  resultFor,
  writeGraph,
} from "./playground-store";
import { WorkflowRunEntity } from "./run.entity";
import {
  WorkflowEntity,
  WorkflowNodeEntity,
  WorkflowVersionEntity,
} from "./workflow.entity";

async function scopedRun(m: EntityManager, id: string) {
  const run = await m.findOneBy(WorkflowRunEntity, {
    id,
    version: { workflow: localPlayground },
  });
  if (!run) throw new NotFoundException("Run not found.");
  return run;
}

@Controller("playground")
export class SavedPlaygroundController {
  constructor(
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(RunQueueService) private readonly queue: RunQueueService,
  ) {}

  @Get("workflows")
  list() {
    return this.db.manager.find(WorkflowEntity, {
      select: { id: true, name: true },
      where: localPlayground,
      order: { updatedAt: "DESC", id: "ASC" },
    });
  }

  @Get("workflows/:id")
  load(@Param("id", ParseUUIDPipe) id: string): Promise<SavedPlayground> {
    return this.db.transaction("REPEATABLE READ", async (m) => {
      const { workflow, version } = await current(m, id);
      const latest = await m.findOne(WorkflowRunEntity, {
        select: { id: true },
        where: { versionId: version.id },
        order: { queuedAt: "DESC" },
      });
      return {
        ...metadata(workflow, version),
        ...(await readGraph(m, version.id)),
        runId: latest?.id ?? null,
      };
    });
  }

  @Post("workflows")
  create(@Body() body: PlaygroundDraft) {
    validateDraft(body);
    return this.db.transaction(async (m) => {
      const now = new Date();
      const workflow = await m.save(
        WorkflowEntity,
        m.create(WorkflowEntity, {
          id: crypto.randomUUID(),
          name: body.name.trim(),
          description: "",
          workspaceId: LOCAL_WORKSPACE_ID,
          isPlayground: true,
          revision: 1,
          createdAt: now,
          updatedAt: now,
        }),
      );
      const version = await m.save(
        WorkflowVersionEntity,
        m.create(WorkflowVersionEntity, {
          workflowId: workflow.id,
          versionNo: 1,
        }),
      );
      await writeGraph(m, version.id, body);
      return metadata(workflow, version);
    });
  }

  @Put("workflows/:id")
  save(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: PlaygroundDraft & Revision,
  ) {
    validateDraft(body);
    return this.db.transaction(async (m) => {
      const { workflow, version } = await current(m, id, body);
      const draft = version.publishedAt
        ? await m.save(
            WorkflowVersionEntity,
            m.create(WorkflowVersionEntity, {
              workflowId: id,
              versionNo: version.versionNo + 1,
            }),
          )
        : version;
      if (!version.publishedAt)
        await m.delete(WorkflowNodeEntity, { versionId: draft.id });
      await writeGraph(m, draft.id, body);
      workflow.name = body.name.trim();
      workflow.updatedAt = new Date();
      workflow.revision++;
      await m.save(workflow);
      return metadata(workflow, draft);
    });
  }

  @Post("workflows/:id/publish")
  publish(
    @Param("id", ParseUUIDPipe) id: string,
    @Body("revision") revision: number,
  ) {
    return this.db.transaction(async (m) => {
      const { workflow, version } = await current(m, id, { revision });
      if (version.publishedAt)
        throw new ConflictException("Already published.");
      validateGraph(await readGraph(m, version.id));
      await m.update(WorkflowVersionEntity, version.id, {
        publishedAt: () => "clock_timestamp()",
      });
      workflow.updatedAt = new Date();
      workflow.revision++;
      await m.save(workflow);
      return { ...metadata(workflow, version), published: true };
    });
  }

  @Post("versions/:id/runs")
  async enqueue(@Param("id", ParseUUIDPipe) id: string) {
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

  @Get("workflows/:id/runs")
  history(
    @Param("id", ParseUUIDPipe) id: string,
    @Query("before", new ParseUUIDPipe({ optional: true })) before?: string,
  ) {
    return this.db.transaction("REPEATABLE READ", (m) =>
      runPage(m, id, before),
    );
  }

  @Get("workflows/:id/runs/:runId")
  inspect(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("runId", ParseUUIDPipe) runId: string,
  ) {
    return this.db.transaction("REPEATABLE READ", (m) =>
      inspectRun(m, id, runId),
    );
  }

  @Post("workflows/:id/runs/:runId/cancel")
  @HttpCode(200)
  async cancel(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("runId", ParseUUIDPipe) runId: string,
  ) {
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

  @Post("workflows/:id/runs/:runId/rerun")
  async rerun(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("runId", ParseUUIDPipe) runId: string,
    @Body() body: unknown = {},
  ) {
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

  @Post("workflows/:id/runs/:runId/retry")
  async retryFailed(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("runId", ParseUUIDPipe) runId: string,
  ) {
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

  @Get("runs/:id")
  status(@Param("id", ParseUUIDPipe) id: string) {
    return this.db.transaction("REPEATABLE READ", async (m) =>
      resultFor(m, await scopedRun(m, id)),
    );
  }

  @Post("runs/:id/dispatch")
  async retry(@Param("id", ParseUUIDPipe) id: string) {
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
