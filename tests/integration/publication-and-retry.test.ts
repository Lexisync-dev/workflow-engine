import "reflect-metadata";
import { expect, test } from "bun:test";
import { NestFactory } from "@nestjs/core";
import { NodeAttemptEntity, WorkflowRunEntity } from "@workflow/database";
import { handlers } from "@workflow/nodes";
import { executeLeased } from "@workflow/orchestrator";
import { jobName } from "@workflow/queue";
import { DataSource } from "typeorm";
import { AppModule } from "../../apps/api/src/app.module";
import { configureHttp } from "../../apps/api/src/http.config";
import { RunQueueService } from "../../apps/api/src/infrastructure/queue/run-queue.service";
import { ExecutionEngineService } from "../../apps/api/src/modules/executions/services/execution-engine.service";
import { processRun } from "../../apps/worker/src/processors/workflow.processor";

import { useTestDatabase } from "./fixtures/database";

useTestDatabase();
test("playground saves drafts, freezes published graphs and tracks the dispatched run", async () => {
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
    const template = await (
      await request(`${path}/templates`, "POST", {
        name: "Starter",
        category: "Sales",
        revision,
      })
    ).json();
    expect(await (await request("templates")).json()).toContainEqual({
      name: "Starter",
      id: template.id,
      category: "Sales",
      credentials: 0,
      nodes: 2,
    });
    expect(
      (await (await request(`templates/${template.id}`)).json()).draft.name,
    ).toBe("Starter");
    expect(
      (await request(`templates/${template.id}/remove`, "POST")).status,
    ).toBe(201);
    expect((await request(`templates/${template.id}`)).status).toBe(404);
    expect(await request("workflows").then((r) => r.json())).toContainEqual({
      id,
      name: draft.name,
      revision,
      updatedAt: expect.any(String),
      organization: null,
      versionNo: 1,
      published: false,
      activeVersionNo: null,
      trigger: "manual",
    });
    const organization = {
      folder: "Sales",
      tags: ["orders", "orders"],
      favorite: true,
      revision: 0,
    };
    const organize = (body: unknown) =>
      request(`${path}/organization`, "PUT", body);
    expect((await organize({ ...organization, tags: [" "] })).status).toBe(400);
    expect(await (await organize(organization)).json()).toEqual({
      ...organization,
      tags: ["orders"],
      revision: 1,
    });
    expect((await organize(organization)).status).toBe(409);
    expect(
      (await (await request("workflows")).json()).find(
        (w: { id: string }) => w.id === id,
      ),
    ).toMatchObject({
      revision,
      organization: { folder: "Sales", favorite: true },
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
    expect(await (await request(`${path}/deliveries`)).json()).toEqual([]);
    const status = () => request(`runs/${runId}`).then((r) => r.json());
    expect((await status()).status).toBe("queued");
    await processRun(app.get(ExecutionEngineService), {
      id: runId,
      name: jobName,
      data: { runId },
    });
    const result = await status();
    expect(result.status).toBe("succeeded");
    const period = new URLSearchParams({
      from: new Date(Date.now() - 86400000).toISOString(),
      until: new Date(Date.now() + 86400000).toISOString(),
    });
    const report = await (await request(`analytics?${period}`)).json();
    expect(report.workflows).toContainEqual(
      expect.objectContaining({ id, total: 1, failed: 0 }),
    );
    expect(report.nodes).toContainEqual(
      expect.objectContaining({ kind: "manual", attempts: 1 }),
    );
    expect(
      (await request("analytics?from=2020-01-01&until=2025-01-01")).status,
    ).toBe(400);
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
