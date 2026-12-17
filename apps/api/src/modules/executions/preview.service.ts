import { Inject, Injectable } from "@nestjs/common";
import type { PlaygroundGraph, PlaygroundResult } from "@workflow/contracts";
import { WorkflowRunEntity, WorkflowVersionEntity } from "@workflow/database";
import { previewHandlers } from "@workflow/nodes";
import { DataSource } from "typeorm";
import { insertWorkflow } from "../legacy-prompts/prompt-graph";
import { validateGraph } from "../workflows/playground";
import { writeGraph } from "../workflows/playground-store";
import { ExecutionEngineService } from "./execution-engine.service";
import { resultFor } from "./run-result";

@Injectable()
export class PreviewService {
  constructor(@Inject(DataSource) private readonly db: DataSource) {}

  async run(body: PlaygroundGraph): Promise<PlaygroundResult> {
    validateGraph(body);
    // Only local, side-effect-free handlers may run in this rollback-only preview.
    const runner = this.db.createQueryRunner();
    try {
      await runner.startTransaction();
      const m = runner.manager;
      const workflowId = crypto.randomUUID();
      const now = new Date().toISOString();
      await insertWorkflow(m, {
        id: workflowId,
        name: "Workflow preview",
        description: "",
        steps: [],
        createdAt: now,
        updatedAt: now,
      });
      const { id: versionId } = await m.findOneByOrFail(WorkflowVersionEntity, {
        workflowId,
      });
      await writeGraph(m, versionId, {
        name: "Workflow preview",
        edges: body.edges,
        nodes: body.nodes.map(({ id, kind, config }) => ({
          id,
          kind,
          config,
          x: 0,
          y: 0,
          label: "",
        })),
      });
      await m.update(WorkflowVersionEntity, versionId, {
        publishedAt: new Date(now),
      });
      const runs = m.getRepository(WorkflowRunEntity);
      const engine = new ExecutionEngineService(runs);
      const { id } = await engine.enqueue(versionId);
      const run = await engine.execute(id, previewHandlers);
      return await resultFor(m, run);
    } finally {
      try {
        if (runner.isTransactionActive) await runner.rollbackTransaction();
      } finally {
        await runner.release();
      }
    }
  }
}
