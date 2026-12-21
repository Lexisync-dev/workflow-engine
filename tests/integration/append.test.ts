import "reflect-metadata";
import { expect, test } from "bun:test";
import { NestFactory } from "@nestjs/core";
import { WorkflowRunEntity } from "@workflow/database";
import { executeLeased, executors } from "@workflow/orchestrator";
import { DataSource } from "typeorm";
import { AppModule } from "../../apps/api/src/app.module";
import { configureHttp } from "../../apps/api/src/http.config";
import { ExecutionEngineService } from "../../apps/api/src/modules/executions/services/execution-engine.service";
import { useTestDatabase } from "./fixtures/database";

useTestDatabase();
test("Append combines only active collections in the same order before and after publishing", async () => {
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
    const config = { order: "bad" };
    const split = (id: string) => ({
      id,
      kind: "splitOut",
      config: { valueMode: "fixed", value: id },
    });
    const nodes = [
      {
        id: "start",
        kind: "manual",
        config: { json: JSON.stringify({ total: 25, a: [1, 2], z: [2, 3] }) },
      },
      split("a"),
      split("z"),
      split("missing"),
      {
        id: "condition",
        kind: "condition",
        config: {
          field: "total",
          operator: "gte",
          valueMode: "fixed",
          value: "10",
        },
      },
      { id: "append", kind: "append", config },
      { id: "end", kind: "output", config: {} },
    ];
    const edge = (source: string, target: string, sourcePort = "out") => ({
      source,
      target,
      sourcePort,
    });
    const edges = [
      edge("start", "a"),
      edge("start", "condition"),
      edge("condition", "z", "yes"),
      edge("condition", "missing", "no"),
      edge("a", "append"),
      edge("z", "append"),
      edge("missing", "append"),
      edge("append", "end"),
    ];
    const graph = { nodes, edges };
    await api("execute", graph, 400);
    config.order = "desc";
    const preview = await api("execute", graph);
    expect(preview.output).toEqual({
      end: {
        out: {
          count: 4,
          items: [2, 3, 1, 2].map((json, index) => ({ json, index })),
        },
      },
    });
    const { id, revision, versionId } = await api("workflows", {
      name: "Combine orders",
      nodes: nodes.map((n) => ({ ...n, x: 0, y: 0, label: n.id })),
      edges,
    });
    const path = `workflows/${id}`;
    await api(`${path}/publish`, { revision });
    const run = await app.get(ExecutionEngineService).enqueue(versionId);
    const result = await executeLeased(
      app.get(DataSource).getRepository(WorkflowRunEntity),
      run.id,
      executors,
    );
    expect(result.output).toEqual(preview.output);
    const detail = await api(`${path}/runs/${run.id}`);
    expect(detail.nodes).toContainEqual(
      expect.objectContaining({
        id: "append",
        appendCounts: { collections: 2, items: 4 },
      }),
    );
  } finally {
    await app.close();
  }
}, 20000);
