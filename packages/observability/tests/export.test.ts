import { expect, test } from "bun:test";
import { createLogger } from "@workflow/logger";
import { observe, startTelemetry, traceparent } from "../src";

test("OTLP exports linked spans, trace-correlated logs and bounded metrics without payloads", async () => {
  const bodies = new Map<string, string>();
  const collector = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(req) {
      bodies.set(new URL(req.url).pathname, await req.text());
      return Response.json({});
    },
  });
  const id = crypto.randomUUID();
  const logs: string[] = [];
  const logger = createLogger("test", (line) => logs.push(line));
  const root = "1234567890abcdef1234567890abcdef";
  const stop = startTelemetry("test", collector.url.href);
  try {
    const parent = await observe(
      "http.request",
      { method: "POST", route: "/runs/:id" },
      async () =>
        observe("queue.publish", { runId: id }, async () => traceparent()),
      { parent: `00-${root}-1234567890abcdef-01` },
    );
    expect(parent).toContain(root);
    await observe(
      "queue.consume",
      { runId: id },
      async () => {
        await Promise.resolve();
        logger.info("accepted", { runId: id });
        expect(traceparent()).toContain(root);
      },
      { parent },
    );
    expect(JSON.parse(logs[0])).toMatchObject({ traceId: root, runId: id });
    await expect(
      observe("node.execute", { runId: id }, async () => {
        throw Error("private payload");
      }),
    ).rejects.toThrow("private payload");
    await observe(
      "queue.consume",
      {},
      async () => {
        expect(traceparent()).not.toContain(root);
      },
      { parent: "bad-parent" },
    );
  } finally {
    await stop();
    collector.stop(true);
  }
  const records = JSON.parse(bodies.get("/v1/logs") ?? "{}").resourceLogs[0]
    .scopeLogs[0].logRecords;
  expect(records).toContainEqual(
    expect.objectContaining({
      traceId: root,
      body: { stringValue: logs[0] },
      severityText: "INFO",
    }),
  );
  expect(JSON.stringify(records)).not.toContain("private payload");
  const metrics = bodies.get("/v1/metrics") ?? "";
  const spans = bodies.get("/v1/traces") ?? "";
  expect(metrics).toContain("workflow.operations");
  expect(metrics).toContain("workflow.operation.duration");
  expect(metrics).not.toContain(id);
  expect(spans).toContain(id);
  expect(spans).toContain("queue.consume");
  expect(spans).not.toContain("private payload");
  const exported = JSON.parse(spans).resourceSpans[0].scopeSpans[0].spans;
  const publisher = exported.find(
    (s: { name: string }) => s.name === "queue.publish",
  );
  expect(exported).toContainEqual(
    expect.objectContaining({
      name: "queue.consume",
      traceId: root,
      parentSpanId: publisher.spanId,
    }),
  );
});
