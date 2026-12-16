import { Body, Controller, Inject, Post } from "@nestjs/common";
import type { PlaygroundGraph, PlaygroundResult } from "@workflow/contracts";
import { DataSource } from "typeorm";
import { ExecutionEngineService } from "./execution-engine.service";
import { handlers, validateGraph } from "./playground";
import { insertWorkflow } from "./prompt-graph";
import { NodeAttemptEntity, WorkflowRunEntity } from "./run.entity";
import { RunTransitionsService } from "./run-transitions.service";
import {
  WorkflowEdgeEntity,
  WorkflowNodeEntity,
  WorkflowVersionEntity,
} from "./workflow.entity";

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
      await m.insert(
        WorkflowNodeEntity,
        body.nodes.map(({ id, kind, config }) => ({
          versionId,
          nodeKey: id,
          kind,
          config,
        })),
      );
      if (body.edges.length)
        await m.insert(
          WorkflowEdgeEntity,
          body.edges.map(({ source, target, sourcePort }) => ({
            versionId,
            sourceKey: source,
            targetKey: target,
            sourcePort,
            targetPort: "in",
          })),
        );
      await m.update(WorkflowVersionEntity, versionId, {
        publishedAt: new Date(now),
      });
      const runs = m.getRepository(WorkflowRunEntity);
      const engine = new ExecutionEngineService(runs);
      const { id } = await engine.enqueue(versionId);
      const run = await engine.execute(id, handlers);
      const history = await new RunTransitionsService(runs).history(id);
      const attempts = await m.find(NodeAttemptEntity, {
        where: { runId: id },
        order: { startedAt: "ASC" },
      });
      return {
        status: run.status,
        errorMessage: run.errorMessage,
        output: run.output,
        durationMs:
          (run.finishedAt ?? new Date()).getTime() - run.queuedAt.getTime(),
        events: history.map((t) => t.toStatus),
        attempts: attempts.map(({ nodeKey, status, output }) => ({
          nodeKey,
          status,
          output,
        })),
      };
    } finally {
      try {
        if (runner.isTransactionActive) await runner.rollbackTransaction();
      } finally {
        await runner.release();
      }
    }
  }
}
