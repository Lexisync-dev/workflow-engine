import "reflect-metadata";
import { expect, test } from "bun:test";
import {
  LeaseLostError,
  NodeAttemptEntity,
  TypeOrmExecutionStore,
  WorkflowRunEntity,
} from "@workflow/database";
import { type NodeContext, WorkflowRuntime } from "@workflow/engine";
import { jobName, runJob } from "@workflow/queue";
import { DataSource } from "typeorm";
import { processRun } from "../../apps/worker/src/processors/workflow.processor";
import { heartbeat } from "../../apps/worker/src/recovery/heartbeat";
import { freshLease } from "../../apps/worker/src/recovery/lease";

import { useTestDatabase } from "./fixtures/database";
import { engineFixture, promptHandlers } from "./fixtures/engine";

useTestDatabase();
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
    const { recoverExpired } = await import(
      "../../apps/worker/src/recovery/recovery-scanner"
    );
    const { createProducer } = await import("@workflow/queue");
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
