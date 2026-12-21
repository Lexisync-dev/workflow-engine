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
test("Transformation chain agrees across preview, published execution and history", async () => {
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
    const a = { customer: " Ada ", date: "2024-01-01T01:30:00+02:00" },
      b = { customer: "Ben", date: "2024-02-29" };
    const config = {
      keys: JSON.stringify([{ id: "c", field: "customer", name: "customer" }]),
      itemsField: "items",
      missing: "error",
      maxSize: "0",
    };
    const nodes = [
      {
        kind: "manual",
        config: { json: JSON.stringify({ items: [a, b, a] }) },
      },
      { kind: "splitOut", config: { valueMode: "fixed", value: "items" } },
      {
        kind: "text",
        config: {
          scope: "collection",
          field: "customer",
          output: "customer",
          operation: "trim",
          find: ",",
          replacement: "",
          start: "0",
          end: "",
        },
      },
      {
        kind: "dateTime",
        config: {
          scope: "collection",
          field: "date",
          output: "day",
          operation: "date",
          amount: "1",
          unit: "days",
        },
      },
      { kind: "groupBy", config },
      {
        kind: "flatten",
        config: { mode: "array", field: "items", depth: "1", separator: "." },
      },
      { kind: "output", config: {} },
    ].map((n) => ({ ...n, id: n.kind }));
    const edges = nodes.slice(1).map((node, i) => ({
      source: nodes[i].id,
      target: node.id,
      sourcePort: "out",
    }));
    await api("execute", { nodes, edges }, 400);
    config.maxSize = "10";
    const preview = await api("execute", { nodes, edges });
    const ada = { ...a, customer: "Ada", day: "2023-12-31" };
    expect(preview.output).toEqual({
      output: {
        out: {
          count: 3,
          items: [ada, ada, { ...b, day: b.date }].map((json, index) => ({
            index,
            json,
          })),
        },
      },
    });
    const { id, revision, versionId } = await api("workflows", {
      name: "Customer groups",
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
    for (const [id, input, output] of [
      ["text", 3, 3],
      ["dateTime", 3, 3],
      ["groupBy", 3, 2],
      ["flatten", 2, 3],
    ])
      expect(detail.nodes).toContainEqual(
        expect.objectContaining({ id, summaryCounts: { input, output } }),
      );
  } finally {
    await app.close();
  }
}, 20000);
