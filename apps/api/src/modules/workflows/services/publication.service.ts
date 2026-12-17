import { ConflictException, Inject, Injectable } from "@nestjs/common";
import { readGraph, WorkflowVersionEntity } from "@workflow/database";
import { DataSource } from "typeorm";
import { metadata } from "../workflow.mapper";
import { validateGraph } from "../workflow.validation";
import { current } from "./version.service";

@Injectable()
export class PublicationService {
  constructor(@Inject(DataSource) private readonly db: DataSource) {}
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
