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
test("Remove Duplicates preserves chosen records and reports counts after publishing", async () => {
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
    const orders = [
      { customer: { id: 1 }, total: 20 },
      { customer: { id: 2 }, total: 45 },
      { customer: { id: 1 }, total: 100 },
      { total: 5 },
      { total: 5 },
    ];
    const config = { compare: "whole", keep: "first", fields: "" };
    const nodes = [
      {
        id: "start",
        kind: "manual",
        config: { json: JSON.stringify({ items: orders }) },
      },
      {
        id: "split",
        kind: "splitOut",
        config: { valueMode: "fixed", value: "items" },
      },
      { id: "unique", kind: "removeDuplicates", config },
      { id: "end", kind: "output", config: {} },
    ];
    const edges = nodes.slice(1).map((node, i) => ({
      source: nodes[i].id,
      sourcePort: "out",
      target: node.id,
    }));
    const graph = { nodes, edges };
    const result = (indexes: number[]) => ({
      end: {
        out: {
          count: indexes.length,
          items: indexes.map((index) => ({ index, json: orders[index] })),
        },
      },
    });
    expect((await api("execute", graph)).output).toEqual(result([0, 1, 2, 3]));
    config.compare = "fields";
    await api("execute", graph, 400);
    config.fields = "customer.id";
    expect((await api("execute", graph)).output).toEqual(result([0, 1, 3, 4]));
    config.keep = "last";
    const preview = await api("execute", graph);
    expect(preview.output).toEqual(result([1, 2, 3, 4]));
    const { id, revision, versionId } = await api("workflows", {
      name: "Unique orders",
      nodes: nodes.map((n) => ({ ...n, x: 0, y: 0, label: n.id })),
      edges,
    });
    const path = `workflows/${id}`;
    await api(`${path}/publish`, { revision });
    const run = await app.get(ExecutionEngineService).enqueue(versionId);
    const execution = await executeLeased(
      app.get(DataSource).getRepository(WorkflowRunEntity),
      run.id,
      executors,
    );
    expect(execution.output).toEqual(preview.output);
    const detail = await api(`${path}/runs/${run.id}`);
    expect(detail.nodes).toContainEqual(
      expect.objectContaining({
        id: "unique",
        itemCounts: { matched: 4, excluded: 1 },
      }),
    );
  } finally {
    await app.close();
  }
});
