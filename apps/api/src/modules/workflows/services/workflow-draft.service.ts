import { Inject, Injectable } from "@nestjs/common";
import {
  type PlaygroundDraft,
  pruneGroups,
  type Revision,
} from "@workflow/contracts";
import {
  LOCAL_WORKSPACE_ID,
  WorkflowEntity,
  WorkflowNodeEntity,
  WorkflowVersionEntity,
  writeGraph,
} from "@workflow/database";
import { DataSource } from "typeorm";
import { getCurrentWorkflowVersion } from "../queries/workflow-version.query";
import { mapWorkflowVersion } from "../workflow.mapper";
import { validateDraft } from "../workflow.validation";

@Injectable()
export class WorkflowDraftService {
  constructor(@Inject(DataSource) private readonly dataSource: DataSource) {}
  create(body: PlaygroundDraft) {
    validateDraft(body);
    return this.dataSource.transaction(async (manager) => {
      const now = new Date();
      const workflow = await manager.save(
        WorkflowEntity,
        manager.create(WorkflowEntity, {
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
      const version = await manager.save(
        WorkflowVersionEntity,
        manager.create(WorkflowVersionEntity, {
          workflowId: workflow.id,
          versionNo: 1,
          annotations: body.annotations ?? [],
        }),
      );
      await writeGraph(manager, version.id, body);
      return mapWorkflowVersion(workflow, version);
    });
  }

  save(workflowId: string, body: PlaygroundDraft & Revision) {
    validateDraft(body);
    return this.dataSource.transaction(async (manager) => {
      const { workflow, version } = await getCurrentWorkflowVersion(
        manager,
        workflowId,
        body,
      );
      const annotations =
        body.annotations ?? pruneGroups(version.annotations, body.nodes);
      const draft = version.publishedAt
        ? await manager.save(
            WorkflowVersionEntity,
            manager.create(WorkflowVersionEntity, {
              workflowId,
              versionNo: version.versionNo + 1,
              annotations,
            }),
          )
        : version;
      if (!version.publishedAt) {
        await manager.update(WorkflowVersionEntity, draft.id, { annotations });
        await manager.delete(WorkflowNodeEntity, { versionId: draft.id });
      }
      await writeGraph(manager, draft.id, body);
      workflow.name = body.name.trim();
      workflow.updatedAt = new Date();
      workflow.revision++;
      await manager.save(workflow);
      return mapWorkflowVersion(workflow, draft);
    });
  }
}
