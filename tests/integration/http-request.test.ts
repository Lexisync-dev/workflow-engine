import "reflect-metadata";
import { expect, test } from "bun:test";
import { randomBytes } from "node:crypto";
import { NestFactory } from "@nestjs/core";
import { NodeAttemptEntity, WorkflowRunEntity } from "@workflow/database";
import { executeLeased } from "@workflow/orchestrator";
import { jobName } from "@workflow/queue";
import { DataSource } from "typeorm";
import { AppModule } from "../../apps/api/src/app.module";
import { configureHttp } from "../../apps/api/src/http.config";
import { ExecutionEngineService } from "../../apps/api/src/modules/executions/services/execution-engine.service";
import { processRun } from "../../apps/worker/src/processors/workflow.processor";
import { useTestDatabase } from "./fixtures/database";

useTestDatabase();
test("published HTTP node binds credentials to the approved target and active lease only", async () => {
  const previous = new Map(
    ["WORKFLOW_HTTP_TARGETS", "WORKFLOW_CREDENTIAL_KEYS", "WORKFLOW_ENV"].map(
      (k) => [k, process.env[k]],
    ),
  );
  const secret = randomBytes(24).toString("hex");
  let calls = 0;
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(req) {
      calls++;
      if (
        req.method !== "POST" ||
        req.headers.get("authorization") !== `Bearer ${secret}` ||
        (await req.text()) !== '{"order":19}'
      )
        return new Response(null, { status: 403 });
      return Response.json({ accepted: true });
    },
  });
  process.env.WORKFLOW_ENV = "local";
  process.env.WORKFLOW_CREDENTIAL_KEYS = `test:${randomBytes(32).toString("hex")}`;
  process.env.WORKFLOW_HTTP_TARGETS = "[]";
  const app = await NestFactory.create<Parameters<typeof configureHttp>[0]>(
    AppModule,
    { bodyParser: false, logger: false, abortOnError: false },
  );
  try {
    configureHttp(app, { production: false });
    await app.listen(0, "127.0.0.1");
    const root = await app.getUrl();
    const post = async (path: string, body: unknown, status = 201) => {
      const res = await fetch(`${root}/playground/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      expect(res.status).toBe(status);
      const text = await res.text();
      expect(text.includes(secret)).toBe(false);
      return JSON.parse(text);
    };
    const { id: credentialId } = await post("credentials", {
      name: "Fixture",
      kind: "bearer",
      secret,
    });
    const target = {
      method: "POST",
      url: new URL("/orders", server.url).href,
      kind: "bearer",
      credentialId,
      response: "json",
    };
    const graph = {
      nodes: [
        {
          id: "start",
          kind: "manual",
          config: { json: '{"payload":{"order":19}}' },
        },
        {
          id: "send",
          kind: "httpRequest",
          config: {
            method: target.method,
            url: target.url,
            credentialId,
            valueMode: "expression",
            value: "{{ $json.payload }}",
          },
        },
      ],
      edges: [{ source: "start", target: "send", sourcePort: "out" }],
    };
    const draft = {
      ...graph,
      name: "HTTP fixture",
      nodes: graph.nodes.map((n) => ({ ...n, x: 0, y: 0, label: n.id })),
    };
    const { id, revision, versionId } = await post("workflows", draft);
    const publish = (status: number) =>
      post(`workflows/${id}/publish`, { revision }, status);
    await publish(400);
    process.env.WORKFLOW_HTTP_TARGETS = JSON.stringify([
      { ...target, kind: "apiKey" },
    ]);
    await publish(400);
    const allowed = JSON.stringify([target]);
    process.env.WORKFLOW_HTTP_TARGETS = allowed;
    const metadata = await (
      await fetch(`${root}/playground/http-targets`)
    ).json();
    expect(metadata.targets).toEqual([target]);
    await post("execute", graph, 400);
    await publish(201);
    expect(calls).toBe(0);
    const db = app.get(DataSource),
      runs = db.getRepository(WorkflowRunEntity);
    async function run() {
      const { id: runId } = await app
        .get(ExecutionEngineService)
        .enqueue(versionId);
      await processRun(
        { execute: (key, handlers) => executeLeased(runs, key, handlers) },
        { id: runId, name: jobName, data: { runId } },
      );
      const saved = await runs.findOneByOrFail({ id: runId });
      const attempts = await db
        .getRepository(NodeAttemptEntity)
        .findBy({ runId });
      expect(JSON.stringify([saved, attempts]).includes(secret)).toBe(false);
      return saved;
    }
    const success = await run();
    expect(success.status).toBe("succeeded");
    expect(success.output?.send).toEqual({
      out: { status: 200, body: { accepted: true } },
    });
    expect(calls).toBe(1);
    process.env.WORKFLOW_HTTP_TARGETS = "[]";
    expect((await run()).status).toBe("failed");
    process.env.WORKFLOW_HTTP_TARGETS = allowed;
    await post(`credentials/${credentialId}/revoke`, { revision: 1 }, 200);
    expect((await run()).status).toBe("failed");
    expect(calls).toBe(1);
  } finally {
    server.stop(true);
    for (const [k, v] of previous)
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    await app.close();
  }
}, 15000);
