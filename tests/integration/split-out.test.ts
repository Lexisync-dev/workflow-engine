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
test("Split Out preserves ordered items through preview, publication and leased execution", async () => {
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
    const config = { valueMode: "fixed", value: "items" };
    const input = {
      json: '{"items":[],"body":{"orders":[{"id":9},{"id":3}]}}',
    };
    const nodes = [
      { id: "start", kind: "manual", config: input },
      { id: "split", kind: "splitOut", config },
      { id: "end", kind: "output", config: {} },
    ];
    const edges = [
      { source: "start", sourcePort: "out", target: "split" },
      { source: "split", sourcePort: "out", target: "end" },
    ];
    const graph = { nodes, edges };
    expect((await api("execute", graph)).output).toEqual({
      end: { out: { items: [], count: 0 } },
    });
    config.value = " ";
    await api("execute", graph, 400);
    config.value = "body";
    expect((await api("execute", graph)).status).toBe("failed");
    config.valueMode = "expression";
    config.value = "{{ $node['end'].json.items }}";
    await api("execute", graph, 400);
    config.value = "{{ $json.body.orders }}";
    const preview = await api("execute", graph);
    const out = {
      count: 2,
      items: [
        { index: 0, json: { id: 9 } },
        { index: 1, json: { id: 3 } },
      ],
    };
    expect(preview.output).toEqual({ end: { out } });
    const { id, revision, versionId } = await api("workflows", {
      name: "Split Out",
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
        id: "split",
        attempts: [
          expect.objectContaining({ status: "succeeded", output: { out } }),
        ],
      }),
    );
  } finally {
    await app.close();
  }
});
