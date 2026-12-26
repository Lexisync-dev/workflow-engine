import { expect, mock, test } from "bun:test";
import { example, toDraft } from "../features/workflow-builder/model/graph";

// Axios passes a Request to its fetch adapter. Telemetry uses fetch(URL, init).
async function requestParts(input, options) {
  if (!(input instanceof Request)) return [input, options];
  return [
    new URL(input.url),
    {
      method: input.method,
      redirect: options?.redirect ?? input.redirect,
      cache: options?.cache ?? input.cache,
      headers: {
        Authorization: input.headers.get("authorization") ?? undefined,
      },
      body: input.body ? await input.text() : undefined,
    },
  ];
}

const headers = new Headers();
mock.module("next/headers", () => ({ headers: async () => headers }));
const actions = await import("../features/workflow-builder/actions");
const workflowId = "11111111-1111-4111-8111-111111111111";
const versionId = "22222222-2222-4222-8222-222222222222";
const runId = "33333333-3333-4333-8333-333333333333";

test("builder targets the saved revision, published version and persisted run separately", async () => {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (input, options) => {
    const [url, init] = await requestParts(input, options);
    calls.push([
      init.method,
      url.pathname + url.search,
      init.body && JSON.parse(init.body),
    ]);
    expect(init.cache).toBe("no-store");
    expect(init.redirect).toBe("error");
    expect(init.headers.Authorization).toBeUndefined();
    return Response.json({});
  };
  try {
    const draft = toDraft(example());
    await actions.saveWorkflow(draft);
    await actions.saveWorkflow(draft, { id: workflowId, revision: 3 });
    await actions.publishWorkflow(workflowId, 4);
    await actions.executeWorkflow(versionId);
    await actions.runResult(runId);
    await actions.retryDelivery(runId);
    await actions.retryFailedRun(workflowId, runId);
    await expect(actions.retryFailedRun("invalid", runId)).rejects.toThrow();
    await expect(
      actions.retryFailedRun(workflowId, "invalid"),
    ).rejects.toThrow();
    await actions.loadWorkflow(workflowId);
    await actions.runHistory(workflowId);
    await actions.runHistory(workflowId, runId);
    await actions.inspectRun(workflowId, runId);
    await expect(actions.runHistory(workflowId, "invalid")).rejects.toThrow();
    await expect(actions.inspectRun(workflowId, "invalid")).rejects.toThrow();
    expect(calls).toEqual([
      ["POST", "/playground/workflows", draft],
      ["PUT", `/playground/workflows/${workflowId}`, { ...draft, revision: 3 }],
      ["POST", `/playground/workflows/${workflowId}/publish`, { revision: 4 }],
      ["POST", `/playground/versions/${versionId}/runs`, undefined],
      ["GET", `/playground/runs/${runId}`, undefined],
      ["POST", `/playground/runs/${runId}/dispatch`, undefined],
      [
        "POST",
        `/playground/workflows/${workflowId}/runs/${runId}/retry`,
        undefined,
      ],
      ["GET", `/playground/workflows/${workflowId}`, undefined],
      ["GET", `/playground/workflows/${workflowId}/runs`, undefined],
      [
        "GET",
        `/playground/workflows/${workflowId}/runs?before=${runId}`,
        undefined,
      ],
      ["GET", `/playground/workflows/${workflowId}/runs/${runId}`, undefined],
    ]);
  } finally {
    globalThis.fetch = original;
  }
});

test("version conflicts reach the editor and invalid identifiers never reach the API", async () => {
  const original = globalThis.fetch;
  const token = "w".repeat(32);
  headers.set("authorization", `Bearer ${token}`);
  let calls = 0;
  globalThis.fetch = async (input, options) => {
    const [, init] = await requestParts(input, options);
    calls++;
    expect(init.headers.Authorization).toBe(`Bearer ${token}`);
    return Response.json({ message: "Reopen this workflow." }, { status: 409 });
  };
  try {
    expect(await actions.publishWorkflow(workflowId, 2)).toEqual({
      error: "Reopen this workflow.",
    });
    await expect(actions.loadWorkflow("invalid")).rejects.toThrow(
      "Invalid workflow identifier",
    );
    expect(calls).toBe(1);
  } finally {
    headers.delete("authorization");
    globalThis.fetch = original;
  }
});

test("cancellation targets one workflow run and surfaces a completion conflict", async () => {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (input, options) => {
    const [url, init] = await requestParts(input, options);
    calls.push([init.method, url.pathname, init.body]);
    return calls.length === 1
      ? Response.json({ runId, status: "cancelled" })
      : Response.json(
          { message: "This run has already finished." },
          { status: 409 },
        );
  };
  try {
    await expect(actions.cancelRun("invalid", runId)).rejects.toThrow();
    await expect(actions.cancelRun(workflowId, "invalid")).rejects.toThrow();
    expect(await actions.cancelRun(workflowId, runId)).toEqual({
      runId,
      status: "cancelled",
    });
    expect(await actions.cancelRun(workflowId, runId)).toEqual({
      error: "This run has already finished.",
    });
    const request = [
      "POST",
      `/playground/workflows/${workflowId}/runs/${runId}/cancel`,
      undefined,
    ];
    expect(calls).toEqual([request, request]);
  } finally {
    globalThis.fetch = original;
  }
});

