import type { ScheduleAction, ScheduleStatus } from "@workflow/contracts";
import {
  findWorkflow,
  latestVersion,
  ScheduleOccurrenceEntity,
  WorkflowErrorHandlerEntity,
  WorkflowNodeEntity,
  WorkflowRunEntity,
  WorkflowScheduleEntity,
  WorkflowTriggerEntity,
  WorkflowVersionEntity,
} from "@workflow/database";
import { scheduleInput, scheduleTimes } from "@workflow/node-definitions";
import {
  type DataSource,
  type EntityManager,
  IsNull,
  LessThanOrEqual,
  Not,
} from "typeorm";
import { TriggerError } from "./event";

async function settings(manager: EntityManager, versionId: string) {
  const node = await manager.findOneBy(WorkflowNodeEntity, {
    versionId,
    kind: "schedule",
  });
  if (!node) throw new TriggerError(400, "Choose Schedule Trigger first.");
  return node.config;
}

async function status(
  manager: EntityManager,
  workflowId: string,
): Promise<ScheduleStatus> {
  const schedule = await manager.findOneBy(WorkflowScheduleEntity, {
    workflowId,
  });
  const active = schedule?.activeVersionId
    ? await manager.findOneBy(WorkflowVersionEntity, {
        id: schedule.activeVersionId,
      })
    : null;
  const last = await manager.findOne(ScheduleOccurrenceEntity, {
    where: { workflowId },
    order: { scheduledAt: "DESC" },
  });
  const run = last
    ? await manager.findOne(WorkflowRunEntity, {
        where: { id: last.runId },
        select: { startedAt: true },
      })
    : null;
  return {
    lastStartedAt: run?.startedAt?.toISOString() ?? null,
    activeVersionId: active?.id ?? null,
    activeVersionNo: active?.versionNo ?? null,
    nextAt: schedule?.nextAt?.toISOString() ?? null,
    lastScheduledAt: last?.scheduledAt.toISOString() ?? null,
    lastRunId: last?.runId ?? null,
  };
}

export class Schedules {
  constructor(private readonly db: DataSource) {}
  async status(workflowId: string) {
    if (!(await findWorkflow(this.db.manager, workflowId, false)))
      throw new TriggerError(404, "Workflow not found.");
    return status(this.db.manager, workflowId);
  }
  async change(workflowId: string, action: ScheduleAction) {
    return this.db.transaction(async (manager) => {
      const workflow = await findWorkflow(manager, workflowId, true);
      if (!workflow) throw new TriggerError(404, "Workflow not found.");
      const row =
        (await manager.findOneBy(WorkflowScheduleEntity, { workflowId })) ??
        manager.create(WorkflowScheduleEntity, { workflowId });
      if (
        workflow.revision !== action.revision ||
        (row.activeVersionId ?? null) !== action.activeVersionId
      )
        throw new TriggerError(
          409,
          "Workflow or schedule changed. Refresh before trying again.",
        );
      if (action.action === "deactivate") {
        row.nextAt = null;
        row.activeVersionId = null;
      } else {
        if (await manager.existsBy(WorkflowErrorHandlerEntity, { workflowId }))
          throw new TriggerError(409, "Deactivate the error trigger first.");
        const version = await latestVersion(manager, workflowId, true);
        if (!version.publishedAt)
          throw new TriggerError(409, "Publish before activating.");
        if (
          await manager.existsBy(WorkflowTriggerEntity, {
            workflowId,
            activeVersionId: Not(IsNull()),
          })
        )
          throw new TriggerError(409, "Deactivate the webhook first.");
        if (row.activeVersionId !== version.id) {
          const config = await settings(manager, version.id);
          row.nextAt = scheduleTimes(config, new Date(), 1)[0];
          row.activeVersionId = version.id;
        }
      }
      await manager.save(row);
      return status(manager, workflowId);
    });
  }

  // Activation and each tick take the same workflow lock. Recheck after waiting.
  async admitDue(now = new Date()) {
    const due = await this.db.manager.find(WorkflowScheduleEntity, {
      where: { nextAt: LessThanOrEqual(now) },
      order: { nextAt: "ASC" },
      take: 100,
    });
    const errors: unknown[] = [];
    for (const { workflowId } of due) {
      try {
        await this.db.transaction(async (manager) => {
          if (!(await findWorkflow(manager, workflowId, true))) return;
          const row = await manager.findOneBy(WorkflowScheduleEntity, {
            workflowId,
          });
          if (!row?.activeVersionId || !row.nextAt || row.nextAt > now) return;
          const config = await settings(manager, row.activeVersionId);
          const scheduledAt = row.nextAt;
          // Admit one overdue occurrence, skipping intervening ticks after downtime.
          row.nextAt = scheduleTimes(config, now, 1)[0];
          const run = await manager.save(
            manager.create(WorkflowRunEntity, {
              versionId: row.activeVersionId,
              input: scheduleInput(config, scheduledAt, "scheduled"),
              useRunInput: true,
            }),
          );
          await manager.insert(ScheduleOccurrenceEntity, {
            workflowId,
            scheduledAt,
            runId: run.id,
          });
          await manager.save(row);
        });
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length)
      throw new AggregateError(errors, "Could not admit all due schedules.");
  }

  // A crash between PostgreSQL commit and queue acknowledgement leaves a retryable row.
  async dispatchPending(dispatch: (runId: string) => Promise<void>) {
    const pending = await this.db.manager.find(ScheduleOccurrenceEntity, {
      where: { dispatchedAt: IsNull() },
      order: { scheduledAt: "ASC" },
      take: 100,
    });
    for (const { runId } of pending) {
      if (
        await this.db.manager.existsBy(WorkflowRunEntity, {
          id: runId,
          status: "queued",
        })
      )
        await dispatch(runId);
      await this.db.manager.update(
        ScheduleOccurrenceEntity,
        { runId, dispatchedAt: IsNull() },
        { dispatchedAt: new Date() },
      );
    }
  }
}
