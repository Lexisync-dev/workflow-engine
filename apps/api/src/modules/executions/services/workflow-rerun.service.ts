import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
} from "@nestjs/common";
import { RerunSchema } from "@workflow/contracts";
import { WorkflowNodeEntity, WorkflowRunEntity } from "@workflow/database";
import { DataSource, In } from "typeorm";
import {
  resolveTriggerInput,
  validateTriggerInput,
} from "../../workflows/workflow.validation";
import { lockPlaygroundRun } from "../queries/run-lock.query";

@Injectable()
export class WorkflowRerunService {
  constructor(@Inject(DataSource) private readonly dataSource: DataSource) {}

  async rerun(workflowId: string, runId: string, body: unknown = {}) {
    const request = RerunSchema.safeParse(body);
    if (!request.success)
      throw new BadRequestException(request.error.issues[0].message);
    const override =
      request.data.input === undefined
        ? undefined
        : validateTriggerInput(request.data.input);
    const run = await this.dataSource.transaction(async (manager) => {
      const source = await lockPlaygroundRun(manager, workflowId, runId);
      const versionId = source.versionId;
      const trigger = await manager.findOneBy(WorkflowNodeEntity, {
        versionId,
        kind: In(["manual", "webhook", "schedule", "errorTrigger"]),
      });
      if (!trigger) throw new ConflictException("This version has no trigger.");
      const input =
        override ?? resolveTriggerInput(source, trigger.config.json);
      return manager.save(
        manager.create(WorkflowRunEntity, {
          versionId,
          rerunOf: source.id,
          useRunInput: true,
          input,
        }),
      );
    });
    return run;
  }
}
