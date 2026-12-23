import "reflect-metadata";
import { expect, test } from "bun:test";
import { NestFactory } from "@nestjs/core";
import {
  dispatchDueWaits,
  WorkflowRunEntity,
  WorkflowRunTransitionEntity,
} from "@workflow/database";
import {
  executeLeased,
  executors,
  isDuplicateDelivery,
} from "@workflow/orchestrator";
import { DataSource } from "typeorm";
import { AppModule } from "../../apps/api/src/app.module";
import { configureHttp } from "../../apps/api/src/http.config";
import { RunQueueService } from "../../apps/api/src/infrastructure/queue/run-queue.service";
import { ExecutionEngineService } from "../../apps/api/src/modules/executions/services/execution-engine.service";
import { useTestDatabase } from "./fixtures/database";

useTestDatabase();
test("Wait suspends and restores one run across deliveries, lease loss and cancellation", async () => {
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
    const config = { mode: "duration", unit: "hours", amount: "0", until: "" };
    const nodes = [
      { id: "start", kind: "manual", config: { json: '{"total":25}' } },
      { id: "one", kind: "wait", config },
      { id: "two", kind: "wait", config },
      { id: "end", kind: "output", config: {} },
    ];
    const edges = nodes.slice(1).map(({ id }, i) => ({
      source: nodes[i].id,
      target: id,
      sourcePort: "out",
    }));
    const graph = { nodes, edges };
    await api("execute", graph, 400);
    config.amount = "1";
    const preview = await api("execute", graph);
    expect(preview.output).toEqual({ end: { out: { total: 25 } } });
    const { id, revision, versionId } = await api("workflows", {
      name: "Wait twice",
      nodes: nodes.map((n) => ({ ...n, x: 0, y: 0, label: n.id })),
      edges,
    });
    const path = `workflows/${id}`;
    await api(`${path}/publish`, { revision });
    expect(
      (await api("dependencies")).find(
        (d: { workflowId: string }) => d.workflowId === id,
      ),
    ).toMatchObject({
      node: "start",
      kind: "manual",
      broken: false,
      active: false,
    });
    const engine = app.get(ExecutionEngineService);
    const db = app.get(DataSource);
    const runs = db.getRepository(WorkflowRunEntity);
    app.get(RunQueueService).removeWaiting = async () => {};
    app.get(RunQueueService).dispatch = async () => {};
    const debug = `versions/${versionId}/debug`;
    await api(debug, { breakpoints: ["one"] }, 409);
    await api(debug, { breakpoints: [] }, 400);
    const failure = await api(debug, { breakpoints: [], onFailure: true });
    let calls = 0;
    const broken = {
      ...executors,
      manual: () => {
        calls++;
        throw new Error("fixture");
      },
    };
    const stopped = await executeLeased(runs, failure.runId, broken);
    expect(stopped.status).toBe("waiting");
    expect((await api(`runs/${failure.runId}`)).wait.failure).toBe(true);
    await api(`runs/${failure.runId}/continue`, { nodeKey: "start" }, 409);
    await api(
      `runs/${failure.runId}/continue`,
      { nodeKey: "start", failure: true },
      200,
    );
    expect((await executeLeased(runs, failure.runId, broken)).status).toBe(
      "failed",
    );
    expect(calls).toBe(1);
    for (const equals of ["25", "24"]) {
      const conditional = await api(debug, {
        breakpoints: ["end"],
        field: "total",
        equals,
      });
      for (const key of ["one", "two"]) {
        expect(
          (await executeLeased(runs, conditional.runId, executors)).waitNode,
        ).toBe(key);
        await runs.update(conditional.runId, { resumeAt: new Date(0) });
      }
      const result = await executeLeased(runs, conditional.runId, executors);
      expect(result.status).toBe(equals === "25" ? "waiting" : "succeeded");
      if (equals === "25")
        await api(`${path}/runs/${conditional.runId}/cancel`, {}, 200);
    }
    const hold = await api(debug, { breakpoints: ["start"] });
    const paused = await executeLeased(runs, hold.runId, executors);
    expect(paused.status).toBe("waiting");
    const endpoint = `runs/${hold.runId}`;
    expect((await api(endpoint)).wait.breakpoint).toBe(true);
    await api(`${endpoint}/continue`, { nodeKey: "end" }, 409);
    await api(`${endpoint}/continue`, { nodeKey: "start", step: true }, 200);
    await api(`${endpoint}/continue`, { nodeKey: "start" }, 409);
    expect((await executeLeased(runs, hold.runId, executors)).waitNode).toBe(
      "one",
    );
    await api(`${endpoint}/continue`, { nodeKey: "one" }, 409);
    for (const key of ["two", "end"]) {
      await runs.update(hold.runId, { resumeAt: new Date(0) });
      expect((await executeLeased(runs, hold.runId, executors)).waitNode).toBe(
        key,
      );
    }
    expect((await api(endpoint)).wait.breakpoint).toBe(true);
    await api(`${path}/runs/${hold.runId}/cancel`, {}, 200);
    const run = await engine.enqueue(versionId);
    const deliver = () => executeLeased(runs, run.id, executors);
    const first = await deliver();
    expect(first).toMatchObject({
      status: "waiting",
      workerToken: null,
      leaseUntil: null,
      finishedAt: null,
      waitNode: "one",
      recoveryCount: 0,
    });
    const detail = await api(`${path}/runs/${run.id}`);
    expect(detail.wait).toEqual({
      nodeKey: "one",
      resumeAt: first.resumeAt?.toISOString(),
    });
    expect((await api(`runs/${run.id}`)).wait).toEqual(detail.wait);
    expect(detail.nodes[1].inputs[0].value).toEqual({ total: 25 });
    expect(detail.nodes[1].attempts).toEqual([]);
    expect((await api(`${path}/runs`)).runs[0].wait).toEqual(detail.wait);
    expect(await deliver().catch(isDuplicateDelivery)).toBe(true);
    const deliveries: string[] = [];
    const scan = () =>
      dispatchDueWaits(db, async (key) => {
        deliveries.push(key);
      });
    await scan();
    expect(deliveries).toEqual([]);
    const advance = () => runs.update(run.id, { resumeAt: new Date(0) });
    await advance();
    await expect(
      dispatchDueWaits(db, async () => {
        throw new Error("offline");
      }),
    ).rejects.toThrow("offline");
    await scan();
    expect(deliveries).toEqual([run.id]);
    const race = await Promise.allSettled([deliver(), deliver()]);
    expect(race.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await runs.findOneByOrFail({ id: run.id })).toMatchObject({
      status: "waiting",
      waitNode: "two",
      recoveryCount: 0,
      startedAt: first.startedAt,
    });
    await advance();
    // Lose the lease after resume commits, before the Wait output is saved.
    await expect(
      executeLeased(runs, run.id, {
        ...executors,
        wait: async (ctx) => {
          await runs.update(run.id, { leaseUntil: new Date(0) });
          return executors.wait(ctx);
        },
      }),
    ).rejects.toThrow("Worker no longer owns");
    const done = await deliver();
    expect(done).toMatchObject({
      status: "succeeded",
      startedAt: first.startedAt,
      output: preview.output,
      recoveryCount: 1,
      waitNode: null,
      resumeAt: null,
    });
    const events = await db
      .getRepository(WorkflowRunTransitionEntity)
      .find({ where: { runId: run.id }, order: { sequence: "ASC" } });
    expect(events.map((t) => t.event)).toEqual([
      "start",
      "suspend",
      "resume",
      "suspend",
      "resume",
      "succeed",
    ]);
    const final = await api(`${path}/runs/${run.id}`);
    expect(
      final.nodes.map((n: { attempts: unknown[] }) => n.attempts.length),
    ).toEqual([1, 1, 2, 1]);
    app.get(RunQueueService).removeWaiting = async () => {};
    const other = await engine.enqueue(versionId);
    await executeLeased(runs, other.id, executors);
    await api(`${path}/runs/${other.id}/cancel`, {}, 200);
    expect(await runs.findOneByOrFail({ id: other.id })).toMatchObject({
      status: "cancelled",
      resumeAt: null,
      waitNode: null,
    });
    expect(
      await executeLeased(runs, other.id, executors).catch(isDuplicateDelivery),
    ).toBe(true);
  } finally {
    await app.close();
  }
}, 20000);
