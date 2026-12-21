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
test("Aggregate feeds Sort and reports input and summary counts after publishing", async () => {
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
      { region: "east", total: 20 },
      { region: "west", total: 60 },
      { region: "east", total: 30 },
    ];
    const metrics = ["count", "sum", "average", "min", "max"].map(
      (operation) => ({
        id: operation,
        name: operation,
        operation,
        field: operation === "count" ? "" : "total",
      }),
    );
    const config = { groupBy: "region", metrics: JSON.stringify(metrics) };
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
      { id: "summary", kind: "aggregate", config },
      {
        id: "sort",
        kind: "sort",
        config: {
          rules: JSON.stringify([
            {
              id: "revenue",
              field: "sum",
              type: "number",
              direction: "desc",
              nulls: "last",
            },
          ]),
        },
      },
      { id: "end", kind: "output", config: {} },
    ];
    const edges = nodes.slice(1).map((node, i) => ({
      source: nodes[i].id,
      sourcePort: "out",
      target: node.id,
    }));
    const graph = { nodes, edges };
    config.groupBy = "__proto__";
    await api("execute", graph, 400);
    config.groupBy = "region";
    const rows = [
      {
        index: 0,
        json: {
          group: "east",
          count: 2,
          sum: 50,
          average: 25,
          min: 20,
          max: 30,
        },
      },
      {
        index: 1,
        json: {
          group: "west",
          count: 1,
          sum: 60,
          average: 60,
          min: 60,
          max: 60,
        },
      },
    ];
    const preview = await api("execute", graph);
    expect(preview.output).toEqual({
      end: { out: { count: 2, items: [rows[1], rows[0]] } },
    });
    const { id, revision, versionId } = await api("workflows", {
      name: "Aggregate orders",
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
        id: "summary",
        summaryCounts: { input: 3, output: 2 },
        attempts: [
          expect.objectContaining({
            output: { out: { count: 2, items: rows } },
          }),
        ],
      }),
    );
  } finally {
    await app.close();
  }
});
