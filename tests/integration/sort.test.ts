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
test("Sort preserves priority and original indexes through Filter, publishing and leased execution", async () => {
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
      { total: 120, customer: { name: "Z" } },
      { total: 90, customer: { name: "A" } },
      { total: 200, customer: { name: "X" } },
      { total: 120, customer: { name: "B" } },
    ];
    const amount = {
      id: "total",
      field: "total",
      type: "number",
      direction: "desc",
      nulls: "last",
    };
    const name = {
      id: "name",
      field: "{{ $item.customer.name }}",
      type: "string",
      direction: "asc",
      nulls: "last",
    };
    const config = { rules: JSON.stringify([amount, name]) };
    const nodes = [
      {
        id: "start",
        kind: "manual",
        config: { json: JSON.stringify({ orders }) },
      },
      {
        id: "split",
        kind: "splitOut",
        config: { valueMode: "fixed", value: "orders" },
      },
      { id: "sort", kind: "sort", config },
      {
        id: "filter",
        kind: "filter",
        config: {
          mode: "all",
          rules: JSON.stringify([
            { id: "range", field: "total", operator: "gt", value: "100" },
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
    const result = (indexes: number[]) => ({
      out: {
        count: indexes.length,
        items: indexes.map((index) => ({ index, json: orders[index] })),
      },
    });
    config.rules = JSON.stringify([
      { ...amount, field: "{{ $item.constructor }}" },
    ]);
    await api("execute", graph, 400);
    config.rules = JSON.stringify([name, amount]);
    expect((await api("execute", graph)).output).toEqual({
      end: result([3, 2, 0]),
    });
    config.rules = JSON.stringify([amount, name]);
    const preview = await api("execute", graph);
    expect(preview.output).toEqual({ end: result([2, 3, 0]) });
    const { id, revision, versionId } = await api("workflows", {
      name: "Sort orders",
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
        id: "sort",
        attempts: [
          expect.objectContaining({
            status: "succeeded",
            output: result([2, 3, 0, 1]),
          }),
        ],
      }),
    );
  } finally {
    await app.close();
  }
});
