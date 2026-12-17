import "reflect-metadata";
import { expect, test } from "bun:test";
import { NestFactory } from "@nestjs/core";
import { NodeAttemptEntity, WorkflowRunEntity } from "@workflow/database";
import { jobName } from "@workflow/queue";
import { DataSource } from "typeorm";
import { AppModule } from "../../apps/api/src/app.module";
import { configureHttp } from "../../apps/api/src/http";
import { RunQueueService } from "../../apps/api/src/infrastructure/queue/run-queue.service";
import { ExecutionEngineService } from "../../apps/api/src/modules/executions/services/execution-engine.service";
import { processRun } from "../../apps/worker/src/processors/workflow.processor";
import { executeLeased } from "../../apps/worker/src/recovery/lease";

import { useTestDatabase } from "./fixtures/database";

useTestDatabase();
test("history reruns start at the original trigger with isolated, editable input", async () => {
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
