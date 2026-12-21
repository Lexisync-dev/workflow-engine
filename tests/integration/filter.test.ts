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
test("Filter validates conditions and persists item counts and original indexes", async () => {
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
      { order: { total: 80 }, threshold: 100, paid: true },
      { order: { total: 120 }, threshold: 100, paid: true },
      { order: { total: 200 }, threshold: 100, paid: false },
      { order: { total: 130 }, threshold: 110, paid: true },
    ];
    const range = {
      id: "amount",
      field: "order.total",
      operator: "gt",
      value: "{{ $item.threshold }}",
    };
    const paid = {
      id: "paid",
      field: "{{ $item.paid }}",
      operator: "equals",
      value: "true",
    };
    const config = { mode: "all", rules: JSON.stringify([range, paid]) };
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
      { id: "filter", kind: "filter", config },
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
    const rules = config.rules;
    for (const invalid of [
      [],
      [range, range],
      [{ ...range, value: "NaN" }],
      [{ ...range, field: "__proto__" }],
      [{ ...range, operator: "before", value: "2025-02-29" }],
      [{ ...range, value: "{{ $node['end'].json }}" }],
    ]) {
      config.rules = JSON.stringify(invalid);
      await api("execute", graph, 400);
    }
    config.rules = JSON.stringify([
      { ...range, field: "{{ $index }}", value: "5" },
    ]);
    expect((await api("execute", graph)).output).toEqual(result([]));
    config.rules = rules;
    config.mode = "any";
    expect((await api("execute", graph)).output).toEqual(result([0, 1, 2, 3]));
    config.mode = "all";
    const preview = await api("execute", graph);
    expect(preview.output).toEqual(result([1, 3]));
    const { id, revision, versionId } = await api("workflows", {
      name: "Filter orders",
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
        id: "filter",
        itemCounts: { matched: 2, excluded: 2 },
      }),
    );
  } finally {
    await app.close();
  }
});
