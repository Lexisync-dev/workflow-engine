import "reflect-metadata";
import { afterAll, beforeAll, expect, test } from "bun:test";
import { join } from "node:path";
import { NestFactory } from "@nestjs/core";
import { type NodeContext, WorkflowRuntime } from "@workflow/engine";
import { DataSource } from "typeorm";
import { AppModule } from "./app.module";
import { InitialWorkflows1797434000000 } from "./database/migrations/1797434000000-initial-workflows";
import { WorkflowGraph1797438000000 } from "./database/migrations/1797438000000-workflow-graph";
import { RunTransitions1797456000000 } from "./database/migrations/1797456000000-run-transitions";
import { WorkerLeases1797460000000 } from "./database/migrations/1797460000000-worker-leases";
import { Playground1797470000000 } from "./database/migrations/1797470000000-playground";
import { RunRetries1797480000000 } from "./database/migrations/1797480000000-run-retries";
import { RunReruns1797490000000 } from "./database/migrations/1797490000000-run-reruns";
import { databaseOptions } from "./database/options";
import { WorkspaceEntity } from "./database/workspace.entity";
import { executeLeased, freshLease, heartbeat } from "./queue/recovery";
import { jobName, processRun, runJob } from "./queue/run-job";
import { RunQueueService } from "./queue/run-queue.service";
import { ExecutionEngineService } from "./workflows/execution-engine.service";
import { handlers } from "./workflows/playground";
import { insertWorkflow } from "./workflows/prompt-graph";
import { NodeAttemptEntity, WorkflowRunEntity } from "./workflows/run.entity";
import { RunTransitionsService } from "./workflows/run-transitions.service";
import {
  LeaseLostError,
  TypeOrmExecutionStore,
} from "./workflows/typeorm-execution-store";
import {
  WorkflowEdgeEntity,
  WorkflowEntity,
  WorkflowVersionEntity,
} from "./workflows/workflow.entity";
import { WorkflowsService } from "./workflows/workflows.service";

const original = process.env.POSTGRES_DB;
const name = `workflow_test_${crypto.randomUUID().replaceAll("-", "")}`;
let admin: DataSource;
let created = false;
beforeAll(async () => {
  admin = await new DataSource({
    ...databaseOptions(),
    migrationsRun: false,
  }).initialize();
  await admin.query(`CREATE DATABASE "${name}"`);
  created = true;
  process.env.POSTGRES_DB = name;
});
afterAll(async () => {
  if (original === undefined) delete process.env.POSTGRES_DB;
  else process.env.POSTGRES_DB = original;
  if (!admin?.isInitialized) return;
  try {
    if (created) await admin.query(`DROP DATABASE "${name}"`);
  } finally {
    await admin.destroy();
  }
});

