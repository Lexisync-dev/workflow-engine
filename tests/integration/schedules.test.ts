import "reflect-metadata";
import { expect, test } from "bun:test";
import { NestFactory } from "@nestjs/core";
import {
  ScheduleOccurrenceEntity,
  WorkflowRunEntity,
} from "@workflow/database";
import { executeLeased, executors } from "@workflow/orchestrator";
import { Schedules } from "@workflow/triggers";
import { DataSource } from "typeorm";
import { AppModule } from "../../apps/api/src/app.module";
import { configureHttp } from "../../apps/api/src/http.config";
import { RunQueueService } from "../../apps/api/src/infrastructure/queue/run-queue.service";
import { useTestDatabase } from "./fixtures/database";

useTestDatabase();
test("scheduled admission pins versions, coordinates restarts and recovers unconfirmed dispatch", async () => {
  const app = await NestFactory.create<Parameters<typeof configureHttp>[0]>(
    AppModule,
    { bodyParser: false, logger: false, abortOnError: false },
  );
  try {
    const write = crypto.randomUUID(),
      read = crypto.randomUUID();
    configureHttp(app, { production: true, write, read });
    await app.listen(0, "127.0.0.1");
    const root = await app.getUrl();
    const db = app.get(DataSource);
    const runs = db.getRepository(WorkflowRunEntity);
    app.get(RunQueueService).dispatch = async () => {};
    async function api(
      path: string,
      status: number,
      body?: unknown,
      token = write,
      method = body === undefined ? "GET" : "POST",
    ) {
      const response = await fetch(`${root}/playground/${path}`, {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });
      if (response.status !== status)
        throw Error(
          `${method} ${path}: expected ${status}, got ${response.status}`,
        );
      return response.json();
    }
    const config = { cron: "* * * * *", timezone: "Asia/Karachi" };
    const graph = {
      name: "Timer",
      nodes: [
        { id: "timer", kind: "schedule", label: "Timer", x: 0, y: 0, config },
        {
          id: "end",
          kind: "output",
          label: "Result",
          x: 300,
          y: 0,
          config: {},
        },
      ],
      edges: [{ source: "timer", sourcePort: "out", target: "end" }],
    };
    const preview = await api("execute", 201, {
      nodes: graph.nodes.map(({ id, kind, config }) => ({ id, kind, config })),
      edges: graph.edges,
    });
    expect(preview.status).toBe("succeeded");
    expect(await runs.count()).toBe(0);
    const { id, revision, versionId } = await api("workflows", 201, graph);
    const path = `workflows/${id}`,
      route = `${path}/schedule`;
    const action = { action: "activate", revision, activeVersionId: null };
    await api(route, 403, action, read);
    await api(route, 409, action);
    const pub = await api(`${path}/publish`, 201, { revision });
    expect((await api(route, 200, undefined, read)).nextAt).toBeNull();
    await api(route, 409, action);
    const active = await api(route, 200, { ...action, revision: pub.revision });
    expect(active.activeVersionId).toBe(versionId);
    const draft = await api(
      path,
      200,
      { ...graph, revision: pub.revision },
      write,
      "PUT",
    );
    const v2 = await api(`${path}/publish`, 201, { revision: draft.revision });
    const now = new Date(Date.parse(active.nextAt) + 3600000);
    const scheduler = new Schedules(db);
    await Promise.all([
      scheduler.admitDue(now),
      new Schedules(db).admitDue(now),
    ]);
    await scheduler.admitDue(now);
    expect(await runs.count()).toBe(1);
    const state = await api(route, 200);
    expect(state.lastScheduledAt).toBe(active.nextAt);
    expect(Date.parse(state.nextAt)).toBe(now.getTime() + 60000);
    expect(await db.manager.count(ScheduleOccurrenceEntity)).toBe(1);
    await expect(
      scheduler.dispatchPending(async () => {
        throw Error("offline");
      }),
    ).rejects.toThrow("offline");
    const sent: string[] = [];
    const send = async (id: string) => {
      sent.push(id);
    };
    await new Schedules(db).dispatchPending(send);
    await scheduler.dispatchPending(send);
    expect(sent).toEqual([state.lastRunId]);
    const run = await runs.findOneByOrFail({ id: sent[0] });
    expect(run.versionId).toBe(versionId);
    const output = { ...config, scheduledAt: active.nextAt, mode: "scheduled" };
    expect(
      (await executeLeased(runs, run.id, executors)).output?.end.out,
    ).toEqual(output);
    expect((await api(route, 200)).lastStartedAt).toBeTruthy();
    const replay = await api(`${path}/runs/${run.id}/rerun`, 201, {});
    expect(
      (await executeLeased(runs, replay.runId, executors)).output?.end.out,
    ).toEqual(output);
    const manual = await api(`versions/${versionId}/runs`, 201, {});
    expect(
      (await executeLeased(runs, manual.runId, executors)).output?.end.out,
    ).toMatchObject({ mode: "manual" });
    expect(await api(`${path}/deliveries`, 200, undefined, read)).toEqual([
      expect.objectContaining({
        kind: "Schedule",
        id: run.id,
        status: "succeeded",
      }),
    ]);
    expect((await api(route, 200)).nextAt).toBe(state.nextAt);
    const switched = await api(route, 200, {
      ...action,
      revision: v2.revision,
      activeVersionId: versionId,
    });
    expect(switched.activeVersionNo).toBe(2);
    await api(route, 200, {
      action: "deactivate",
      revision: v2.revision,
      activeVersionId: switched.activeVersionId,
    });
    await scheduler.admitDue(new Date(now.getTime() + 86400000));
    expect(await runs.count()).toBe(3);
  } finally {
    await app.close();
  }
});
