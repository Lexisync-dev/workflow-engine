import "reflect-metadata";
import { expect, test } from "bun:test";
import { NestFactory } from "@nestjs/core";
import {
  LoopBatchEntity,
  TypeOrmExecutionStore,
  WorkflowRunEntity,
} from "@workflow/database";
import { WorkflowRuntime } from "@workflow/engine";
import { executeLoop } from "@workflow/nodes";
import {
  executeLeased,
  executors,
  freshLease,
  loopJournal,
} from "@workflow/orchestrator";
import { DataSource } from "typeorm";
import { AppModule } from "../../apps/api/src/app.module";
import { configureHttp } from "../../apps/api/src/http.config";
import { ExecutionEngineService } from "../../apps/api/src/modules/executions/services/execution-engine.service";
import { useTestDatabase } from "./fixtures/database";

useTestDatabase();
test("Loop resumes committed batches after takeover and fences cancelled attempts", async () => {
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
    const orders = [1, 2, 3, 4, 5].map((total) => ({ total }));
    const config = {
      batchSize: "0",
      steps: JSON.stringify([
        { id: "double", operation: "multiply", field: "total", value: "2" },
        { id: "batch", operation: "set", field: "part", value: "{{ $batch }}" },
      ]),
    };
    const nodes = [
      {
        id: "start",
        kind: "manual",
        config: { json: JSON.stringify({ items: orders }) },
      },
      {
        id: "split",
        kind: "splitOut",
        config: { valueMode: "fixed", value: "items" },
      },
      { id: "loop", kind: "loopOverItems", config },
      { id: "end", kind: "output", config: {} },
    ];
    const edges = nodes.slice(1).map((node, i) => ({
      source: nodes[i].id,
      sourcePort: "out",
      target: node.id,
    }));
    await api("execute", { nodes, edges }, 400);
    config.batchSize = "2";
    const preview = await api("execute", { nodes, edges });
    expect(preview.output).toEqual({
      end: {
        out: {
          count: 5,
          items: orders.map(({ total }, index) => ({
            index,
            json: { total: total * 2, part: Math.floor(index / 2) + 1 },
          })),
        },
      },
    });
    const { id, revision, versionId } = await api("workflows", {
      name: "Batch orders",
      nodes: nodes.map((n) => ({ ...n, x: 0, y: 0, label: n.id })),
      edges,
    });
    const path = `workflows/${id}`;
    await api(`${path}/publish`, { revision });
    const db = app.get(DataSource);
    const runs = db.getRepository(WorkflowRunEntity);
    for (const mode of ["recover", "cancel"]) {
      const run = await app.get(ExecutionEngineService).enqueue(versionId);
      const lease = freshLease();
      const runtime = new WorkflowRuntime(
        new TypeOrmExecutionStore(runs, lease),
      );
      const entered = Promise.withResolvers<void>(),
        release = Promise.withResolvers<void>();
      const task = runtime.execute(run.id, {
        ...executors,
        loopOverItems: (ctx) => {
          const journal = loopJournal(runs, lease.token, ctx);
          return executeLoop(ctx, {
            load: journal.load,
            save: async (batch) => {
              await journal.save(batch);
              if (batch.batch === 1) {
                entered.resolve();
                await release.promise;
              }
            },
          });
        },
      });
      const saved = async () =>
        (
          await db
            .getRepository(LoopBatchEntity)
            .find({ where: { runId: run.id }, order: { batch: "ASC" } })
        ).map((row) => [row.batch, row.attempt]);
      const progress = async () =>
        (await api(`${path}/runs/${run.id}`)).nodes.find(
          (n: { id: string }) => n.id === "loop",
        ).loopProgress;
      try {
        await Promise.race([entered.promise, task]);
        expect(await saved()).toEqual([[1, 1]]);
        expect(await progress()).toEqual({
          items: 5,
          total: 3,
          processed: 2,
          completed: 1,
        });
        if (mode === "cancel") {
          await new WorkflowRuntime(new TypeOrmExecutionStore(runs)).cancel(
            run.id,
          );
          release.resolve();
          expect((await task).status).toBe("cancelled");
          expect(await saved()).toEqual([[1, 1]]);
        } else {
          await runs.update(run.id, { leaseUntil: new Date(0) });
          const result = await executeLeased(runs, run.id, executors);
          expect(result.output).toEqual(preview.output);
          release.resolve();
          await Promise.allSettled([task]);
          expect(await saved()).toEqual([
            [1, 1],
            [2, 2],
            [3, 2],
          ]);
          expect(await progress()).toEqual({
            items: 5,
            total: 3,
            processed: 5,
            completed: 3,
          });
        }
      } finally {
        release.resolve();
        await Promise.allSettled([task]);
      }
    }
  } finally {
    await app.close();
  }
}, 20000);
