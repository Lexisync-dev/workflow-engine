import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import {
  NodeAttemptEntity,
  WorkflowEdgeEntity,
  WorkflowVersionEntity,
} from "@workflow/database";
import type { NodeContext } from "@workflow/engine";
import { DataSource } from "typeorm";
import { AppModule } from "../../../apps/api/src/app.module";
import { ExecutionEngineService } from "../../../apps/api/src/modules/executions/services/execution-engine.service";
import { RunTransitionsService } from "../../../apps/api/src/modules/executions/services/run-transitions.service";
import { insertWorkflow } from "../../../apps/api/src/modules/legacy-prompts/prompt-graph";

export async function engineFixture(cyclic = false) {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: false,
    abortOnError: false,
  });
  const ds = app.get(DataSource);
  try {
    const versionId = await ds.transaction(async (manager) => {
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      await insertWorkflow(manager, {
        id,
        name: "Engine",
        description: "",
        steps: ["read", "tag", "summarize", "join"],
        createdAt: now,
        updatedAt: now,
      });
      const version = await manager.findOneByOrFail(WorkflowVersionEntity, {
        workflowId: id,
      });
      const versionId = version.id;
      await manager.delete(WorkflowEdgeEntity, {
        versionId,
        sourceKey: "step-2",
      });
      const edges = [
        [1, 3],
        [2, 4],
      ];
      if (cyclic) edges.push([4, 1]);
      for (const [source, target] of edges) {
        await manager.insert(WorkflowEdgeEntity, {
          versionId,
          sourceKey: `step-${source}`,
          targetKey: `step-${target}`,
        });
      }
      await manager.update(WorkflowVersionEntity, versionId, {
        publishedAt: new Date(now),
      });
      return versionId;
    });
    const engine = app.get(ExecutionEngineService);
    const { id } = await engine.enqueue(versionId, { document: "hello" });
    const transitions = app.get(RunTransitionsService);
    return {
      app,
      id,
      engine,
      transitions,
      attempts: () =>
        ds.manager.find(NodeAttemptEntity, {
          where: { runId: id },
          order: { nodeKey: "ASC", attempt: "ASC" },
        }),
    };
  } catch (error) {
    await app.close();
    throw error;
  }
}

export function promptHandlers(
  handler: (context: {
    prompt: string;
    input: unknown;
    upstream: Record<string, unknown>;
  }) => Promise<string>,
) {
  return {
    prompt: async ({ config, input, inputs }: NodeContext) => ({
      out: await handler({
        prompt: String(config.prompt),
        input,
        upstream: Object.fromEntries(
          inputs.map((item) => [item.source, item.value]),
        ),
      }),
    }),
  };
}