test("GET /health reports a running API", async () => {
  const app = await NestFactory.create(AppModule, {
    logger: false,
    abortOnError: false,
  });
  try {
    await app.listen(0, "127.0.0.1");
    const response = await fetch(`${await app.getUrl()}/health`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
  } finally {
    await app.close();
  }
});

test("workflow lifecycle, validation and missing records", async () => {
  const app = await NestFactory.create(AppModule, {
    logger: false,
    abortOnError: false,
  });
  try {
    await app.listen(0, "127.0.0.1");
    const url = `${await app.getUrl()}/workflows`;
    const request = (method: string, path = "", data?: unknown) =>
      fetch(url + path, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
    expect(await (await request("GET")).json()).toEqual([]);
    for (const invalid of [
      {},
      { name: " " },
      { name: "x", steps: [3] },
      { name: "x", id: "abc" },
    ]) {
      expect((await request("POST", "", invalid)).status).toBe(400);
    }
    const input = {
      name: "Brief",
      description: "Notes",
      steps: ["Summarize", "Translate"],
    };
    const response = await request("POST", "", input);
    expect(response.status).toBe(201);
    const created =
      (await response.json()) as import("@workflow/contracts").Workflow;
    expect(created).toMatchObject(input);
    const path = `/${created.id}`;
    expect(await (await request("GET", path)).json()).toEqual(created);
    expect((await request("PATCH", path, { steps: [""] })).status).toBe(400);
    const updated = await request("PATCH", path, { name: "New" });
    expect(await updated.json()).toMatchObject({
      ...input,
      id: created.id,
      createdAt: created.createdAt,
      name: "New",
    });
    expect(await (await request("GET")).json()).toMatchObject([
      { name: "New" },
    ]);
    expect((await request("DELETE", path)).status).toBe(204);
    for (const method of ["GET", "PATCH", "DELETE"]) {
      expect((await request(method, path)).status).toBe(404);
    }
    expect(await (await request("GET")).json()).toEqual([]);
  } finally {
    await app.close();
  }
});

test("legacy prompts become drafts, published graphs preserve run history", async () => {
  const ds = await new DataSource({
    ...databaseOptions(),
    migrationsRun: false,
  }).initialize();
  const runner = ds.createQueryRunner();
  try {
    await runner.startTransaction();
    await runner.query("CREATE SCHEMA migration_test");
    await runner.query("SET LOCAL search_path = migration_test");
    await new InitialWorkflows1797434000000().up(runner);
    const sql = (file: string) =>
      Bun.file(join(__dirname, "../../../docs/database", file)).text();
    await runner.query(await sql("fixture.sql"));
    await new WorkflowGraph1797438000000().up(runner);
    await new Playground1797470000000().up(runner);
    await new RunRetries1797480000000().up(runner);
    await new RunReruns1797490000000().up(runner);
    const service = new WorkflowsService(
      runner.manager.getRepository(WorkflowEntity),
    );
    expect((await service.get("example")).steps).toEqual([
      "Extract facts",
      "Summarize",
      "Summarize",
    ]);
    expect((await service.get("empty")).steps).toEqual([]);
    await runner.query(await sql("check.sql"));
    const migration = new RunTransitions1797456000000();
    await migration.up(runner);
    expect(
      await runner.query("SELECT * FROM workflow_run_transitions"),
    ).toEqual([]);
    await migration.down(runner);
    await migration.up(runner);
    const leases = new WorkerLeases1797460000000();
    await leases.up(runner);
    expect(
      await runner.query(
        "SELECT worker_token,lease_until,recovery_count FROM workflow_runs",
      ),
    ).toEqual([{ worker_token: null, lease_until: null, recovery_count: 0 }]);
    await leases.down(runner);
    await leases.up(runner);
    const attempts = await runner.manager.find(NodeAttemptEntity, {
      relations: { run: { version: true }, node: true },
      order: { attempt: "ASC" },
    });
    expect(attempts.map((a) => a.status)).toEqual(["failed", "succeeded"]);
    expect(attempts[0].node.versionId).toEqual(attempts[0].run.version.id);
    expect(attempts[0].run.version.published).toBe(true);
    expect((await service.list()).map((w) => w.id)).toEqual(["example"]);
    await expect(service.remove("example")).rejects.toThrow("published");
    await expect(
      service.update("empty", { steps: ["unsafe"] }),
    ).rejects.toThrow("graph editor");
  } finally {
    if (runner.isTransactionActive) await runner.rollbackTransaction();
    await runner.release();
    await ds.destroy();
  }
});

test("import is idempotent and the local library excludes other workspaces", async () => {
  const ds = await new DataSource(databaseOptions()).initialize();
  const runner = ds.createQueryRunner();
  try {
    await runner.startTransaction();
    const manager = runner.manager;
    const service = new WorkflowsService(manager.getRepository(WorkflowEntity));
    const now = new Date().toISOString();
    const input = {
      id: crypto.randomUUID(),
      name: "Imported",
      description: "",
      steps: ["a", "b"],
      createdAt: now,
      updatedAt: now,
    };
    expect(await insertWorkflow(manager, input)).toBe(true);
    expect(await insertWorkflow(manager, input)).toBe(false);
    expect(await service.get(input.id)).toEqual(input);
    await service.update(input.id, { steps: ["one", "two", "three"] });
    expect((await service.get(input.id)).steps).toEqual([
      "one",
      "two",
      "three",
    ]);
    await service.update(input.id, { steps: [] });
    expect((await service.get(input.id)).steps).toEqual([]);
    const space = await manager.save(WorkspaceEntity, { name: "Private" });
    await manager.update(WorkflowEntity, input.id, { workspaceId: space.id });
    await expect(service.get(input.id)).rejects.toThrow("not found");
    await expect(service.remove(input.id)).rejects.toThrow("not found");
    expect(await service.list()).toEqual([]);
  } finally {
    if (runner.isTransactionActive) await runner.rollbackTransaction();
    await runner.release();
    await ds.destroy();
  }
});

test("run transitions and history commit or roll back together", async () => {
  const ds = await new DataSource(databaseOptions()).initialize();
  const runner = ds.createQueryRunner();
  try {
    await runner.startTransaction();
    const manager = runner.manager;
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    await insertWorkflow(manager, {
      id,
      name: "Lifecycle",
      description: "",
      steps: ["Prompt"],
      createdAt: now,
      updatedAt: now,
    });
    const version = await manager.findOneByOrFail(WorkflowVersionEntity, {
      workflowId: id,
    });
    await manager.update(WorkflowVersionEntity, version.id, {
      publishedAt: new Date(now),
    });
    const runs = manager.getRepository(WorkflowRunEntity);
    const { id: runId } = await runs.save({ versionId: version.id });
    const run = await runs.findOneByOrFail({ id: runId });
    expect(run.status).toBe("queued");
    const start = new Date(run.queuedAt.getTime() + 1000);
    const transitions = new RunTransitionsService(runs);
    // PostgreSQL rejects the null character in JSONB after the run update.
    await expect(
      transitions.transition(runId, "start", { reason: "\u0000" }, start),
    ).rejects.toThrow();
    expect(await runs.findOneByOrFail({ id: runId })).toMatchObject({
      status: "queued",
      startedAt: null,
    });
    expect(await transitions.history(runId)).toEqual([]);
    await transitions.transition(runId, "start", { worker: "one" }, start);
    await transitions.transition(runId, "succeed", {}, start);
    await expect(transitions.transition(runId, "cancel")).rejects.toThrow(
      "Cannot apply",
    );
    const changes = await transitions.history(runId);
    expect(changes).toHaveLength(2);
    expect(changes[0]).toMatchObject({
      runId,
      fromStatus: "queued",
      toStatus: "running",
      event: "start",
      metadata: { worker: "one" },
      createdAt: start,
    });
    expect(changes[1]).toMatchObject({
      runId,
      fromStatus: "running",
      toStatus: "succeeded",
      event: "succeed",
      metadata: {},
      createdAt: start,
    });
    const saved = await runs.findOneByOrFail({ id: runId });
    expect(saved).toMatchObject({
      status: "succeeded",
      startedAt: start,
      finishedAt: start,
    });
  } finally {
    if (runner.isTransactionActive) await runner.rollbackTransaction();
    await runner.release();
    await ds.destroy();
  }
});

test("concurrent workers can start a queued run only once", async () => {
  const ds = await new DataSource(databaseOptions()).initialize();
  try {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await insertWorkflow(ds.manager, {
      id,
      name: "Race",
      description: "",
      steps: ["Prompt"],
      createdAt: now,
      updatedAt: now,
    });
    const version = await ds.manager.findOneByOrFail(WorkflowVersionEntity, {
      workflowId: id,
    });
    await ds.manager.update(WorkflowVersionEntity, version.id, {
      publishedAt: new Date(now),
    });
    const runs = ds.getRepository(WorkflowRunEntity);
    const { id: runId } = await runs.save({ versionId: version.id });
    const service = new RunTransitionsService(runs);
    const results = await Promise.allSettled([
      service.transition(runId, "start"),
      service.transition(runId, "start"),
    ]);
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    const rejected = results.find((result) => result.status === "rejected");
    expect(rejected?.reason.message).toContain(
      'Cannot apply "start" in state "running"',
    );
    expect(await service.history(runId)).toHaveLength(1);
    await runs.delete(runId);
    expect(await service.history(runId)).toEqual([]);
  } finally {
    await ds.destroy();
  }
});

async function engineFixture(cyclic = false) {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: false,
    abortOnError: false,
  });
  const ds = app.get(DataSource);
  try {
    const versionId = await ds.transaction(async (manager) => {
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      await insertWorkflow(manager, {
        id,
        name: "Engine",
        description: "",
        steps: ["read", "tag", "summarize", "join"],
        createdAt: now,
        updatedAt: now,
      });
      const version = await manager.findOneByOrFail(WorkflowVersionEntity, {
        workflowId: id,
      });
      const versionId = version.id;
      await manager.delete(WorkflowEdgeEntity, {
        versionId,
        sourceKey: "step-2",
      });
      const edges = [
        [1, 3],
        [2, 4],
      ];
      if (cyclic) edges.push([4, 1]);
      for (const [source, target] of edges) {
        await manager.insert(WorkflowEdgeEntity, {
          versionId,
          sourceKey: `step-${source}`,
          targetKey: `step-${target}`,
        });
      }
      await manager.update(WorkflowVersionEntity, versionId, {
        publishedAt: new Date(now),
      });
      return versionId;
    });
    const engine = app.get(ExecutionEngineService);
    const { id } = await engine.enqueue(versionId, { document: "hello" });
    const transitions = app.get(RunTransitionsService);
    return {
      app,
      id,
      engine,
      transitions,
      attempts: () =>
        ds.manager.find(NodeAttemptEntity, {
          where: { runId: id },
          order: { nodeKey: "ASC", attempt: "ASC" },
        }),
    };
  } catch (error) {
    await app.close();
    throw error;
  }
}

