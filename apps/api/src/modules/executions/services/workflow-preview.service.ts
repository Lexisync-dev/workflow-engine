import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import type { PlaygroundGraph, PlaygroundResult } from "@workflow/contracts";
import {
  LOCAL_WORKSPACE_ID,
  WorkflowEntity,
  WorkflowRunEntity,
  WorkflowVersionEntity,
  writeGraph,
} from "@workflow/database";
import { scheduleInput } from "@workflow/node-definitions";
import { previewHandlers } from "@workflow/nodes";
import { DataSource } from "typeorm";

import { validateGraph } from "../../workflows/workflow.validation";
import { mapExecutionResult } from "../execution.mapper";
import { ExecutionEngineService } from "./execution-engine.service";

@Injectable()
export class WorkflowPreviewService {
  constructor(@Inject(DataSource) private readonly dataSource: DataSource) {}

  async run(body: PlaygroundGraph): Promise<PlaygroundResult> {
    validateGraph(body);
    if (body.nodes.some((node) => !Object.hasOwn(previewHandlers, node.kind)))
      throw new BadRequestException(
        "External actions require a published workflow run.",
      );
    // Only local, side-effect-free handlers may run in this rollback-only preview.
    const runner = this.dataSource.createQueryRunner();
    try {
      await runner.startTransaction();
      const manager = runner.manager;
      const workflowId = crypto.randomUUID();
      const now = new Date();
      await manager.insert(WorkflowEntity, {
        id: workflowId,
        name: "Workflow preview",
        description: "",
        workspaceId: LOCAL_WORKSPACE_ID,
        isPlayground: true,
        createdAt: now,
        updatedAt: now,
      });
      const versionId = crypto.randomUUID();
      await manager.insert(WorkflowVersionEntity, {
        id: versionId,
        workflowId,
        versionNo: 1,
      });
      await writeGraph(manager, versionId, {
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
      await manager.update(WorkflowVersionEntity, versionId, {
        publishedAt: () => "clock_timestamp()",
      });
      const runs = manager.getRepository(WorkflowRunEntity);
      const engine = new ExecutionEngineService(runs);
      const timer = body.nodes.find((node) => node.kind === "schedule");
      const failure = body.nodes.find((node) => node.kind === "errorTrigger");
      const { id } = await engine.enqueue(
        versionId,
        timer
          ? scheduleInput(timer.config, now, "preview")
          : failure
            ? {
                workflowId: failure.config.sourceWorkflowId,
                runId: crypto.randomUUID(),
                versionId: crypto.randomUUID(),
                nodeKey: "example",
                failedAt: now.toISOString(),
                code: "WORKFLOW_FAILED",
              }
            : null,
      );
      const run = await engine.execute(id, previewHandlers);
      return await mapExecutionResult(manager, run);
    } finally {
      try {
        if (runner.isTransactionActive) await runner.rollbackTransaction();
      } finally {
        await runner.release();
      }
    }
  }
}
