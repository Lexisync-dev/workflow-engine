import "reflect-metadata";
import { expect, test } from "bun:test";
import { randomBytes } from "node:crypto";
import { NestFactory } from "@nestjs/core";
import {
  WorkflowRunEntity,
  WorkflowTriggerEventEntity,
} from "@workflow/database";
import { executeLeased, executors } from "@workflow/orchestrator";
import { DataSource } from "typeorm";
import { AppModule } from "../../apps/api/src/app.module";
import { configureHttp } from "../../apps/api/src/http.config";
import { RunQueueService } from "../../apps/api/src/infrastructure/queue/run-queue.service";
import { useTestDatabase } from "./fixtures/database";

useTestDatabase();
const random = () => randomBytes(32).toString("hex");

function client(root: string, secret: string, write: string) {
  async function request(
    path: string,
    status: number,
    body?: unknown,
    headers: Record<string, string> = {},
    method = body === undefined ? "GET" : "POST",
  ) {
    const response = await fetch(new URL(path, root), {
      method,
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
    const text = await response.text();
    expect(text.includes(secret)).toBe(false);
    if (response.status !== status)
      throw Error(
        `${method} ${path.split("/")[1]} returned ${response.status}, expected ${status}`,
      );
    return JSON.parse(text);
  }
  const api = (path: string, status: number, body?: unknown, token = write) =>
    request(`/playground/${path}`, status, body, {
      Authorization: `Bearer ${token}`,
    });
  return { request, api };
}

test("webhook lifecycle, authenticated sample, pinned delivery, dedup and replay", async () => {
  const original = process.env.WORKFLOW_CREDENTIAL_KEYS;
  process.env.WORKFLOW_CREDENTIAL_KEYS = `test:${random()}`;
  const secret = random(),
    write = random(),
    read = random();
  const app = await NestFactory.create<Parameters<typeof configureHttp>[0]>(
    AppModule,
    { bodyParser: false, logger: false, abortOnError: false },
  );
  try {
    configureHttp(app, { production: true, write, read });
    await app.listen(0, "127.0.0.1");
    const root = await app.getUrl();
    const db = app.get(DataSource);
    const runs = db.getRepository(WorkflowRunEntity);
    let offline = false;
    app.get(RunQueueService).dispatch = async () => {
      if (offline) throw new Error("offline");
    };
    const { request, api } = client(root, secret, write);
    const { id: credentialId } = await api("credentials", 201, {
      kind: "webhook",
      name: "Test",
      secret,
    });
    const graph = {
      nodes: [
        {
          id: "hook",
          label: "Hook",
          x: 0,
          y: 0,
          kind: "webhook",
          config: { method: "POST", credentialId },
        },
        {
          id: "receipt",
          label: "Receipt",
          x: 300,
          y: 0,
          kind: "output",
          config: {},
        },
      ],
      edges: [{ source: "hook", target: "receipt", sourcePort: "out" }],
      name: "Webhook",
    };
    const { id, revision, versionId } = await api("workflows", 201, graph);
    const path = `workflows/${id}/webhook`;
    const change = (
      action: string,
      rev: number,
      activeVersionId: string | null = null,
      status = 200,
    ) => api(path, status, { action, revision: rev, activeVersionId });
    await request(`/playground/${path}`, 401);
    await api(
      path,
      403,
      { action: "listen", revision, activeVersionId: null },
      read,
    );
    await change("activate", revision, null, 409);
    const old = await change("listen", revision);
    await db.query(
      "UPDATE workflow_triggers SET expires_at=now()-interval '1 second' WHERE workflow_id=$1",
      [id],
    );
    expect((await api(path, 200)).testUrl).toBeNull();
    const expired = new URL(old.testUrl, root).pathname;
    await request(expired, 404, {}, { "x-webhook-secret": secret });
    const listener = await change("listen", revision);
    const route = (url: string) => new URL(url, root).pathname;
    const testUrl = route(listener.testUrl);
    const body = { order: 42 };
    const headers = {
      "x-webhook-secret": secret,
      "x-event-id": "order-1",
      "x-request-id": "fixture",
      Authorization: "Bearer ignored",
      Cookie: "a=b",
    };
    await request(testUrl, 401, body, { "x-webhook-secret": write });
    await request(`${testUrl}?source=shop`, 202, body, headers);
    await request(testUrl, 404, body, headers);
    const captured = (await api(path, 200)).sample;
    expect(captured).toEqual({
      method: "POST",
      eventId: "order-1",
      headers: {
        "content-type": "application/json",
        "x-request-id": "fixture",
      },
      query: { source: "shop" },
      body,
    });
    expect(await runs.count()).toBe(0);
    expect((await change("stop", revision)).sample).toBeNull();
    const pub = await api(`workflows/${id}/publish`, 201, { revision });
    await api(`versions/${versionId}/runs`, 409, {});
    await request(route(listener.liveUrl), 404, body, headers);
    const live = await change("activate", pub.revision);
    expect(live.activeVersionId).toBe(versionId);
    const url = route(live.liveUrl);
    await request(url, 401, body);
    await request(url, 400, body, { "x-webhook-secret": secret });
    await request(url, 404, undefined, headers);
    await request(url, 413, { data: "x".repeat(66000) }, headers);
    const delivery = () => request(`${url}?source=shop`, 202, body, headers);
    const [a, b] = await Promise.all([delivery(), delivery()]);
    expect(a.runId).toBe(b.runId);
    expect(a.duplicate).not.toBe(b.duplicate);
    expect(await runs.count()).toBe(1);
    expect(
      (
        await request(`${url}?source=shop`, 202, body, {
          ...headers,
          "x-request-id": "retry",
        })
      ).runId,
    ).toBe(a.runId);
    await change("deactivate", pub.revision, null, 409);
    await request(url, 409, { order: 45 }, headers);
    const result = await executeLeased(runs, a.runId, executors);
    expect(result.status).toBe("succeeded");
    expect(result.output?.receipt.out).toEqual(captured);
    const history = await api(`workflows/${id}/runs/${a.runId}`, 200);
    expect(history.nodes[0].inputs[0].value).toEqual(captured);
    const rerun = await api(`workflows/${id}/runs/${a.runId}/rerun`, 201, {});
    expect(
      (await executeLeased(runs, rerun.runId, executors)).output?.receipt.out,
    ).toEqual(captured);
    const draft = await request(
      `/playground/workflows/${id}`,
      200,
      {
        ...graph,
        revision: pub.revision,
        nodes: [
          { ...graph.nodes[0], config: { method: "GET", credentialId } },
          graph.nodes[1],
        ],
      },
      { Authorization: `Bearer ${write}` },
      "PUT",
    );
    const pub2 = await api(`workflows/${id}/publish`, 201, {
      revision: draft.revision,
    });
    offline = true;
    const next = { ...headers, "x-event-id": "order-2" };
    await request(url, 503, body, next);
    offline = false;
    const redelivered = await request(url, 202, body, next);
    expect(redelivered.duplicate).toBe(true);
    expect(
      (await runs.findOneByOrFail({ id: redelivered.runId })).versionId,
    ).toBe(versionId);
    await change("deactivate", pub2.revision, versionId);
    await request(url, 404, body, headers);
    const v2 = await change("activate", pub2.revision);
    expect(v2.liveUrl).toBe(live.liveUrl);
    const get = await request(`${url}?item=books`, 202, undefined, {
      ...headers,
      "x-event-id": "get-1",
    });
    expect((await runs.findOneByOrFail({ id: get.runId })).versionId).toBe(
      draft.versionId,
    );
    expect(await db.getRepository(WorkflowTriggerEventEntity).count()).toBe(3);
    await api(`credentials/${credentialId}/revoke`, 200, { revision: 1 });
    await request(url, 401, undefined, headers);
  } finally {
    if (original === undefined) delete process.env.WORKFLOW_CREDENTIAL_KEYS;
    else process.env.WORKFLOW_CREDENTIAL_KEYS = original;
    await app.close();
  }
}, 20000);

test("live webhook replies use committed output, retry safely and fall back on suspension", async () => {
  const original = process.env.WORKFLOW_CREDENTIAL_KEYS;
  process.env.WORKFLOW_CREDENTIAL_KEYS = `test:${random()}`;
  const secret = random(),
    write = random(),
    read = random();
  const app = await NestFactory.create<Parameters<typeof configureHttp>[0]>(
    AppModule,
    { bodyParser: false, logger: false, abortOnError: false },
  );
  try {
    configureHttp(app, { production: true, write, read });
    await app.listen(0, "127.0.0.1");
    const root = await app.getUrl();
    const db = app.get(DataSource);
    const runs = db.getRepository(WorkflowRunEntity);
    const deliveries: Promise<unknown>[] = [];
    app.get(RunQueueService).dispatch = async (runId: string) => {
      deliveries.push(executeLeased(runs, runId, executors));
    };
    const { request, api } = client(root, secret, write);
    const { id: credentialId } = await api("credentials", 201, {
      kind: "webhook",
      name: "Test",
      secret,
    });
    const respond = {
      id: "reply",
      label: "Reply",
      x: 400,
      y: 0,
      kind: "respondToWebhook",
      config: {
        status: "201",
        valueMode: "expression",
        value: "{{ $json.body }}",
        headers: '{"X-Workflow-Result":"created"}',
      },
    };
    async function activate(pause = false) {
      const hook = {
        id: "hook",
        label: "Hook",
        x: 0,
        y: 0,
        kind: "webhook",
        config: { method: "POST", credentialId },
      };
      const wait = {
        id: "pause",
        label: "Pause",
        x: 200,
        y: 0,
        kind: "wait",
        config: { mode: "duration", amount: "1", unit: "hours", until: "" },
      };
      const nodes = pause ? [hook, wait, respond] : [hook, respond];
      const edges = nodes.slice(1).map((node, i) => ({
        source: nodes[i].id,
        target: node.id,
        sourcePort: "out",
      }));
      const { id, revision } = await api("workflows", 201, {
        name: "Live JSON",
        nodes,
        edges,
      });
      const pub = await api(`workflows/${id}/publish`, 201, { revision });
      const state = await api(`workflows/${id}/webhook`, 200, {
        action: "activate",
        revision: pub.revision,
        activeVersionId: null,
      });
      return new URL(state.liveUrl).pathname;
    }
    const path = await activate();
    const headers = {
      "x-event-id": "example",
      "x-webhook-secret": secret,
      "Content-Type": "application/json",
    };
    const body = { order: 123 };
    await request(path, 401, body, { "x-event-id": "example" });
    for (let i = 0; i < 2; i++) {
      const res = await fetch(new URL(path, root), {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      });
      expect(res.status).toBe(201);
      expect(res.headers.get("x-workflow-result")).toBe("created");
      expect(res.headers.get("cache-control")).toBe("no-store");
      expect(await res.json()).toEqual(body);
    }
    expect(deliveries).toHaveLength(1);
    await request(path, 409, { order: 124 }, headers);
    const waiting = await request(await activate(true), 202, body, headers);
    expect((await runs.findOneByOrFail({ id: waiting.runId })).status).toBe(
      "waiting",
    );
    await Promise.all(deliveries);
  } finally {
    if (original === undefined) delete process.env.WORKFLOW_CREDENTIAL_KEYS;
    else process.env.WORKFLOW_CREDENTIAL_KEYS = original;
    await app.close();
  }
}, 20000);
