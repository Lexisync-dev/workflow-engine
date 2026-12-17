import "reflect-metadata";
import { expect, test } from "bun:test";
import { WorkflowRunEntity } from "@workflow/database";
import { DataSource } from "typeorm";

import { useTestDatabase } from "./fixtures/database";
import { engineFixture, promptHandlers } from "./fixtures/engine";

useTestDatabase();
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
