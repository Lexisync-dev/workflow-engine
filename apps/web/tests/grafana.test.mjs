import { expect, test } from "bun:test";
import { queryGrafana } from "../features/executions/grafana";

const run = {
  id: crypto.randomUUID(),
  queuedAt: "2026-12-18T01:00:00.000Z",
  finishedAt: "2026-12-18T01:00:02.000Z",
};
const traceID = "a".repeat(32);
const external = "http://localhost:3002";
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
test("queries the persisted run window, isolates matching telemetry and links to the public dashboards", async () => {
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
    const data = await queryGrafana(run, mock.url.href, external);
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
    const data = await queryGrafana(
      { ...run, finishedAt: null },
      mock.url.href,
      external,
      Date.parse(run.finishedAt),
    );
    expect(data.logs).toBeNull();
    expect(data.traces).toEqual([]);
    await expect(
      queryGrafana({ ...run, id: '" or true' }, mock.url.href, external),
    ).rejects.toThrow("Invalid run ID");
  } finally {
    mock.stop(true);
  }
});
