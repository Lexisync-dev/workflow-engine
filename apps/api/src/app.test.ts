import "reflect-metadata";
import { afterAll, beforeAll, expect, test } from "bun:test";
import { join } from "node:path";
import { NestFactory } from "@nestjs/core";
import { DataSource } from "typeorm";
import { AppModule } from "./app.module";
import { InitialWorkflows1797434000000 } from "./database/migrations/1797434000000-initial-workflows";
import { WorkflowGraph1797438000000 } from "./database/migrations/1797438000000-workflow-graph";
import { RunTransitions1797456000000 } from "./database/migrations/1797456000000-run-transitions";
import { databaseOptions } from "./database/options";
import { WorkspaceEntity } from "./database/workspace.entity";
import { insertWorkflow } from "./workflows/prompt-graph";
import { NodeAttemptEntity, WorkflowRunEntity } from "./workflows/run.entity";
import { RunTransitionsService } from "./workflows/run-transitions.service";
import {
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

test("workflow and attempt events persist against PostgreSQL lifecycle constraints", async () => {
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
    const attempts = manager.getRepository(NodeAttemptEntity);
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
    const key = { runId, versionId: version.id, nodeKey: "step-1" };
    for (const attempt of [1, 2]) {
      await attempts.insert({ ...key, attempt, startedAt: start });
      const record = await attempts.findOneByOrFail({ ...key, attempt });
      expect(record.status).toBe("running");
      record.applyEvent(attempt === 1 ? "fail" : "succeed", start);
      await attempts.save(record);
    }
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
    expect(() => saved.applyEvent("cancel", start)).toThrow();
    expect(saved.status).toBe("succeeded");
    const history = await attempts.find({
      where: key,
      order: { attempt: "ASC" },
    });
    expect(history.map((row) => row.status)).toEqual(["failed", "succeeded"]);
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
