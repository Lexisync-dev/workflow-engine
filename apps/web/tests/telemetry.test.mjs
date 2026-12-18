import { afterEach, expect, test } from "bun:test";
import { queryTelemetry } from "../features/executions/telemetry";

const run = {
  id: crypto.randomUUID(),
  queuedAt: "2026-12-18T01:00:00.000Z",
  finishedAt: "2026-12-18T01:00:02.000Z",
};
const traceID = "a".repeat(32);
const external = "http://localhost:3002";
const keys = [
  "WORKFLOW_ENV",
  "GRAFANA_INTERNAL_URL",
  "GRAFANA_PUBLIC_URL",
  "LOKI_URL",
  "TEMPO_URL",
];
const original = new Map(keys.map((key) => [key, process.env[key]]));
afterEach(() => {
  for (const [key, value] of original) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});
function local(mock) {
  process.env.WORKFLOW_ENV = "local";
  process.env.GRAFANA_INTERNAL_URL = mock.url.href;
  process.env.GRAFANA_PUBLIC_URL = external;
  delete process.env.LOKI_URL;
  delete process.env.TEMPO_URL;
}
const log = {
  event: "workflow.execute",
  runId: run.id,
  spanId: "abc",
  traceId: traceID,
  timestamp: run.queuedAt,
  input: "private",
};
const span = {
  name: "node.execute",
  spanID: "abc",
  startTimeUnixNano: "11000000",
  durationNanos: "1000000",
  attributes: [
    { key: "workflow.run.id", value: { stringValue: run.id } },
    { key: "workflow.node.kind", value: { stringValue: "math" } },
  ],
};
test("queries the persisted run window, isolates matching telemetry and links to the local dashboards", async () => {
  const requests = [];
  const mock = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(req) {
      const url = new URL(req.url);
      requests.push(url);
      if (url.pathname.endsWith("/query_range"))
        return Response.json({
          data: {
            result: [
              {
                values: [
                  ["1", "invalid"],
                  ["2", JSON.stringify(log)],
                  ["3", JSON.stringify({ ...log, runId: crypto.randomUUID() })],
                ],
              },
            ],
          },
        });
      return Response.json({
        traces: [
          {
            traceID,
            durationMs: 10,
            startTimeUnixNano: "10000000",
            spanSet: { matched: 1, spans: [span, { ...span, attributes: [] }] },
          },
        ],
      });
    },
  });
  try {
    local(mock);
    const data = await queryTelemetry(run);
    expect(requests).toHaveLength(2);
    for (const { searchParams: q } of requests) {
      expect(q.get("query") || q.get("q")).toContain(run.id);
      expect(Number(q.get("start"))).toBe(Date.parse(run.queuedAt) / 1000 - 60);
      expect(Number(q.get("end"))).toBe(Date.parse(run.finishedAt) / 1000 + 60);
    }
    expect(data.logs).toHaveLength(1);
    expect(data.traces[0].spans).toHaveLength(1);
    expect(data.traces[0].spans[0]).toMatchObject({
      node: "math",
      duration: 1,
      offset: 1,
    });
    expect(data.logs[0].href).toBe(data.traces[0].href);
    expect(new URL(data.logs[0].href).searchParams.get("var-trace")).toBe(
      traceID,
    );
    expect(new URL(data.href).searchParams.get("var-run")).toBe(run.id);
    expect(new URL(data.href).origin).toBe(external);
    expect(JSON.stringify(data)).not.toContain("private");
  } finally {
    mock.stop(true);
  }
});
test("distinguishes unavailable data sources from empty results and rejects malformed IDs", async () => {
  const mock = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(req) {
      return req.url.includes("/query_range")
        ? new Response(null, { status: 503 })
        : Response.json({ traces: [] });
    },
  });
  try {
    local(mock);
    const data = await queryTelemetry(
      { ...run, finishedAt: null },
      Date.parse(run.finishedAt),
    );
    expect(data.logs).toBeNull();
    expect(data.traces).toEqual([]);
    await expect(queryTelemetry({ ...run, id: '" or true' })).rejects.toThrow(
      "Invalid run ID",
    );
  } finally {
    mock.stop(true);
  }
});

test("production reads only scoped events and spans directly, without dashboard links or credentials", async () => {
  const paths = [];
  const mock = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(req) {
      const path = new URL(req.url).pathname;
      paths.push([path, req.headers.get("authorization")]);
      if (path === "/loki/api/v1/query_range")
        return Response.json({
          data: {
            result: [
              {
                values: [
                  ["1", JSON.stringify(log)],
                  ["2", JSON.stringify({ ...log, runId: "other" })],
                ],
              },
            ],
          },
        });
      return Response.json({
        traces: [
          {
            traceID,
            startTimeUnixNano: "10000000",
            durationMs: 10,
            spanSet: { matched: 1, spans: [span, { ...span, attributes: [] }] },
          },
        ],
      });
    },
  });
  try {
    local(mock);
    process.env.WORKFLOW_ENV = "production";
    process.env.LOKI_URL = mock.url.href;
    process.env.TEMPO_URL = mock.url.href;
    const data = await queryTelemetry(run);
    expect(paths.sort()).toEqual([
      ["/api/search", null],
      ["/loki/api/v1/query_range", null],
    ]);
    expect(data.logs).toHaveLength(1);
    expect(data.traces[0].spans).toHaveLength(1);
    expect(data.logs[0].traceId).toBe(data.traces[0].id);
    expect(JSON.stringify(data)).not.toMatch(/http|private|grafana/i);
    delete process.env.LOKI_URL;
    delete process.env.TEMPO_URL;
    expect(await queryTelemetry(run)).toEqual({
      logs: null,
      traces: null,
      href: null,
    });
    expect(paths).toHaveLength(2);
  } finally {
    mock.stop(true);
  }
});
