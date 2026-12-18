import { ConflictException, Inject, Injectable } from "@nestjs/common";
import { readGraph, WorkflowVersionEntity } from "@workflow/database";
import { DataSource } from "typeorm";
import { getCurrentWorkflowVersion } from "../queries/workflow-version.query";
import { mapWorkflowVersion } from "../workflow.mapper";
import { validateGraph } from "../workflow.validation";

@Injectable()
export class WorkflowPublicationService {
  constructor(@Inject(DataSource) private readonly dataSource: DataSource) {}
  publish(workflowId: string, revision: number) {
    return this.dataSource.transaction(async (manager) => {
      const { workflow, version } = await getCurrentWorkflowVersion(
        manager,
        workflowId,
        { revision },
      );
      if (version.publishedAt)
        throw new ConflictException("Already published.");
      validateGraph(await readGraph(manager, version.id));
      await manager.update(WorkflowVersionEntity, version.id, {
        publishedAt: () => "clock_timestamp()",
      });
      workflow.updatedAt = new Date();
      workflow.revision++;
      await manager.save(workflow);
      return { ...mapWorkflowVersion(workflow, version), published: true };
    });
  }
}
