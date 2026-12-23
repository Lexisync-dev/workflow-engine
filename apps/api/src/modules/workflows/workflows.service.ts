import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type {
  Delivery,
  PlaygroundDraft,
  PlaygroundEntry,
  Revision,
  SavedPlayground,
  WorkflowHistory,
  WorkflowOrganization,
} from "@workflow/contracts";
import { portable, type TemplateEntry } from "@workflow/contracts";
import {
  findWorkflow,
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
  dependencies(): Promise<import("@workflow/contracts").Dependency[]> {
    return this.dataSource.query(
      `
SELECT w.id AS "workflowId",w.name AS workflow,v.version_no AS version,
COALESCE(v.id IN (t.active_version_id,s.active_version_id,h.active_version_id),false) AS active,
n.node_key AS node,n.kind,c.id AS "credentialId",c.name AS credential,src.id AS "sourceId",src.name AS source,
CASE WHEN n.kind='errorTrigger' THEN src.id IS NULL
WHEN n.kind='webhook' OR (n.kind='httpRequest' AND COALESCE(n.config->>'credentialId','')<>'')
THEN c.id IS NULL OR c.revoked_at IS NOT NULL OR ((n.kind='webhook')<>(c.kind='webhook')) ELSE false END AS broken
FROM workflows w
LEFT JOIN workflow_triggers t ON t.workflow_id=w.id
LEFT JOIN workflow_schedules s ON s.workflow_id=w.id
LEFT JOIN workflow_error_handlers h ON h.workflow_id=w.id
JOIN workflow_versions v ON v.workflow_id=w.id AND
(v.id IN (t.active_version_id,s.active_version_id,h.active_version_id) OR v.version_no=(SELECT max(version_no) FROM workflow_versions WHERE workflow_id=w.id))
JOIN workflow_nodes n ON n.version_id=v.id AND n.kind IN ('webhook','errorTrigger','manual','schedule','httpRequest')
LEFT JOIN credentials c ON n.kind IN ('webhook','httpRequest') AND c.workspace_id=w.workspace_id AND c.id::text=n.config->>'credentialId'
LEFT JOIN workflows src ON n.kind='errorTrigger' AND src.id::text=n.config->>'sourceWorkflowId' AND src.workspace_id=w.workspace_id AND src.archived_at IS NULL AND src.is_playground
WHERE w.workspace_id=$1 AND w.is_playground AND w.archived_at IS NULL
ORDER BY w.name,w.id,v.version_no DESC,n.node_key`,
      [localPlayground.workspaceId],
    );
  }
  templates(): Promise<TemplateEntry[]> {
    return this.dataSource.query(
      `SELECT id,category,snapshot#>>'{draft,name}' AS name,jsonb_array_length(snapshot#>'{draft,nodes}') AS nodes,(SELECT count(*)::int FROM jsonb_array_elements(snapshot#>'{draft,nodes}') n WHERE n#>>'{config,credentialId}'='@choose') AS credentials FROM workflow_templates WHERE workspace_id=$1 ORDER BY created_at DESC,id`,
      [localPlayground.workspaceId],
    );
  }
  async template(id: string) {
    const [row] = await this.dataSource.query(
      "SELECT snapshot FROM workflow_templates WHERE workspace_id=$1 AND id=$2",
      [localPlayground.workspaceId, id],
    );
    if (!row) throw new NotFoundException();
    return row.snapshot;
  }
  async removeTemplate(id: string) {
    const [row] = await this.dataSource.query(
      "WITH removed AS (DELETE FROM workflow_templates WHERE workspace_id=$1 AND id=$2 RETURNING id) SELECT id FROM removed",
      [localPlayground.workspaceId, id],
    );
    if (!row) throw new NotFoundException();
    return row;
  }
  async createTemplate(
    id: string,
    body: { revision: number; name: string; category: string },
  ) {
    const saved = await this.load(id);
    if (saved.revision !== body.revision)
      throw new ConflictException("Workflow changed. Refresh first.");
    const [row] = await this.dataSource.query(
      "INSERT INTO workflow_templates(workspace_id,category,snapshot) VALUES ($1,$2,$3) RETURNING id",
      [
        localPlayground.workspaceId,
        body.category.trim(),
        portable({ ...saved, name: body.name.trim() }),
      ],
    );
    return row;
  }
  async deliveries(id: string): Promise<Delivery[]> {
    if (!(await findWorkflow(this.dataSource.manager, id, false)))
      throw new NotFoundException("Workflow not found.");
    return this.dataSource.query(
      `SELECT r.id,r.status,r.queued_at AS "queuedAt", v.version_no AS version, CASE WHEN e.run_id IS NOT NULL THEN 'Webhook' WHEN s.run_id IS NOT NULL THEN 'Schedule' ELSE 'Error' END AS kind FROM workflow_runs r JOIN workflow_versions v ON v.id=r.version_id LEFT JOIN workflow_trigger_events e ON e.run_id=r.id LEFT JOIN workflow_schedule_occurrences s ON s.run_id=r.id WHERE v.workflow_id=$1 AND (e.run_id IS NOT NULL OR s.run_id IS NOT NULL OR r.error_of IS NOT NULL) ORDER BY r.queued_at DESC,r.id DESC LIMIT 20`,
      [id],
    );
  }
  organize(id: string, body: WorkflowOrganization) {
    return this.dataSource.transaction(async (manager) => {
      const workflow = await findWorkflow(manager, id, true);
      if (!workflow) throw new NotFoundException("Workflow not found.");
      if ((workflow.organization?.revision ?? 0) !== body.revision)
        throw new ConflictException(
          "Organization changed. Refresh the library and try again.",
        );
      const organization = {
        revision: body.revision + 1,
        folder: body.folder.trim(),
        tags: [...new Set(body.tags.map((t) => t.trim()))],
        favorite: body.favorite,
      };
      await manager.update(WorkflowEntity, { id }, { organization });
      return organization;
    });
  }
  async list(): Promise<PlaygroundEntry[]> {
    const rows = await this.dataSource.manager
      .createQueryBuilder(WorkflowEntity, "w")
      .innerJoin(
        WorkflowVersionEntity,
        "v",
        "v.workflow_id=w.id AND v.version_no=(SELECT max(latest.version_no) FROM workflow_versions latest WHERE latest.workflow_id=w.id)",
      )
      .leftJoin("workflow_triggers", "t", "t.workflow_id=w.id")
      .leftJoin("workflow_schedules", "s", "s.workflow_id=w.id")
      .leftJoin("workflow_error_handlers", "h", "h.workflow_id=w.id")
      .leftJoin(
        WorkflowVersionEntity,
        "a",
        "a.workflow_id=w.id AND a.id=COALESCE(t.active_version_id,s.active_version_id,h.active_version_id)",
      )
      .where(localPlayground)
      .select("w.id", "id")
      .addSelect("w.organization", "organization")
      .addSelect("w.name", "name")
      .addSelect("w.revision", "revision")
      .addSelect("w.updatedAt", "updatedAt")
      .addSelect("v.versionNo", "versionNo")
      .addSelect("v.published", "published")
      .addSelect("a.versionNo", "activeVersionNo")
      .addSelect(
        "(SELECT n.kind FROM workflow_nodes n WHERE n.version_id=v.id AND n.kind IN ('manual','webhook','schedule','errorTrigger') ORDER BY n.node_key LIMIT 1)",
        "trigger",
      )
      .orderBy("w.updatedAt", "DESC")
      .addOrderBy("w.id", "ASC")
      .getRawMany<Omit<PlaygroundEntry, "updatedAt"> & { updatedAt: Date }>();
    return rows.map((row) => ({
      ...row,
      updatedAt: row.updatedAt.toISOString(),
    }));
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

  rename(id: string, name: string, revision: number) {
    return this.dataSource.transaction(async (manager) => {
      const { workflow, version } = await getCurrentWorkflowVersion(
        manager,
        id,
        { revision },
      );
      workflow.name = name.trim();
      workflow.updatedAt = new Date();
      workflow.revision++;
      await manager.save(workflow);
      return mapWorkflowVersion(workflow, version);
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