test("reruns send either an omitted input or an explicit replacement to the selected run", async () => {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (input, options) => {
    const [url, init] = await requestParts(input, options);
    calls.push([url.pathname, init.method, JSON.parse(init.body)]);
    return Response.json({ runId: "new-run", dispatched: false });
  };
  try {
    expect(await actions.rerunWorkflow(workflowId, runId)).toEqual({
      runId: "new-run",
      dispatched: false,
    });
    await actions.rerunWorkflow(workflowId, runId, '{"total":123}');
    await actions.rerunWorkflow(workflowId, runId, "{}");
    expect(await actions.rerunWorkflow(workflowId, runId, "[]")).toHaveProperty(
      "error",
    );
    await expect(actions.rerunWorkflow("invalid", runId)).rejects.toThrow();
    await expect(
      actions.rerunWorkflow(workflowId, "invalid"),
    ).rejects.toThrow();
    const path = `/playground/workflows/${workflowId}/runs/${runId}/rerun`;
    expect(calls).toEqual([
      [path, "POST", {}],
      [path, "POST", { input: { total: 123 } }],
      [path, "POST", { input: {} }],
    ]);
  } finally {
    globalThis.fetch = original;
  }
});

test("logs require run access and return only matching operational fields in time order", async () => {
  const original = globalThis.fetch;
  const old = process.env.LOKI_URL;
  process.env.LOKI_URL = "http://loki:3100";
  const time = "2026-12-19T10:00:00.000Z";
  const run = {
    id: runId,
    queuedAt: time,
    status: "queued",
    input: { value: "private" },
    nodes: [],
  };
  const line = (fields = {}) => [
    "0",
    JSON.stringify({
      runId,
      timestamp: time,
      service: "workflow-worker",
      level: "info",
      event: "run.execute",
      message: "private",
      ...fields,
    }),
  ];
  let allowed = false;
  let queries = 0;
  globalThis.fetch = async (input, options) => {
    const [url, init] = await requestParts(input, options);
    if (url.hostname !== "loki") {
      expect(url.pathname).toBe(
        `/playground/workflows/${workflowId}/runs/${runId}`,
      );
      return allowed
        ? Response.json(run)
        : Response.json({ message: "Denied" }, { status: 403 });
    }
    queries++;
    expect(init.headers?.Authorization).toBeUndefined();
    expect(url.searchParams.get("query")).toContain(`runId="${runId}"`);
    return Response.json({
      data: {
        result: [
          {
            values: [
              line({ timestamp: "2026-12-19T10:00:01Z" }),
              line({ runId: versionId }),
              ["0", "invalid"],
              line({ event: "run.dispatch" }),
            ],
          },
        ],
      },
    });
  };
  try {
    expect(await actions.runLogs(workflowId, runId)).toEqual({
      error: "Denied",
    });
    expect(queries).toBe(0);
    allowed = true;
    const page = await actions.runLogs(workflowId, runId);
    expect(queries).toBe(1);
    expect(page.entries.map((e) => e.event)).toEqual([
      "run.dispatch",
      "run.execute",
    ]);
    expect(JSON.stringify(page)).not.toContain("private");
  } finally {
    globalThis.fetch = original;
    if (old === undefined) delete process.env.LOKI_URL;
    else process.env.LOKI_URL = old;
  }
});

