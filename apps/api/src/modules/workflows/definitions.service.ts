import { ConflictException, Inject, Injectable } from "@nestjs/common";
import type {
  PlaygroundDraft,
  Revision,
  SavedPlayground,
} from "@workflow/contracts";
import {
  LOCAL_WORKSPACE_ID,
  WorkflowEntity,
  WorkflowNodeEntity,
  WorkflowRunEntity,
  WorkflowVersionEntity,
} from "@workflow/database";
import { DataSource } from "typeorm";
import { validateDraft, validateGraph } from "./playground";
import {
  current,
  localPlayground,
  metadata,
  readGraph,
  writeGraph,
} from "./playground-store";
@Injectable()
export class DefinitionsService {
  constructor(@Inject(DataSource) private readonly db: DataSource) {}
  list() {
    return this.db.manager.find(WorkflowEntity, {
      select: { id: true, name: true },
      where: localPlayground,
      order: { updatedAt: "DESC", id: "ASC" },
    });
  }

  load(id: string): Promise<SavedPlayground> {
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

  create(body: PlaygroundDraft) {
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

  save(id: string, body: PlaygroundDraft & Revision) {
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

  publish(id: string, revision: number) {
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
}