function promptHandlers(
  handler: (context: {
    prompt: string;
    input: unknown;
    upstream: Record<string, unknown>;
  }) => Promise<string>,
) {
  return {
    prompt: async ({ config, input, inputs }: NodeContext) => ({
      out: await handler({
        prompt: String(config.prompt),
        input,
        upstream: Object.fromEntries(
          inputs.map((item) => [item.source, item.value]),
        ),
      }),
    }),
  };
}

test("engine passes direct dependencies to joins and persists leaf results", async () => {
  const { app, id, engine, transitions, attempts } = await engineFixture();
  try {
    const calls: unknown[] = [];
    const run = await engine.execute(
      id,
      promptHandlers(async ({ prompt, input, upstream }) => {
        calls.push([prompt, input, upstream]);
        return prompt.toUpperCase();
      }),
    );
    const input = { document: "hello" };
    expect(calls).toEqual([
      ["read", input, {}],
      ["tag", input, { "step-1": "READ" }],
      ["summarize", input, { "step-1": "READ" }],
      ["join", input, { "step-2": "TAG", "step-3": "SUMMARIZE" }],
    ]);
    expect(run.status).toBe("succeeded");
    expect(
      await app
        .get(DataSource)
        .manager.findOneByOrFail(WorkflowRunEntity, { id }),
    ).toMatchObject({
      status: "succeeded",
      output: { "step-4": { out: "JOIN" } },
    });
    expect((await attempts()).map((row) => [row.status, row.output])).toEqual(
      ["READ", "TAG", "SUMMARIZE", "JOIN"].map((value) => [
        "succeeded",
        { out: value },
      ]),
    );
    await expect(engine.execute(id, {})).rejects.toThrow("Cannot apply");
    expect((await transitions.history(id)).map((row) => row.event)).toEqual([
      "start",
      "succeed",
    ]);
  } finally {
    await app.close();
  }
});

test("a prompt failure stops scheduling and records a safe failure", async () => {
  const { app, id, engine, transitions, attempts } = await engineFixture();
  try {
    const run = await engine.execute(
      id,
      promptHandlers(async ({ prompt }) => {
        if (prompt === "tag") throw new Error("private provider data");
        return "ok";
      }),
    );
    expect(run).toMatchObject({
      status: "failed",
      errorMessage: "Node execution failed at step-2.",
    });
    expect((await attempts()).map((row) => row.status)).toEqual([
      "succeeded",
      "failed",
    ]);
    expect((await transitions.history(id))[1]).toMatchObject({
      event: "fail",
      metadata: { nodeKey: "step-2" },
    });
  } finally {
    await app.close();
  }
});

test("the engine rejects cycles before executing any prompt", async () => {
  const { app, id, engine, attempts } = await engineFixture(true);
  try {
    const run = await engine.execute(id, {});
    expect(run.status).toBe("failed");
    expect(run.errorMessage).toContain("CYCLE");
    expect(await attempts()).toEqual([]);
  } finally {
    await app.close();
  }
});

test("a retry creates a new attempt and preserves earlier successes", async () => {
  const { app, id, engine, transitions, attempts } = await engineFixture();
  try {
    const run = await engine.execute(
      id,
      {
        prompt: ({ nodeKey, attempt }) => {
          if (nodeKey === "step-2" && attempt === 1)
            throw new Error("temporary");
          return { out: nodeKey };
        },
      },
      { maxAttempts: 2 },
    );
    expect(run.status).toBe("succeeded");
    expect(
      (await attempts()).map((row) => [row.nodeKey, row.attempt, row.status]),
    ).toEqual([
      ["step-1", 1, "succeeded"],
      ["step-2", 1, "failed"],
      ["step-2", 2, "succeeded"],
      ["step-3", 1, "succeeded"],
      ["step-4", 1, "succeeded"],
    ]);
    expect((await transitions.history(id)).map((row) => row.event)).toEqual([
      "start",
      "succeed",
    ]);
  } finally {
    await app.close();
  }
});

