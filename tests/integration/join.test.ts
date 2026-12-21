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
test("Join validates named ports, persists them and reproduces preview counts in leased history", async () => {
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
    const nodes = [
      {
        id: "start",
        kind: "manual",
        config: {
          json: JSON.stringify({
            customers: [{ id: 1 }, { id: 2 }],
            orders: [
              { customerId: 1, total: 10 },
              { customerId: 3, total: 20 },
            ],
          }),
        },
      },
      {
        id: "a",
        kind: "splitOut",
        config: { valueMode: "fixed", value: "orders" },
      },
      {
        id: "z",
        kind: "splitOut",
        config: { valueMode: "fixed", value: "customers" },
      },
      {
        id: "join",
        kind: "join",
        config: {
          mode: "full",
          collision: "error",
          leftKey: "id",
          rightKey: "customerId",
          limit: "10",
        },
      },
      { id: "end", kind: "output", config: {} },
    ];
    const edge = (source: string, target: string, targetPort?: string) => ({
      source,
      target,
      sourcePort: "out",
      ...(targetPort ? { targetPort } : {}),
    });
    const edges = [
      edge("start", "a"),
      edge("start", "z"),
      edge("join", "end"),
      edge("a", "join", "right"),
      edge("z", "join", "left"),
    ];
    const incomplete = edges.slice(0, -1);
    for (const bad of [
      incomplete,
      [...incomplete, edge("z", "join", "right")],
      [...incomplete, edge("z", "join", "unknown")],
      [...incomplete, edge("z", "join")],
      edges.map((e, i) => (i === 0 ? { ...e, targetPort: "left" } : e)),
    ])
      await api("execute", { nodes, edges: bad }, 400);
    const draft = {
      name: "Customers and orders",
      nodes: nodes.map((n) => ({ ...n, x: 0, y: 0, label: n.id })),
      edges,
    };
    const pending = await api("workflows", { ...draft, edges: incomplete });
    await api(
      `workflows/${pending.id}/publish`,
      { revision: pending.revision },
      400,
    );
    const preview = await api("execute", { nodes, edges });
    expect(preview.output).toEqual({
      end: {
        out: {
          count: 3,
          items: [
            { id: 1, customerId: 1, total: 10 },
            { id: 2 },
            { customerId: 3, total: 20 },
          ].map((json, index) => ({ index, json })),
        },
      },
    });
    const { id, revision, versionId } = await api("workflows", draft);
    const path = `workflows/${id}`;
    const loaded = await api(path);
    expect(loaded.edges).toHaveLength(edges.length);
    for (const e of edges) expect(loaded.edges).toContainEqual(e);
    await api(`${path}/publish`, { revision });
    const run = await app.get(ExecutionEngineService).enqueue(versionId);
    const result = await executeLeased(
      app.get(DataSource).getRepository(WorkflowRunEntity),
      run.id,
      executors,
    );
    expect(result.output).toEqual(preview.output);
    const detail = await api(`${path}/runs/${run.id}`);
    const join = detail.nodes.find((n: { id: string }) => n.id === "join");
    expect(join.joinCounts).toEqual({
      pairs: 1,
      unmatchedLeft: 1,
      unmatchedRight: 1,
    });
    expect(join.inputs).toContainEqual(
      expect.objectContaining({ source: "a", targetPort: "right" }),
    );
    expect(join.inputs).toContainEqual(
      expect.objectContaining({ source: "z", targetPort: "left" }),
    );
    const self = await api("execute", {
      nodes: nodes
        .filter((n) => n.id !== "a")
        .map((n) =>
          n.id === "join"
            ? {
                ...n,
                config: { ...n.config, rightKey: "id", collision: "nested" },
              }
            : n,
        ),
      edges: edges
        .filter((e) => e.source !== "a" && e.target !== "a")
        .concat(edge("z", "join", "right")),
    });
    expect(self.output.end.out.items[0].json).toEqual({
      left: { id: 1 },
      right: { id: 1 },
    });
  } finally {
    await app.close();
  }
}, 20000);
