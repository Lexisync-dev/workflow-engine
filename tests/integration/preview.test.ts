import "reflect-metadata";
import { expect, test } from "bun:test";
import { NestFactory } from "@nestjs/core";
import {
  NodeAttemptEntity,
  WorkflowEntity,
  WorkflowRunEntity,
} from "@workflow/database";
import { DataSource } from "typeorm";
import { AppModule } from "../../apps/api/src/app.module";
import { configureHttp } from "../../apps/api/src/http.config";

import { useTestDatabase } from "./fixtures/database";

useTestDatabase();
test("playground routes only the selected port and rolls back the preview", async () => {
  const app = await NestFactory.create<Parameters<typeof configureHttp>[0]>(
    AppModule,
    {
      bodyParser: false,
      logger: false,
      abortOnError: false,
    },
  );
  try {
    configureHttp(app, { production: false });
    await app.listen(0, "127.0.0.1");
    const url = await app.getUrl();
    const catalog = await fetch(`${url}/api/v1/nodes`).then((r) => r.json());
    expect(catalog.map((n: { type: string }) => n.type)).toContain("math");
    const mathMetadata = await fetch(`${url}/api/v1/nodes/math`).then((r) =>
      r.json(),
    );
    expect(mathMetadata.defaults.operator).toBe("multiply");
    expect(mathMetadata.validate).toBeUndefined();
    expect((await fetch(`${url}/api/v1/nodes/unknown`)).status).toBe(404);
    const db = app.get(DataSource);
    const counts = () =>
      Promise.all([
        db.manager.count(WorkflowEntity),
        db.manager.count(WorkflowRunEntity),
        db.manager.count(NodeAttemptEntity),
      ]);
    const before = await counts();
    const request = (body: unknown) =>
      fetch(`${url}/playground/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    const node = (
      id: string,
      kind: string,
      config: Record<string, string> = {},
    ) => ({ id, kind, config });
    const edge = (source: string, target: string, sourcePort = "out") => ({
      source,
      target,
      sourcePort,
    });
    const trigger = node("order", "manual", { json: '{"total":50}' });
    const math = node("times", "math", {
      operator: "multiply",
      field: "total",
      value: "2",
    });
    const condition = node("check", "condition", {
      field: "total",
      operator: "gte",
      value: "100",
    });
    const assign = (queue: string) =>
      node(queue, "set", { field: "queue", value: queue });
    for (const body of [
      null,
      {},
      { nodes: [trigger, node("shell", "unknown")], edges: [] },
      { nodes: [trigger, math], edges: [] },
      { nodes: [trigger, math], edges: [edge("order", "times", "bad")] },
      {
        nodes: [trigger, math],
        edges: [edge("order", "times"), edge("order", "times")],
      },
      {
        nodes: [trigger, math, node("join", "merge")],
        edges: [
          edge("order", "join"),
          edge("join", "times"),
          edge("times", "join"),
        ],
      },
      { nodes: [node("bad", "manual", { json: "broken" })], edges: [] },
    ])
      expect((await request(body)).status).toBe(400);
    for (const total of [0, 100, 150]) {
      const response = await request({
        nodes: [
          node("order", "manual", { json: JSON.stringify({ total }) }),
          condition,
          assign("priority"),
          assign("standard"),
        ],
        edges: [
          edge("order", "check"),
          edge("check", "priority", "yes"),
          edge("check", "standard", "no"),
        ],
      });
      expect(response.status).toBe(201);
      const result =
        (await response.json()) as import("@workflow/contracts").PlaygroundResult;
      const queue = total >= 100 ? "priority" : "standard";
      expect(result.events).toEqual(["running", "succeeded"]);
      expect(result.attempts.map((a) => a.nodeKey).sort()).toEqual(
        ["order", "check", queue].sort(),
      );
      expect(result.output).toEqual({ [queue]: { out: { total, queue } } });
    }
    const response = await request({
      nodes: [
        trigger,
        math,
        node("a", "set", { field: "paid", value: "true" }),
        node("b", "set", { field: "source", value: "shop" }),
        node("join", "merge"),
        node("result", "output"),
      ],
      edges: [
        edge("order", "times"),
        edge("times", "a"),
        edge("times", "b"),
        edge("a", "join"),
        edge("b", "join"),
        edge("join", "result"),
      ],
    });
    expect(await response.json()).toMatchObject({
      status: "succeeded",
      output: { result: { out: { total: 100, paid: true, source: "shop" } } },
    });
    const failed = await request({
      nodes: [node("order", "manual", { json: "{}" }), math],
      edges: [edge("order", "times")],
    });
    expect(await failed.json()).toMatchObject({
      status: "failed",
      errorMessage: "Node execution failed at times.",
    });
    expect(await counts()).toEqual(before);
  } finally {
    await app.close();
  }
});
