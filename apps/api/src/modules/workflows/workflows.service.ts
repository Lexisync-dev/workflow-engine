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
import { DraftService } from "./services/draft.service";
import { PublicationService } from "./services/publication.service";
import { current } from "./services/version.service";
import { metadata } from "./workflow.mapper";

@Injectable()
export class WorkflowsService {
  constructor(
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(DraftService) private readonly drafts: DraftService,
    @Inject(PublicationService)
    private readonly publication: PublicationService,
  ) {}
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
    return this.drafts.create(body);
  }
  save(id: string, body: PlaygroundDraft & Revision) {
    return this.drafts.save(id, body);
  }
  publish(id: string, revision: number) {
    return this.publication.publish(id, revision);
  }
}
