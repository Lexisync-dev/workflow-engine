import { Inject, Injectable } from "@nestjs/common";
import type { PlaygroundDraft, Revision } from "@workflow/contracts";
import {
  LOCAL_WORKSPACE_ID,
  WorkflowEntity,
  WorkflowNodeEntity,
  WorkflowVersionEntity,
  writeGraph,
} from "@workflow/database";
import { DataSource } from "typeorm";
import { metadata } from "../workflow.mapper";
import { validateDraft } from "../workflow.validation";
import { current } from "./version.service";

@Injectable()
export class DraftService {
  constructor(@Inject(DataSource) private readonly db: DataSource) {}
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
}
