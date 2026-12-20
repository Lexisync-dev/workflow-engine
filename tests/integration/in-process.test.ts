import "reflect-metadata";
import { expect, test } from "bun:test";
import { NestFactory } from "@nestjs/core";
import { WorkflowRunEntity } from "@workflow/database";
import { executors, WorkflowOrchestrator } from "@workflow/orchestrator";
import { DataSource } from "typeorm";
import { AppModule } from "../../apps/api/src/app.module";
import { configureHttp } from "../../apps/api/src/http.config";
import { useTestDatabase } from "./fixtures/database";

useTestDatabase();
async function start() {
  const app = await NestFactory.create<Parameters<typeof configureHttp>[0]>(
    AppModule,
    { logger: false, bodyParser: false, abortOnError: false },
  );
  configureHttp(app, { production: false });
  await app.listen(0, "127.0.0.1");
  return app;
}
test("in-process mode runs without Redis, bounds a stalled handler and drains pending work on restart", async () => {
  const previous = Object.entries({
    EXECUTION_MODE: "in-process",
    REDIS_PORT: "invalid",
    RUN_TIMEOUT_MS: "5000",
  }).map(([key, value]) => {
    const old = process.env[key];
    process.env[key] = value;
    return () => {
      if (old === undefined) delete process.env[key];
      else process.env[key] = old;
    };
  });
  let app: Awaited<ReturnType<typeof start>> | undefined;
  try {
    app = await start();
    const url = await app.getUrl();
    async function post(path: string, body?: unknown) {
      const response = await fetch(`${url}/playground/${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      expect(response.status).toBe(201);
      return response.json();
    }
    const { id, versionId, revision } = await post("workflows", {
      name: "Local",
      nodes: [
        {
          id: "start",
          kind: "manual",
          config: { json: "{}" },
          label: "Start",
          x: 0,
          y: 0,
        },
        { id: "end", kind: "output", config: {}, label: "End", x: 100, y: 0 },
      ],
      edges: [{ source: "start", target: "end", sourcePort: "out" }],
    });
    await post(`workflows/${id}/publish`, { revision });
    const { runId, dispatched } = await post(`versions/${versionId}/runs`);
    expect(dispatched).toBe(true);
    async function verify(run: string) {
      if (!app) throw new Error("Missing Nest app");
      const repo = app.get(DataSource).getRepository(WorkflowRunEntity);
      for (let i = 0; i < 150; i++) {
        if ((await repo.findOneByOrFail({ id: run })).status === "succeeded")
          return;
        await Bun.sleep(15);
      }
      throw new Error("Run did not complete");
    }
    await verify(runId);
    await app.close();
    app = undefined;
    const { databaseOptions } = await import("@workflow/database");
    const db = await new DataSource(databaseOptions()).initialize();
    let pending: string;
    try {
      const coordinator = new WorkflowOrchestrator(
        db.getRepository(WorkflowRunEntity),
      );
      const stalled = await coordinator.enqueue(versionId);
      // The run budget includes the PostgreSQL claim and attempt transactions.
      // Leave room for both on shared CI runners so we exercise an in-flight abort.
      process.env.RUN_TIMEOUT_MS = "2000";
      let entered = false;
      let aborted = false;
      const result = await coordinator.execute(stalled.id, {
        ...executors,
        manual: ({ signal }) =>
          new Promise(() => {
            entered = true;
            signal?.addEventListener("abort", () => {
              aborted = true;
            });
          }),
      });
      expect(entered).toBe(true);
      expect(aborted).toBe(true);
      expect(result.status).toBe("failed");
      process.env.RUN_TIMEOUT_MS = "5000";
      pending = (await coordinator.enqueue(versionId)).id;
    } finally {
      await db.destroy();
    }
    app = await start();
    await verify(pending);
  } finally {
    for (const undo of previous) undo();
    await app?.close();
  }
}, 12000);