test("traces require run access and measure only matching spans, without exposing arbitrary attributes", async () => {
  const old = process.env.TEMPO_URL;
  const original = globalThis.fetch;
  process.env.TEMPO_URL = "http://tempo:3200";
  const traceID = "a".repeat(32);
  const span = (id, start, owner = runId) => ({
    spanID: id.repeat(16),
    name: "node.execute",
    startTimeUnixNano: String(1800000000000000000n + BigInt(start)),
    durationNanos: "1500000",
    attributes: [
      { key: "workflow.run.id", value: { stringValue: owner } },
      { key: "workflow.node.kind", value: { stringValue: "math" } },
      { key: "workflow.node.attempt", value: { intValue: "2" } },
      { key: "workflow.outcome", value: { stringValue: "failed" } },
      { key: "private", value: { stringValue: "sensitive" } },
    ],
  });
  const run = {
    id: runId,
    queuedAt: "2026-12-19T10:00:00Z",
    input: { value: "sensitive" },
    nodes: [],
  };
  let allowed = false;
  let queries = 0;
  headers.set("authorization", `Bearer ${"t".repeat(32)}`);
  globalThis.fetch = async (input, options) => {
    const [url, init] = await requestParts(input, options);
    if (url.hostname !== "tempo") {
      expect(url.pathname).toBe(
        `/playground/workflows/${workflowId}/runs/${runId}`,
      );
      expect(init.headers.Authorization).toBeTruthy();
      return allowed
        ? Response.json(run)
        : Response.json({ message: "Denied" }, { status: 403 });
    }
    queries++;
    expect(init.headers?.Authorization).toBeUndefined();
    expect(url.pathname).toBe("/api/search");
    expect(url.searchParams.get("q")).toContain(
      `span.workflow.run.id = "${runId}"`,
    );
    expect(init.cache).toBe("no-store");
    return Response.json({
      traces: [
        {
          traceID,
          rootTraceName: "sensitive",
          spanSet: {
            matched: 4,
            spans: [
              span("a", 2500000),
              span("b", 0, versionId),
              span("c", 500000),
              { ...span("d", 0), durationNanos: "invalid" },
            ],
          },
        },
      ],
    });
  };
  try {
    await expect(actions.runTraces(workflowId, "invalid")).rejects.toThrow();
    expect(await actions.runTraces(workflowId, runId)).toEqual({
      error: "Denied",
    });
    expect(queries).toBe(0);
    allowed = true;
    const page = await actions.runTraces(workflowId, runId);
    expect(queries).toBe(1);
    expect(JSON.stringify(page)).not.toContain("sensitive");
    expect(page.traces).toHaveLength(1);
    expect(page.traces[0].spans.map((s) => s.offset)).toEqual([0, 2]);
    expect(page.traces[0].duration).toBe(3.5);
    expect(page.traces[0].spans[0]).toMatchObject({
      node: "math",
      status: "failed",
      attempt: 2,
    });
  } finally {
    headers.delete("authorization");
    globalThis.fetch = original;
    if (old === undefined) delete process.env.TEMPO_URL;
    else process.env.TEMPO_URL = old;
  }
});

test("metrics enforce workflow access and reject mismatched run IDs", async () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async (input) => {
    const [url] = await requestParts(input);
    expect(url.pathname).toBe(
      `/playground/workflows/${workflowId}/runs/${runId}`,
    );
    calls++;
    if (calls === 1)
      return Response.json({ message: "Denied" }, { status: 403 });
    return Response.json({
      id: calls === 2 ? versionId : runId,
      status: "succeeded",
      queuedAt: "2026-12-19T10:00:00Z",
      startedAt: "2026-12-19T10:00:01Z",
      finishedAt: "2026-12-19T10:00:02Z",
      nodes: [],
    });
  };
  try {
    await expect(actions.runMetrics(workflowId, "invalid")).rejects.toThrow();
    expect(await actions.runMetrics(workflowId, runId)).toEqual({
      error: "Denied",
    });
    expect(await actions.runMetrics(workflowId, runId)).toEqual({
      error: "Run not found.",
    });
    expect(
      (await actions.runMetrics(workflowId, runId)).metrics.executionMs,
    ).toBe(1000);
    expect(calls).toBe(3);
  } finally {
    globalThis.fetch = original;
  }
});

test("Axios does not expose upstream failures or carry credentials into another request", async () => {
  const original = globalThis.fetch;
  const seen = [];
  globalThis.fetch = async (input) => {
    seen.push(input.headers.has("authorization"));
    return Response.json({ message: "internal details" }, { status: 503 });
  };
  try {
    headers.set("authorization", `Bearer ${"x".repeat(32)}`);
    expect(await actions.executeWorkflow(versionId)).toEqual({
      error:
        "Could not confirm the operation. Reopen the workflow before trying again.",
    });
    headers.delete("authorization");
    expect(await actions.listWorkflows()).toEqual({
      error: "Could not load workflow data. Check the API connection.",
    });
    expect(seen).toEqual([true, false]);
  } finally {
    headers.delete("authorization");
    globalThis.fetch = original;
  }
});

test("credential actions restrict paths and keep provider error details server-side", async () => {
  const { listCredentials, saveCredential, revokeCredential } = await import(
    "../features/credentials/actions"
  );
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (input, options) => {
    const [url, init] = await requestParts(input, options);
    calls.push([init.method, url.pathname]);
    if (init.method === "PUT")
      return Response.json({ message: "internal fixture" }, { status: 500 });
    return Response.json({});
  };
  try {
    await listCredentials();
    await saveCredential(null, {
      name: "Example",
      kind: "apiKey",
      secret: "fixture",
    });
    const result = await saveCredential(workflowId, {
      revision: 1,
      secret: "fixture",
    });
    expect(result.error).not.toContain("fixture");
    await revokeCredential(workflowId, 2);
    await saveCredential("../workflows", {});
    await revokeCredential("../workflows", 2);
    expect(calls).toEqual([
      ["GET", "/playground/credentials"],
      ["POST", "/playground/credentials"],
      ["PUT", `/playground/credentials/${workflowId}`],
      ["POST", `/playground/credentials/${workflowId}/revoke`],
    ]);
  } finally {
    globalThis.fetch = original;
  }
});
