import "reflect-metadata";
import { expect, test } from "bun:test";
import { NestFactory } from "@nestjs/core";
import { WorkflowRunEntity } from "@workflow/database";
import {
  executeLeased,
  executors,
  isDuplicateDelivery,
} from "@workflow/orchestrator";
import { ErrorTriggers } from "@workflow/triggers";
import { DataSource } from "typeorm";
import { AppModule } from "../../apps/api/src/app.module";
import { configureHttp } from "../../apps/api/src/http.config";
import { ExecutionEngineService } from "../../apps/api/src/modules/executions/services/execution-engine.service";
import { useTestDatabase } from "./fixtures/database";

useTestDatabase();
test("error trigger pins one handler per failure, survives redelivery and blocks recursion", async () => {
  const app = await NestFactory.create<Parameters<typeof configureHttp>[0]>(
    AppModule,
    { bodyParser: false, logger: false, abortOnError: false },
  );
  try {
    configureHttp(app, { production: false });
    await app.listen(0, "127.0.0.1");
    const base = await app.getUrl();
    async function api(
      path: string,
      body?: unknown,
      expected = body ? 201 : 200,
    ) {
      const response = await fetch(`${base}/playground/${path}`, {
        method: body ? "POST" : "GET",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      expect(response.status).toBe(expected);
      return response.json();
    }
    const start = { id: "start", kind: "manual", config: { json: "{}" } };
    const stop = {
      id: "stop",
      kind: "stopAndError",
      config: { code: "ORDER_INVALID", message: "Missing total" },
    };
    const edge = (source: string, target: string, sourcePort = "out") => ({
      source,
      target,
      sourcePort,
    });
    const graph = { nodes: [start, stop], edges: [edge("start", "stop")] };
    const runs = app.get(DataSource).getRepository(WorkflowRunEntity);
    const engine = app.get(ExecutionEngineService);
    async function publish(
      nodes: { id: string; kind: string; config: object }[],
      edges: ReturnType<typeof edge>[],
    ) {
      const { id, revision } = await api("workflows", {
        name: "Handle errors",
        nodes: nodes.map((n) => ({ ...n, x: 0, y: 0, label: n.id })),
        edges,
      });
      return api(`workflows/${id}/publish`, { revision });
    }
    const source = await publish(graph.nodes, graph.edges);
    const handlerNodes = (sourceWorkflowId: string) => [
      { id: "start", kind: "errorTrigger", config: { sourceWorkflowId } },
      stop,
    ];
    const handler = await publish(handlerNodes(source.id), graph.edges);
    const duplicate = await publish(handlerNodes(source.id), graph.edges);
    const downstream = await publish(handlerNodes(handler.id), graph.edges);
    const endpoint = (id: string) => `workflows/${id}/error-trigger`;
    const activate = (
      workflow: { id: string; revision: number },
      expected = 200,
    ) =>
      api(
        endpoint(workflow.id),
        {
          action: "activate",
          revision: workflow.revision,
          activeVersionId: null,
        },
        expected,
      );
    const active = await activate(handler);
    expect(active.activeVersionId).toBe(handler.versionId);
    expect((await api(endpoint(handler.id))).sourceWorkflowId).toBe(source.id);
    await activate(handler, 409);
    await activate(duplicate, 409);
    await activate(downstream);
    await api(`versions/${handler.versionId}/runs`, {}, 409);
    const preview = await api("execute", {
      nodes: [
        handlerNodes(source.id)[0],
        { id: "stop", kind: "output", config: {} },
      ],
      edges: graph.edges,
    });
    expect(preview.output.stop.out.workflowId).toBe(source.id);
    const fail = async () => {
      const run = await engine.enqueue(source.versionId);
      const delivery = () => executeLeased(runs, run.id, executors);
      expect((await delivery()).status).toBe("failed");
      expect(await delivery().catch(isDuplicateDelivery)).toBe(true);
      return run.id;
    };
    const failedId = await fail();
    const handlerRun = await runs.findOneByOrFail({ errorOf: failedId });
    expect(handlerRun.versionId).toBe(handler.versionId);
    expect(handlerRun.input).toEqual({
      workflowId: source.id,
      versionId: source.versionId,
      runId: failedId,
      code: "ORDER_INVALID",
      nodeKey: "stop",
      failedAt: expect.any(String),
    });
    const dispatcher = new ErrorTriggers(app.get(DataSource));
    await expect(
      dispatcher.dispatchPending(async () => {
        throw new Error("offline");
      }),
    ).rejects.toThrow("offline");
    const queued: string[] = [];
    await dispatcher.dispatchPending(async (id) => {
      queued.push(id);
    });
    expect(queued).toEqual([handlerRun.id]);
    const result = await executeLeased(runs, handlerRun.id, executors);
    expect(result.status).toBe("failed");
    expect(await runs.countBy({ errorOf: handlerRun.id })).toBe(0);
    expect(await runs.countBy({ errorOf: failedId })).toBe(1);
    const details = await api(`workflows/${handler.id}/runs/${handlerRun.id}`);
    expect(details.input).toEqual(handlerRun.input);
    expect(details.errorOf).toBe(failedId);
    await api(
      endpoint(handler.id),
      {
        revision: handler.revision,
        action: "deactivate",
        activeVersionId: handler.versionId,
      },
      200,
    );
    expect(await runs.countBy({ errorOf: await fail() })).toBe(0);
  } finally {
    await app.close();
  }
}, 20000);
