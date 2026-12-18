import assert from "node:assert/strict";

const runId = process.argv[2];
if (runId && !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(runId))
  throw Error("Expected a full run UUID.");
const grafana = new URL(
  // biome-ignore lint/suspicious/noUndeclaredEnvVars: Standalone Bun check reads the Compose port outside Turbo.
  `http://127.0.0.1:${Number(process.env.GRAFANA_PORT || 3002)}`,
);
async function get(path, params = {}) {
  const url = new URL(`/api/${path}`, grafana);
  url.search = new URLSearchParams(params).toString();
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(10000),
  });
  assert(response.ok, `Grafana ${path} returned HTTP ${response.status}`);
  return response.json();
}
const proxy = (source, path, params) =>
  get(`datasources/proxy/uid/workflow-${source}/${path}`, params);
for (const uid of ["workflow-executions", "workflow-trace"]) {
  const { dashboard } = await get(`dashboards/uid/${uid}`);
  assert(dashboard.panels.length > 0, `No panels found for ${uid}`);
}
for (const source of ["loki", "tempo", "prometheus"]) {
  const result = await get(`datasources/uid/workflow-${source}/health`);
  assert.equal(result.status, "OK", result.message);
}
async function metric(query) {
  const result = await proxy("prometheus", "api/v1/query", { query });
  return result.data.result.some((s) => Number(s.value[1]) > 0);
}
assert(
  await metric('up{job="otel-collector"}'),
  "Prometheus has not scraped the Collector successfully yet.",
);
console.log(
  "Both dashboards, all three data sources and the Collector scrape are available.",
);
if (runId) {
  const end = Math.floor(Date.now() / 1000);
  const { data } = await proxy("loki", "loki/api/v1/query_range", {
    query: `{service_name=~"workflow-api|workflow-worker"} |= "${runId.toLowerCase()}" |= "workflow.execute"`,
    start: end - 3600,
    end,
    limit: 20,
  });
  const line = data.result
    .flatMap((row) => row.values)
    .map(([, body]) => JSON.parse(body))
    .find(
      (entry) =>
        entry.runId === runId.toLowerCase() &&
        entry.event === "workflow.execute",
    );
  assert(
    line?.traceId,
    "No workflow execution log in the last hour. Check LOG_LEVEL and allow time for export.",
  );
  const trace = await proxy("tempo", `api/traces/${line.traceId}`);
  const spans = (trace.batches ?? trace.resourceSpans).flatMap((batch) =>
    batch.scopeSpans.flatMap((scope) => scope.spans),
  );
  assert(
    spans.some(
      (span) =>
        span.name === "workflow.execute" &&
        span.attributes.some(
          (a) =>
            a.key === "workflow.run.id" && a.value.stringValue === line.runId,
        ),
    ),
    "Execution span missing from trace.",
  );
  for (const name of [
    "workflow_operations_total",
    "workflow_operation_duration_milliseconds_count",
  ]) {
    assert(
      await metric(`${name}{operation="workflow.execute"}`),
      `Waiting for ${name}. Allow 30 seconds for metric export.`,
    );
  }
  console.log(
    `Run ${line.runId} · ${line.status} · ${spans.length} spans · aggregate execution metrics present`,
  );
  const at = Date.parse(line.timestamp);
  console.log(
    `${grafana.origin}/d/workflow-trace/workflow-trace?var-trace=${line.traceId}&from=${at - Math.ceil(line.durationMs) - 60000}&to=${at + 60000}`,
  );
}
