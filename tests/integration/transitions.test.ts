import "reflect-metadata";
import { expect, test } from "bun:test";
import {
  databaseOptions,
  WorkflowRunEntity,
  WorkflowVersionEntity,
} from "@workflow/database";
import { DataSource } from "typeorm";
import { RunTransitionsService } from "../../apps/api/src/modules/executions/services/run-transitions.service";
import { insertWorkflow } from "../../apps/api/src/modules/legacy-prompts/prompt-graph";

import { useTestDatabase } from "./fixtures/database";

useTestDatabase();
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
