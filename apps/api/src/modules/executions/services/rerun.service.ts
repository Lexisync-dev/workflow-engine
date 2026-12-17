import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
} from "@nestjs/common";
import { RerunSchema } from "@workflow/contracts";
import { WorkflowNodeEntity, WorkflowRunEntity } from "@workflow/database";
import { DataSource } from "typeorm";
import { lockPlaygroundRun } from "../../workflows/services/version.service";

import {
  triggerInput,
  validateTriggerInput,
} from "../../workflows/workflow.validation";

@Injectable()
export class RerunService {
  constructor(@Inject(DataSource) private readonly db: DataSource) {}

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
    return run;
  }
}
