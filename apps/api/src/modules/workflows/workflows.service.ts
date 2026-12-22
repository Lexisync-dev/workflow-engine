import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import type {
  PlaygroundDraft,
  Revision,
  SavedPlayground,
  WorkflowHistory,
} from "@workflow/contracts";
import {
  localPlayground,
  readGraph,
  WorkflowEntity,
  WorkflowRunEntity,
  WorkflowVersionEntity,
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

  history(workflowId: string): Promise<WorkflowHistory> {
    return this.dataSource.transaction("REPEATABLE READ", async (manager) => {
      const { workflow, version } = await getCurrentWorkflowVersion(
        manager,
        workflowId,
      );
      const rows = await manager.find(WorkflowVersionEntity, {
        select: {
          id: true,
          versionNo: true,
          createdAt: true,
          publishedAt: true,
        },
        where: { workflowId },
        order: { versionNo: "DESC" },
      });
      return {
        current: mapWorkflowVersion(workflow, version),
        versions: rows.map(({ id, versionNo, createdAt, publishedAt }) => ({
          id,
          versionNo,
          createdAt: createdAt.toISOString(),
          publishedAt: publishedAt?.toISOString() ?? null,
        })),
      };
    });
  }

  snapshot(workflowId: string, versionId: string): Promise<SavedPlayground> {
    return this.dataSource.transaction("REPEATABLE READ", async (manager) => {
      const { workflow } = await getCurrentWorkflowVersion(manager, workflowId);
      const version = await manager.findOneBy(WorkflowVersionEntity, {
        id: versionId,
        workflowId,
      });
      if (!version) throw new NotFoundException("Version not found.");
      return {
        ...mapWorkflowVersion(workflow, version),
        ...(await readGraph(manager, version.id)),
        annotations: version.annotations,
        runId: null,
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