test("retry exhaustion ends the run exactly once", async () => {
  const { app, id, engine, transitions, attempts } = await engineFixture();
  try {
    const run = await engine.execute(
      id,
      {
        prompt: () => {
          throw new Error("private");
        },
      },
      { maxAttempts: 2 },
    );
    expect(run.status).toBe("failed");
    expect((await attempts()).map((row) => [row.attempt, row.status])).toEqual([
      [1, "failed"],
      [2, "failed"],
    ]);
    expect((await transitions.history(id)).map((row) => row.event)).toEqual([
      "start",
      "fail",
    ]);
  } finally {
    await app.close();
  }
});

test("queued cancellation prevents a worker from starting", async () => {
  const { app, id, engine, transitions, attempts } = await engineFixture();
  try {
    const cancelled = await engine.cancel(id, { reason: "requested" });
    expect(cancelled).toMatchObject({ status: "cancelled", startedAt: null });
    await expect(engine.execute(id, {})).rejects.toThrow("Cannot apply");
    expect(await attempts()).toEqual([]);
    expect((await transitions.history(id))[0]).toMatchObject({
      event: "cancel",
      metadata: { reason: "requested" },
    });
  } finally {
    await app.close();
  }
});

test("cancellation commits before a handler returns and discards late results", async () => {
  const { app, id, engine, transitions, attempts } = await engineFixture();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let entered!: () => void;
  const started = new Promise<void>((resolve) => {
    entered = resolve;
  });
  const executing = engine.execute(
    id,
    {
      prompt: async () => {
        entered();
        await gate;
        return { out: "late result" };
      },
    },
    { maxAttempts: 2 },
  );
  try {
    await Promise.race([started, executing]);
    await expect(engine.execute(id, {})).rejects.toThrow("Cannot apply");
    await expect(transitions.transition(id, "succeed")).rejects.toThrow(
      "active attempt",
    );
    const cancelled = await transitions.transition(id, "cancel");
    const rows = await attempts();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      status: "cancelled",
      finishedAt: cancelled.finishedAt,
      output: null,
    });
    release();
    expect((await executing).status).toBe("cancelled");
    expect(await attempts()).toEqual(rows);
    expect((await transitions.history(id)).map((row) => row.event)).toEqual([
      "start",
      "cancel",
    ]);
  } finally {
    release();
    await executing.catch(() => {});
    await app.close();
  }
});

