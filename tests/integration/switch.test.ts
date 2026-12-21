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
test("dynamic Switch ports validate and persist, fan out and retain branch names in history", async () => {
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
    const rules = [
      {
        id: "case_a",
        label: "Positive",
        color: "#317dde",
        operator: "gt",
        value: "0",
      },
      {
        id: "case_b",
        label: "Large",
        color: "#5f8167",
        operator: "gte",
        value: "50",
      },
    ];
    const item = { order: { total: 60 } };
    const config = {
      mode: "all",
      valueMode: "expression",
      value: "{{ $json.order.total }}",
      rules: JSON.stringify(rules),
    };
    const nodes = [
      { id: "start", kind: "manual", config: { json: JSON.stringify(item) } },
      { id: "route", kind: "switch", config },
      ...["a", "b", "other"].map((id) => ({ id, kind: "output", config: {} })),
    ];
    const edges = [
      { source: "start", sourcePort: "out", target: "route" },
      ...["a", "b", "other"].map((target) => ({
        target,
        source: "route",
        sourcePort: target === "other" ? "fallback" : `case_${target}`,
      })),
    ];
    await api(
      "execute",
      {
        nodes,
        edges: [...edges.slice(0, 3), { ...edges[3], sourcePort: "case_paid" }],
      },
      400,
    );
    const preview = await api("execute", { nodes, edges });
    expect(preview.output).toEqual({ a: { out: item }, b: { out: item } });
    config.mode = "first";
    expect((await api("execute", { nodes, edges })).output).toEqual({
      a: { out: item },
    });
    config.value = "{{ $node['other'].json }}";
    await api("execute", { nodes, edges }, 400);
    config.value = "{{ $json.order.total }}";
    config.mode = "all";
    const draft = {
      name: "Switch",
      nodes: nodes.map((n) => ({ ...n, x: 0, y: 0, label: n.id })),
      edges,
    };
    const { id, revision, versionId } = await api("workflows", draft);
    const path = `workflows/${id}`;
    expect((await api(path)).edges).toContainEqual(edges[1]);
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
        id: "route",
        matchedPorts: [
          { id: "case_a", label: "Positive" },
          { id: "case_b", label: "Large" },
        ],
      }),
    );
    expect(detail.nodes).toContainEqual(
      expect.objectContaining({ id: "other", attempts: [] }),
    );
  } finally {
    await app.close();
  }
});
