import { Inject, Injectable } from "@nestjs/common";
import type {
  PlaygroundDraft,
  Revision,
  SavedPlayground,
} from "@workflow/contracts";
import {
  localPlayground,
  readGraph,
  WorkflowEntity,
  WorkflowRunEntity,
} from "@workflow/database";
import { DataSource } from "typeorm";
import { getCurrentWorkflowVersion } from "./queries/workflow-version.query";
import { WorkflowDraftService } from "./services/workflow-draft.service";
import { WorkflowPublicationService } from "./services/workflow-publication.service";
import { mapWorkflowVersion } from "./workflow.mapper";

@Injectable()
export class WorkflowsService {
  constructor(
    @Inject(DataSource) private readonly dataSource: DataSource,
    @Inject(WorkflowDraftService) private readonly drafts: WorkflowDraftService,
    @Inject(WorkflowPublicationService)
    private readonly publication: WorkflowPublicationService,
  ) {}
  list() {
    return this.dataSource.manager.find(WorkflowEntity, {
      select: { id: true, name: true },
      where: localPlayground,
      order: { updatedAt: "DESC", id: "ASC" },
    });
  }

  load(workflowId: string): Promise<SavedPlayground> {
    return this.dataSource.transaction("REPEATABLE READ", async (manager) => {
      const { workflow, version } = await getCurrentWorkflowVersion(
        manager,
        workflowId,
      );
      const latest = await manager.findOne(WorkflowRunEntity, {
        select: { id: true },
        where: { versionId: version.id },
        order: { queuedAt: "DESC" },
      });
      return {
        ...mapWorkflowVersion(workflow, version),
        ...(await readGraph(manager, version.id)),
        annotations: version.annotations,
        runId: latest?.id ?? null,
      };
    });
  }

  create(body: PlaygroundDraft) {
    return this.drafts.create(body);
  }
  save(workflowId: string, body: PlaygroundDraft & Revision) {
    return this.drafts.save(workflowId, body);
  }
  publish(workflowId: string, revision: number) {
    return this.publication.publish(workflowId, revision);
  }
}