test("playground routes only the selected port and rolls back the preview", async () => {
  const app = await NestFactory.create(AppModule, {
    logger: false,
    abortOnError: false,
  });
  try {
    await app.listen(0, "127.0.0.1");
    const url = await app.getUrl();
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

test("concurrent and late deliveries share one locked claim and audit trail", async () => {
  const { app, id, engine, transitions, attempts } = await engineFixture();
  try {
    const job = { name: jobName, id, data: { runId: id } };
    const deliver = () =>
      processRun(
        {
          execute: (runId) =>
            engine.execute(
              runId,
              promptHandlers(async ({ prompt }) => prompt),
            ),
        },
        job,
      );
    await Promise.all([deliver(), deliver()]);
    await deliver();
    expect((await transitions.history(id)).map((row) => row.event)).toEqual([
      "start",
      "succeed",
    ]);
    expect(await attempts()).toHaveLength(4);
  } finally {
    await app.close();
  }
});

test("expired worker resumes at the unfinished branch and fences the previous owner", async () => {
  const { app, id, transitions, attempts } = await engineFixture();
  const runs = app.get(DataSource).getRepository(WorkflowRunEntity);
  const first = freshLease();
  const second = { ...freshLease(), replayableKinds: new Set(["prompt"]) };
  const original = new WorkflowRuntime(new TypeOrmExecutionStore(runs, first));
  const replacement = new WorkflowRuntime(
    new TypeOrmExecutionStore(runs, second),
  );
  const entered = Promise.withResolvers<void>();
  const late = Promise.withResolvers<void>();
  const resumed = Promise.withResolvers<void>();
  const finish = Promise.withResolvers<void>();
  const running = original.execute(
    id,
    {
      prompt: async ({ nodeKey }) => {
        if (nodeKey === "step-2") {
          entered.resolve();
          await late.promise;
        }
        return { out: nodeKey };
      },
    },
    { maxConcurrency: 2 },
  );
  const calls: string[] = [];
  const handlers = {
    prompt: async ({ nodeKey, attempt, inputs }: NodeContext) => {
      calls.push(nodeKey);
      if (nodeKey === "step-2") {
        resumed.resolve();
        await finish.promise;
        return { out: attempt };
      }
      return { out: inputs.map((i) => i.value) };
    },
  };
  let recovering: Promise<WorkflowRunEntity> | undefined;
  try {
    await Promise.race([entered.promise, running]);
    for (
      let i = 0;
      i < 100 &&
      !(await attempts()).some(
        (a) => a.nodeKey === "step-3" && a.status === "succeeded",
      );
      i++
    )
      await Bun.sleep(10);
    expect((await attempts()).find((a) => a.nodeKey === "step-3")?.status).toBe(
      "succeeded",
    );
    const initial = await runs.findOneByOrFail({ id });
    await heartbeat(runs, id, first);
    expect(
      (await runs.findOneByOrFail({ id })).leaseUntil?.getTime() ?? 0,
    ).toBeGreaterThan(initial.leaseUntil?.getTime() ?? 0);
    await expect(replacement.execute(id, handlers)).rejects.toThrow(
      "Cannot apply",
    );
    await runs.update(id, { leaseUntil: new Date(0) });
    await heartbeat(runs, id, first);
    expect((await runs.findOneByOrFail({ id })).leaseUntil).toEqual(
      new Date(0),
    );
    recovering = replacement.execute(id, handlers);
    await Promise.race([resumed.promise, recovering]);
    const owner = await runs.findOneByOrFail({ id });
    expect(owner.workerToken).toBe(second.token);
    await heartbeat(runs, id, first);
    expect((await runs.findOneByOrFail({ id })).leaseUntil).toEqual(
      owner.leaseUntil,
    );
    late.resolve();
    await expect(running).rejects.toBeInstanceOf(LeaseLostError);
    finish.resolve();
    expect(await recovering).toMatchObject({
      status: "succeeded",
      startedAt: initial.startedAt,
      recoveryCount: 1,
      workerToken: null,
      leaseUntil: null,
      output: { "step-4": { out: [2, "step-3"] } },
    });
    expect(calls).toEqual(["step-2", "step-4"]);
    expect(
      (await attempts()).map((a) => [a.nodeKey, a.attempt, a.status]),
    ).toEqual([
      ["step-1", 1, "succeeded"],
      ["step-2", 1, "failed"],
      ["step-2", 2, "succeeded"],
      ["step-3", 1, "succeeded"],
      ["step-4", 1, "succeeded"],
    ]);
    expect((await transitions.history(id)).map((t) => t.event)).toEqual([
      "start",
      "succeed",
    ]);
  } finally {
    late.resolve();
    finish.resolve();
    await Promise.allSettled([running, recovering]);
    await app.close();
  }
});

for (const reason of ["unapproved handler", "recovery limit"]) {
  test(`expired run fails safely on ${reason}`, async () => {
    const { app, id, transitions, attempts } = await engineFixture();
    try {
      const db = app.get(DataSource);
      const runs = db.getRepository(WorkflowRunEntity);
      const run = await transitions.transition(id, "start");
      await runs.update(id, {
        workerToken: crypto.randomUUID(),
        leaseUntil: new Date(0),
        recoveryCount: reason === "recovery limit" ? 3 : 0,
      });
      await db.manager.insert(NodeAttemptEntity, {
        runId: id,
        versionId: run.versionId,
        nodeKey: "step-1",
        attempt: 1,
        startedAt: new Date(),
      });
      const runtime = new WorkflowRuntime(
        new TypeOrmExecutionStore(runs, freshLease()),
      );
      let called = false;
      const end = await runtime.execute(id, {
        prompt: () => {
          called = true;
          return {};
        },
      });
      expect(called).toBe(false);
      expect(end.status).toBe("failed");
      expect(end.errorMessage).toContain(
        reason === "recovery limit" ? "limit" : "manual review",
      );
      expect(end.leaseUntil).toBeNull();
      expect((await attempts())[0].status).toBe("cancelled");
      expect((await transitions.history(id)).map((t) => t.event)).toEqual([
        "start",
        "fail",
      ]);
    } finally {
      await app.close();
    }
  });
}

test.skipIf(process.env.TEST_REDIS !== "1")(
  "sweeps deduplicate the same expired generation while allowing a new owner",
  async () => {
    const { recoverExpired } = await import("./queue/recovery");
    const { createProducer } = await import("./queue/producer");
    const name = `test-recovery-${crypto.randomUUID()}`;
    const queue = createProducer(name);
    const { app, id, transitions } = await engineFixture();
    const runs = app.get(DataSource).getRepository(WorkflowRunEntity);
    const delivery = runJob(id);
    try {
      await transitions.transition(id, "start");
      await recoverExpired(runs, name);
      expect(await queue.getWaitingCount()).toBe(0);
      await runs.update(id, {
        workerToken: crypto.randomUUID(),
        leaseUntil: new Date(Date.now() + 60000),
      });
      await recoverExpired(runs, name);
      expect(await queue.getWaitingCount()).toBe(0);
      await runs.update(id, { leaseUntil: new Date(0) });
      await queue.add(jobName, delivery.data, delivery.options);
      await Promise.all([
        recoverExpired(runs, name),
        recoverExpired(runs, name),
      ]);
      expect(await queue.getWaitingCount()).toBe(2);
      const job = await queue.getJob(runJob(id, 0).options.jobId);
      expect(job?.data).toEqual({ runId: id });
      await runs.update(id, { recoveryCount: 1 });
      await recoverExpired(runs, name);
      expect(await queue.getWaitingCount()).toBe(3);
    } finally {
      await transitions.transition(id, "cancel");
      await app.close();
      await queue.drain();
      await queue.close();
    }
  },
  15000,
);

test("playground saves drafts, freezes published graphs and tracks the dispatched run", async () => {
  const app = await NestFactory.create(AppModule, {
    logger: false,
    abortOnError: false,
  });
  try {
    await app.listen(0, "127.0.0.1");
    const url = await app.getUrl();
    const sent: string[] = [];
    const queue = app.get(RunQueueService);
    queue.dispatch = async () => {
      throw new Error("offline");
    };
    const request = (path: string, method = "GET", body?: unknown) =>
      fetch(`${url}/playground/${path}`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    const draft = {
      name: "Orders",
      nodes: [
        {
          id: "start",
          kind: "manual",
          config: { json: '{"a":1}' },
          label: "Start here",
          x: 11,
          y: -5,
        },
        {
          id: "end",
          kind: "output",
          config: {},
          label: "Result",
          x: 400,
          y: 20,
        },
      ],
      edges: [{ source: "start", sourcePort: "out", target: "end" }],
    };
    const created = await request("workflows", "POST", { ...draft, edges: [] });
    expect(created.status).toBe(201);
    const { id, revision, versionId } = await created.json();
    const path = `workflows/${id}`;
    expect(await request("workflows").then((r) => r.json())).toContainEqual({
      id,
      name: draft.name,
    });
    expect((await fetch(`${url}/workflows/${id}`)).status).toBe(404);
    expect(
      (await request(`${path}/publish`, "POST", { revision })).status,
    ).toBe(400);
    expect((await request(`versions/${versionId}/runs`, "POST")).status).toBe(
      404,
    );
    const saved = await request(path, "PUT", { ...draft, revision }).then((r) =>
      r.json(),
    );
    expect(saved.versionId).toBe(versionId);
    expect((await request(path, "PUT", { ...draft, revision })).status).toBe(
      409,
    );
    const loaded = await request(path).then((r) => r.json());
    expect(loaded.nodes).toContainEqual(draft.nodes[0]);
    expect(loaded.edges).toEqual(draft.edges);
    const published = await request(`${path}/publish`, "POST", {
      revision: saved.revision,
    }).then((r) => r.json());
    expect(published.published).toBe(true);
    const job = await request(`versions/${versionId}/runs`, "POST").then((r) =>
      r.json(),
    );
    expect(job.dispatched).toBe(false);
    const runId = job.runId;
    expect((await request(path).then((r) => r.json())).runId).toBe(runId);
    queue.dispatch = async (id) => {
      sent.push(id);
    };
    expect((await request(`runs/${runId}/dispatch`, "POST")).status).toBe(201);
    expect(sent).toEqual([runId]);
    const next = await request(path, "PUT", {
      ...draft,
      nodes: [],
      edges: [],
      revision: published.revision,
    }).then((r) => r.json());
    expect(next.versionNo).toBe(2);
    expect(next.published).toBe(false);
    expect(next.versionId).not.toBe(versionId);
    const status = () => request(`runs/${runId}`).then((r) => r.json());
    expect((await status()).status).toBe("queued");
    await processRun(app.get(ExecutionEngineService), {
      id: runId,
      name: jobName,
      data: { runId },
    });
    const result = await status();
    expect(result.status).toBe("succeeded");
    expect(result.attempts).toHaveLength(2);
    expect(result.output).toEqual({ end: { out: { a: 1 } } });

    const history = async (suffix = "") =>
      request(`${path}/runs${suffix}`).then((r) => r.json());
    const detail = await history(`/${runId}`);
    expect(detail.versionNo).toBe(1);
    expect(detail.nodes[0].label).toBe("Start here");
    expect(detail.nodes[0].inputs[0].value).toEqual({ a: 1 });
    expect(detail.nodes[1].inputs).toEqual([
      { source: "start", sourcePort: "out", value: { a: 1 } },
    ]);
    expect(detail.nodes[1].attempts[0].output).toEqual({ out: { a: 1 } });
    const other = await request("workflows", "POST", draft).then((r) =>
      r.json(),
    );
    expect((await request(`workflows/${other.id}/runs/${runId}`)).status).toBe(
      404,
    );
    expect((await request(`${path}/runs?before=bad`)).status).toBe(400);
    const branched = {
      ...draft,
      revision: next.revision,
      nodes: [
        ...draft.nodes,
        {
          id: "route",
          label: "Route",
          x: 1,
          y: 2,
          kind: "condition",
          config: { field: "a", operator: "gte", value: "2" },
        },
        {
          id: "fail",
          label: "Missing field",
          x: 4,
          y: 3,
          kind: "math",
          config: { field: "missing", operator: "add", value: "10" },
        },
      ],
      edges: [
        { source: "start", target: "route", sourcePort: "out" },
        { source: "route", target: "end", sourcePort: "yes" },
        { source: "route", target: "fail", sourcePort: "no" },
      ],
    };
    const v2 = await request(path, "PUT", branched).then((r) => r.json());
    expect(
      (await request(`${path}/publish`, "POST", { revision: v2.revision }))
        .status,
    ).toBe(201);
    const createRun = () =>
      request(`versions/${v2.versionId}/runs`, "POST").then((r) => r.json());
    const failed = await createRun();
    await processRun(app.get(ExecutionEngineService), {
      id: failed.runId,
      name: jobName,
      data: { runId: failed.runId },
    });
    const failedRun = await history(`/${failed.runId}`);
    expect(failedRun.status).toBe("failed");
    expect(failedRun.nodes).toContainEqual(
      expect.objectContaining({ id: "end", inputs: [], attempts: [] }),
    );
    expect(failedRun.nodes).toContainEqual(
      expect.objectContaining({
        id: "fail",
        inputs: [{ source: "route", sourcePort: "no", value: { a: 1 } }],
        attempts: [expect.objectContaining({ status: "failed", output: null })],
      }),
    );
    for (let i = 0; i < 19; i++) await createRun();
    const first = await history();
    expect(first.runs).toHaveLength(20);
    expect(first.runs[0].versionNo).toBe(2);
    expect(first.runs[19].id).toBe(failed.runId);
    const last = await history(`?before=${first.next}`);
    expect(last.runs).toEqual([
      expect.objectContaining({ id: runId, versionNo: 1 }),
    ]);
    expect(last.next).toBeNull();
    const retry = (id: string) => request(`${path}/runs/${id}/retry`, "POST");
    expect((await retry(runId)).status).toBe(409);
    expect((await retry(first.runs[0].id)).status).toBe(409);
    expect(
      (
        await request(
          `workflows/${other.id}/runs/${failed.runId}/retry`,
          "POST",
        )
      ).status,
    ).toBe(404);
    expect(failedRun.failedNode).toBe("fail");
    queue.dispatch = async () => {
      throw new Error("offline");
    };
    const [one, two] = await Promise.all([
      retry(failed.runId),
      retry(failed.runId),
    ]);
    expect(one.status).toBe(201);
    const child = await one.json();
    expect(child.dispatched).toBe(false);
    expect(await two.json()).toEqual(child);
    queue.dispatch = async (id) => {
      sent.push(id);
    };
    expect((await retry(failed.runId).then((r) => r.json())).runId).toBe(
      child.runId,
    );
    expect(sent.at(-1)).toBe(child.runId);
    const runs = app.get(DataSource).getRepository(WorkflowRunEntity);
    const again = await executeLeased(runs, child.runId, handlers);
    expect(again.status).toBe("failed");
    const retried = await history(`/${child.runId}`);
    expect(retried.retryOf).toBe(failed.runId);
    expect(retried.retryNode).toBe("fail");
    expect(retried.nodes[0].reusedFrom).toBe(failed.runId);
    expect(retried.nodes).toContainEqual(
      expect.objectContaining({
        id: "fail",
        inputs: [{ source: "route", sourcePort: "no", value: { a: 1 } }],
      }),
    );
    expect(await history(`/${failed.runId}`)).toEqual(failedRun);
    const third = await retry(child.runId).then((r) => r.json());
    const calls: string[] = [];
    const result3 = await executeLeased(runs, third.runId, {
      ...handlers,
      math: (ctx) => {
        calls.push(ctx.nodeKey);
        return { out: ctx.inputs[0].value };
      },
    });
    expect(result3.output).toEqual({ fail: { out: { a: 1 } } });
    expect(calls).toEqual(["fail"]);
    expect(
      await runs.manager.countBy(NodeAttemptEntity, { runId: third.runId }),
    ).toBe(1);
    expect((await history(`/${third.runId}`)).nodes[0].reusedFrom).toBe(
      failed.runId,
    );
    expect(
      (await request(`runs/${third.runId}`).then((r) => r.json())).attempts,
    ).toHaveLength(3);
  } finally {
    await app.close();
  }
});

test("history preserves merge input order and all attempts after retry", async () => {
  const app = await NestFactory.create(AppModule, {
    logger: false,
    abortOnError: false,
  });
  try {
    await app.listen(0, "127.0.0.1");
    const url = `${await app.getUrl()}/playground/workflows`;
    const post = (path: string, body: unknown) =>
      fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }).then((r) => r.json());
    const node = (
      id: string,
      kind: string,
      config: Record<string, string> = {},
    ) => ({ id, kind, config, label: id, x: 0, y: 0 });
    const draft = await post(url, {
      name: "Parallel review",
      nodes: [
        node("start", "manual", { json: "{}" }),
        node("a", "set", { field: "v", value: "1" }),
        node("b", "set", { field: "v", value: "2" }),
        node("join", "merge"),
      ],
      edges: [
        ["start", "b"],
        ["b", "join"],
        ["start", "a"],
        ["a", "join"],
      ].map(([source, target]) => ({ source, target, sourcePort: "out" })),
    });
    const path = `${url}/${draft.id}`;
    await post(`${path}/publish`, { revision: draft.revision });
    const engine = app.get(ExecutionEngineService);
    const run = await engine.enqueue(draft.versionId);
    await engine.execute(
      run.id,
      {
        ...handlers,
        merge: (ctx) => {
          if (ctx.attempt === 1) throw new Error("private handler error");
          return handlers.merge(ctx);
        },
      },
      { maxAttempts: 2, maxConcurrency: 2 },
    );
    const detail = await fetch(`${path}/runs/${run.id}`).then((r) => r.json());
    const join = detail.nodes.at(-1);
    expect(join.inputs).toEqual([
      { source: "a", sourcePort: "out", value: { v: 1 } },
      { source: "b", sourcePort: "out", value: { v: 2 } },
    ]);
    expect(join.attempts).toEqual([
      expect.objectContaining({ status: "failed", attempt: 1, output: null }),
      expect.objectContaining({
        status: "succeeded",
        attempt: 2,
        output: { out: { v: 2 } },
      }),
    ]);
    expect(JSON.stringify(detail)).not.toContain("private handler error");
  } finally {
    await app.close();
  }
});

test("history cancellation is scoped, idempotent and fences queued and leased workers", async () => {
  const app = await NestFactory.create(AppModule, {
    logger: false,
    abortOnError: false,
  });
  const entered = Promise.withResolvers<void>();
  const resume = Promise.withResolvers<void>();
  let executing: Promise<WorkflowRunEntity> | undefined;
  try {
    await app.listen(0, "127.0.0.1");
    const url = `${await app.getUrl()}/playground/workflows`;
    const post = (path: string, body?: unknown) =>
      fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    const draft = {
      name: "Cancel example",
      nodes: [
        {
          id: "start",
          kind: "manual",
          config: { json: '{"total":7}' },
          x: 1,
          y: 2,
          label: "Start",
        },
        {
          id: "slow",
          kind: "math",
          config: { field: "total", value: "2", operator: "multiply" },
          x: 2,
          y: 2,
          label: "Slow",
        },
        { id: "end", kind: "output", config: {}, x: 3, y: 2, label: "End" },
      ],
      edges: [
        { source: "start", target: "slow", sourcePort: "out" },
        { source: "slow", target: "end", sourcePort: "out" },
      ],
    };
    const { id, revision, versionId } = await post(url, draft).then((r) =>
      r.json(),
    );
    const other = await post(url, draft).then((r) => r.json());
    await post(`${url}/${id}/publish`, { revision });
    const engine = app.get(ExecutionEngineService);
    const transitions = app.get(RunTransitionsService);
    const runs = app.get(DataSource).getRepository(WorkflowRunEntity);
    const cancel = (runId: string, workflow = id) =>
      post(`${url}/${workflow}/runs/${runId}/cancel`);
    const removed: string[] = [];
    app.get(RunQueueService).removeWaiting = async (runId) => {
      removed.push(runId);
      throw new Error("Redis offline");
    };
    const queued = await engine.enqueue(versionId);
    expect((await cancel(queued.id, other.id)).status).toBe(404);
    const responses = await Promise.all([cancel(queued.id), cancel(queued.id)]);
    expect(responses.map((r) => r.status)).toEqual([200, 200]);
    expect(removed).toEqual([queued.id]);
    expect((await transitions.history(queued.id)).map((t) => t.event)).toEqual([
      "cancel",
    ]);
    await processRun(engine, {
      id: queued.id,
      name: jobName,
      data: { runId: queued.id },
    });
    expect(
      await runs.manager.countBy(NodeAttemptEntity, { runId: queued.id }),
    ).toBe(0);
    const active = await engine.enqueue(versionId);
    executing = executeLeased(runs, active.id, {
      ...handlers,
      math: async (ctx) => {
        entered.resolve();
        await resume.promise;
        return handlers.math(ctx);
      },
    });
    await Promise.race([entered.promise, executing]);
    expect((await cancel(active.id)).status).toBe(200);
    expect(await runs.findOneByOrFail({ id: active.id })).toMatchObject({
      status: "cancelled",
      workerToken: null,
      leaseUntil: null,
      output: null,
    });
    resume.resolve();
    expect((await executing).status).toBe("cancelled");
    const detail = await fetch(`${url}/${id}/runs/${active.id}`).then((r) =>
      r.json(),
    );
    expect(detail.status).toBe("cancelled");
    expect(detail.nodes[0].attempts[0].output).toEqual({ out: { total: 7 } });
    expect(detail.nodes[1].attempts[0]).toMatchObject({
      status: "cancelled",
      output: null,
    });
    expect(detail.nodes[2].attempts).toEqual([]);
    expect((await transitions.history(active.id)).map((t) => t.event)).toEqual([
      "start",
      "cancel",
    ]);
    const done = await engine.enqueue(versionId);
    await engine.execute(done.id, handlers);
    expect((await cancel(done.id)).status).toBe(409);
    expect((await runs.findOneByOrFail({ id: done.id })).status).toBe(
      "succeeded",
    );
    expect(removed).toEqual([queued.id]);
  } finally {
    resume.resolve();
    await executing;
    await app.close();
  }
});

test("history reruns start at the original trigger with isolated, editable input", async () => {
  const app = await NestFactory.create(AppModule, {
    logger: false,
    abortOnError: false,
  });
  try {
    await app.listen(0, "127.0.0.1");
    const url = `${await app.getUrl()}/playground/workflows`;
    const post = (path: string, body: unknown = {}, method = "POST") =>
      fetch(path, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    const draft = {
      name: "Rerun",
      nodes: [
        {
          id: "start",
          kind: "manual",
          config: { json: '{"total":12}' },
          x: 1,
          y: 2,
          label: "Start",
        },
        {
          id: "double",
          kind: "math",
          config: { field: "total", value: "2", operator: "multiply" },
          x: 2,
          y: 2,
          label: "Double",
        },
      ],
      edges: [{ source: "start", target: "double", sourcePort: "out" }],
    };
    const { id, revision, versionId } = await post(url, draft).then((r) =>
      r.json(),
    );
    const other = await post(url, draft).then((r) => r.json());
    const path = `${url}/${id}`;
    const published = await post(`${path}/publish`, { revision }).then((r) =>
      r.json(),
    );
    const queue = app.get(RunQueueService);
    const sent: string[] = [];
    queue.dispatch = async (runId) => {
      sent.push(runId);
    };
    const runs = app.get(DataSource).getRepository(WorkflowRunEntity);
    const original = await app.get(ExecutionEngineService).enqueue(versionId);
    const execute = (runId: string) =>
      processRun(
        { execute: (id, handlers) => executeLeased(runs, id, handlers) },
        { id: runId, name: jobName, data: { runId } },
      );
    await execute(original.id);
    const read = (runId: string) =>
      fetch(`${path}/runs/${runId}`).then((r) => r.json());
    const originalDetail = await read(original.id);
    expect(originalDetail.input).toEqual({ total: 12 });
    const next = await post(
      path,
      {
        ...draft,
        revision: published.revision,
        nodes: [draft.nodes[0]],
        edges: [],
      },
      "PUT",
    ).then((r) => r.json());
    expect(
      (await post(`${path}/publish`, { revision: next.revision })).status,
    ).toBe(201);
    const rerun = (rid: string, body: unknown = {}) =>
      post(`${path}/runs/${rid}/rerun`, body);
    expect(
      (await post(`${url}/${other.id}/runs/${original.id}/rerun`)).status,
    ).toBe(404);
    for (const body of [
      { input: [] },
      { input: null },
      { input: 42 },
      { input: { bad: "\0" } },
      { versionId: next.versionId },
    ])
      expect((await rerun(original.id, body)).status).toBe(400);
    expect(await runs.countBy({ versionId })).toBe(1);
    const same = await rerun(original.id).then((r) => r.json());
    const input = { total: 19, nested: { active: false } };
    const edited = await rerun(original.id, { input }).then((r) => r.json());
    expect(sent).toEqual([same.runId, edited.runId]);
    for (const [index, rid] of sent.entries()) {
      await execute(rid);
      const detail = await read(rid);
      expect(detail).toMatchObject({
        status: "succeeded",
        versionNo: 1,
        rerunOf: original.id,
        retryOf: null,
      });
      expect(detail.nodes[0].reusedFrom).toBeNull();
      expect(detail.nodes[0].inputs[0].value).toEqual(
        index ? input : { total: 12 },
      );
      expect(detail.nodes[1].attempts[0].output.out.total).toBe(
        index ? 38 : 24,
      );
    }
    expect(await read(original.id)).toEqual(originalDetail);
    queue.dispatch = async () => {
      throw new Error("offline");
    };
    const repeated = await rerun(edited.runId).then((r) => r.json());
    expect(repeated.dispatched).toBe(false);
    expect(await read(repeated.runId)).toMatchObject({
      status: "queued",
      input,
      rerunOf: edited.runId,
    });
    const empty = await rerun(original.id, { input: {} }).then((r) => r.json());
    await execute(empty.runId);
    const retry = await post(`${path}/runs/${empty.runId}/retry`).then((r) =>
      r.json(),
    );
    expect((await read(retry.runId)).input).toEqual({});
    const fixed = await rerun(retry.runId, { input: { total: 7 } }).then((r) =>
      r.json(),
    );
    await execute(fixed.runId);
    expect((await read(fixed.runId)).nodes[1].attempts[0].output).toEqual({
      out: { total: 14 },
    });
    expect(
      await runs.manager.countBy(NodeAttemptEntity, { runId: fixed.runId }),
    ).toBe(2);
  } finally {
    await app.close();
  }
});
