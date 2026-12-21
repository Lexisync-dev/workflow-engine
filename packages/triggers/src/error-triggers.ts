import type { ErrorTriggerStatus, TriggerAction } from "@workflow/contracts";
import {
  findWorkflow,
  latestVersion,
  WorkflowErrorHandlerEntity,
  WorkflowNodeEntity,
  WorkflowScheduleEntity,
  WorkflowTriggerEntity,
  WorkflowVersionEntity,
} from "@workflow/database";
import {
  type DataSource,
  type EntityManager,
  IsNull,
  Not,
  QueryFailedError,
} from "typeorm";
import { TriggerError } from "./event";

async function status(
  manager: EntityManager,
  workflowId: string,
): Promise<ErrorTriggerStatus> {
  const link = await manager.findOneBy(WorkflowErrorHandlerEntity, {
    workflowId,
  });
  const version = link
    ? await manager.findOneByOrFail(WorkflowVersionEntity, {
        id: link.activeVersionId,
      })
    : null;
  return {
    activeVersionId: version?.id ?? null,
    activeVersionNo: version?.versionNo ?? null,
    sourceWorkflowId: link?.sourceWorkflowId ?? null,
  };
}

export class ErrorTriggers {
  constructor(private readonly db: DataSource) {}
  async status(workflowId: string) {
    if (!(await findWorkflow(this.db.manager, workflowId, false)))
      throw new TriggerError(404, "Workflow not found.");
    return status(this.db.manager, workflowId);
  }
  async change(workflowId: string, action: TriggerAction) {
    try {
      return await this.db.transaction(async (manager) => {
        const workflow = await findWorkflow(manager, workflowId, true);
        if (!workflow) throw new TriggerError(404, "Workflow not found.");
        const current = await status(manager, workflowId);
        if (
          workflow.revision !== action.revision ||
          current.activeVersionId !== action.activeVersionId
        )
          throw new TriggerError(
            409,
            "Workflow or trigger changed. Refresh before trying again.",
          );
        if (action.action === "deactivate") {
          await manager.delete(WorkflowErrorHandlerEntity, { workflowId });
        } else {
          const version = await latestVersion(manager, workflowId, true);
          if (!version.publishedAt)
            throw new TriggerError(409, "Publish before activating.");
          const trigger = await manager.findOneBy(WorkflowNodeEntity, {
            versionId: version.id,
            kind: "errorTrigger",
          });
          const sourceWorkflowId = trigger?.config.sourceWorkflowId;
          if (
            typeof sourceWorkflowId !== "string" ||
            workflowId === sourceWorkflowId ||
            !(await findWorkflow(manager, sourceWorkflowId, false))
          )
            throw new TriggerError(
              400,
              "Choose another workflow as the failure source.",
            );
          const active = { workflowId, activeVersionId: Not(IsNull()) };
          if (
            (await manager.existsBy(WorkflowScheduleEntity, active)) ||
            (await manager.existsBy(WorkflowTriggerEntity, active))
          )
            throw new TriggerError(
              409,
              "Deactivate the schedule or webhook first.",
            );
          await manager.save(WorkflowErrorHandlerEntity, {
            workflowId,
            sourceWorkflowId,
            activeVersionId: version.id,
          });
        }
        return status(manager, workflowId);
      });
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        error.driverError.code === "23505"
      )
        throw new TriggerError(
          409,
          "This source already has an active error handler.",
        );
      throw error;
    }
  }
  // Publish until a worker claims the queued row. The queue and locked run claim tolerate duplicates.
  async dispatchPending(dispatch: (id: string) => Promise<void>) {
    const rows: { id: string }[] = await this.db.query(
      `SELECT id FROM workflow_runs WHERE status='queued' AND error_of IS NOT NULL ORDER BY queued_at,id LIMIT 100`,
    );
    await Promise.all(rows.map(({ id }) => dispatch(id)));
  }
}
