import { Body, Controller, Inject, Post } from "@nestjs/common";
import type { PlaygroundGraph, PlaygroundResult } from "@workflow/contracts";
import { WorkflowRunEntity, WorkflowVersionEntity } from "@workflow/database";
import { handlers } from "@workflow/nodes";
import { DataSource } from "typeorm";
import { ExecutionEngineService } from "./execution-engine.service";
import { validateGraph } from "./playground";
import { resultFor, writeGraph } from "./playground-store";
import { insertWorkflow } from "./prompt-graph";

@Controller("playground")
export class PlaygroundController {
  constructor(@Inject(DataSource) private readonly db: DataSource) {}

  @Post("execute")
  async run(@Body() body: PlaygroundGraph): Promise<PlaygroundResult> {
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
      const run = await engine.execute(id, handlers);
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
