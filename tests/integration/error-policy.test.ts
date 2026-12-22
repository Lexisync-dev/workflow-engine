import "reflect-metadata";
import { expect, test } from "bun:test";
import { NestFactory } from "@nestjs/core";
import {
  WorkflowRunEntity,
  WorkflowRunTransitionEntity,
} from "@workflow/database";
import {
  executeLeased,
  executors,
  isDuplicateDelivery,
} from "@workflow/orchestrator";
import { DataSource } from "typeorm";
import { AppModule } from "../../apps/api/src/app.module";
import { configureHttp } from "../../apps/api/src/http.config";
import { RunQueueService } from "../../apps/api/src/infrastructure/queue/run-queue.service";
import { ExecutionEngineService } from "../../apps/api/src/modules/executions/services/execution-engine.service";
import { useTestDatabase } from "./fixtures/database";

useTestDatabase();
test("workflow errors route safely and delayed retries survive worker replacement", async () => {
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
      const { id, revision, versionId } = await api("workflows", {
        name: "Handle errors",
        nodes: nodes.map((n) => ({ ...n, x: 0, y: 0, label: n.id })),
        edges,
      });
      await api(`workflows/${id}/publish`, { revision });
      return { id, versionId };
    }
    const preview = await api("execute", graph);
    expect(preview.status).toBe("failed");
    expect(preview.errorMessage).toBe("ORDER_INVALID: Missing total");
    const first = await publish(graph.nodes, graph.edges);
    const stopped = await engine.enqueue(first.versionId);
    expect(
      (await executeLeased(runs, stopped.id, executors)).errorMessage,
    ).toBe(preview.errorMessage);
    const history = await api(`workflows/${first.id}/runs/${stopped.id}`);
    expect(history.failedNode).toBeNull();
    expect(history.nodes[1].attempts[0].errorMessage).toBe(
      preview.errorMessage,
    );
    const config = {
      field: "missing",
      operator: "add",
      value: "2",
      valueMode: "fixed",
      onError: "route",
      retries: "2",
      retryDelay: "10",
      backoff: "exponential",
    };
    const calc = { id: "calc", kind: "math", config };
    const ok = { id: "ok", kind: "output", config: {} };
    const fallback = { ...ok, id: "fallback" };
    const edges = [edge("start", "calc"), edge("calc", "ok")];
    const nodes = [start, calc, ok];
    await api("execute", { nodes, edges }, 400);
    config.onError = "continue";
    const continued = await api("execute", { nodes, edges });
    expect(
      continued.attempts.find((a: { nodeKey: string }) => a.nodeKey === "calc")
        .handled,
    ).toBe(true);
    expect(continued.output.ok.out.error.code).toBe("NODE_FAILED");
    config.retries = "6";
    await api("execute", { nodes, edges }, 400);
    config.retries = "2";
    config.onError = "route";
    edges.push(edge("calc", "fallback", "error"));
    nodes.push(fallback);
    const saved = await publish(nodes, edges);
    const run = await engine.enqueue(saved.versionId);
    let calls = 0;
    const deliver = () =>
      executeLeased(runs, run.id, {
        ...executors,
        math: () => {
          calls++;
          throw new Error("SENSITIVE_FIXTURE");
        },
      });
    for (const seconds of [10, 20]) {
      const waiting = await deliver();
      expect(waiting).toMatchObject({
        status: "waiting",
        workerToken: null,
        waitNode: "calc",
        recoveryCount: 0,
      });
      const event = await runs.manager.findOneOrFail(
        WorkflowRunTransitionEntity,
        {
          where: { runId: run.id, event: "suspend" },
          order: { sequence: "DESC" },
        },
      );
      expect(Number(waiting.resumeAt) - Number(event.createdAt)).toBe(
        seconds * 1000,
      );
      expect(await deliver().catch(isDuplicateDelivery)).toBe(true);
      await runs.update(run.id, { resumeAt: new Date(0) });
    }
    const done = await deliver();
    expect(calls).toBe(3);
    expect(done.status).toBe("succeeded");
    expect(done.output).toEqual({
      fallback: {
        out: {
          error: {
            code: "NODE_FAILED",
            nodeKey: "calc",
            message: "Node execution failed.",
          },
        },
      },
    });
    const detail = await api(`workflows/${saved.id}/runs/${run.id}`);
    expect(JSON.stringify(detail)).not.toContain("SENSITIVE_FIXTURE");
    expect(
      detail.nodes.find((n: { id: string }) => n.id === "start").attempts,
    ).toHaveLength(1);
    const retry = await engine.enqueue(saved.versionId);
    await executeLeased(runs, retry.id, executors);
    app.get(RunQueueService).removeWaiting = async () => {};
    await api(`workflows/${saved.id}/runs/${retry.id}/cancel`, {}, 200);
    expect(
      await executeLeased(runs, retry.id, executors).catch(isDuplicateDelivery),
    ).toBe(true);
  } finally {
    await app.close();
  }
}, 20000);
