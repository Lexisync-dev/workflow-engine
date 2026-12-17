import "reflect-metadata";
import { expect, test } from "bun:test";
import { NestFactory } from "@nestjs/core";
import { NodeAttemptEntity, WorkflowRunEntity } from "@workflow/database";
import { handlers } from "@workflow/nodes";
import { jobName } from "@workflow/queue";
import { DataSource } from "typeorm";
import { AppModule } from "../../apps/api/src/app.module";
import { configureHttp } from "../../apps/api/src/http";
import { RunQueueService } from "../../apps/api/src/infrastructure/queue/run-queue.service";
import { ExecutionEngineService } from "../../apps/api/src/modules/executions/services/execution-engine.service";
import { RunTransitionsService } from "../../apps/api/src/modules/executions/services/run-transitions.service";
import { processRun } from "../../apps/worker/src/processors/workflow.processor";
import { executeLeased } from "../../apps/worker/src/recovery/lease";

import { useTestDatabase } from "./fixtures/database";

useTestDatabase();
test("history cancellation is scoped, idempotent and fences queued and leased workers", async () => {
  const app = await NestFactory.create<Parameters<typeof configureHttp>[0]>(
    AppModule,
    {
      bodyParser: false,
      logger: false,
      abortOnError: false,
    },
  );
  const entered = Promise.withResolvers<void>();
  const resume = Promise.withResolvers<void>();
  let executing: Promise<WorkflowRunEntity> | undefined;
  try {
    configureHttp(app, { production: false });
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
