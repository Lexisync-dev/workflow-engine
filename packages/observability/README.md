# @workflow/observability

## Playground execution history

Select a saved workflow and open **History**. Switch between **Nodes**, **Logs** and **Traces**. Selecting another run keeps the current view. The web server checks access with the workflow API and queries Grafana on demand using the persisted run ID and timestamps. Polling runs every five seconds during execution and for the first 30 seconds after completion. Use **Refresh telemetry** for delayed exports.

**Logs** shows up to 200 recent structured events tagged with the run ID. **Traces** shows up to 20 matching traces and 100 spans per trace. **Full trace** includes parent HTTP spans and other context that may lack the run ID. Empty results are normal for runs created before collection, expired data and some cancellations. The node inspector works independently of Grafana.

Compose uses `GRAFANA_INTERNAL_URL=http://grafana:3000` for server requests. Browser links use `GRAFANA_PUBLIC_URL` or default to localhost on `GRAFANA_PORT`. For a host web process, set these variables in the process environment if Grafana is elsewhere. Use the bundled read-only Grafana instance or a compatible deployment with the same data source UIDs and dashboards. API credentials are never forwarded to Grafana.

## Local dashboard

Run `bun run podman:up` at the repository root. The [Compose configuration](../../compose.yaml) automatically starts and connects the API and worker to the [Collector](../../infrastructure/observability/collector.yaml). The app logs JSON to stdout and exports the same filtered records over OTLP. No container socket or host log directory is mounted.

1. In the [playground](http://localhost:3000/playground), save and publish a workflow, then choose **Run workflow**. Copy the run ID from History.
2. Open [Workflow executions](http://localhost:3002/d/workflow-executions/workflow-executions). Paste the ID or its prefix in the run filter and press Enter. This filters traces and logs. The counters and time series cover all workflows.
3. Select a trace ID for the span waterfall and matching logs. Expand node spans for kind, attempt and outcome. The trace ID is also returned in the API's `X-Trace-Id` header.

The dashboard refreshes every 15 seconds. Outcome counts and P95 use Loki execution logs for durable runs in the selected interval. P95 excludes queue wait. Leave `LOG_LEVEL=info` or use `debug` for node successes and health requests. Higher thresholds omit successful execution logs. Prometheus charts include preview operations and need up to 30 seconds for new samples. A rate requires at least two scrapes and can be zero for the first run on a new series.

Run `bun scripts/check-observability.mjs` to verify both dashboards, all three data sources and the Collector scrape. Append a full run UUID from the last hour to check its Loki log, Tempo execution span and aggregate Prometheus metrics. This check is read-only. Inspect startup problems with `./scripts/podman.sh logs --tail 50 otel-collector grafana prometheus tempo loki`.

## Storage and access

| Service    | Data                                              | Local retention             |
| ---------- | ------------------------------------------------- | --------------------------- |
| Loki       | Structured logs                                   | 7 days                      |
| Tempo      | Distributed traces                                | 72 hours                    |
| Prometheus | Metrics scraped every 10 seconds                  | 7 days                      |
| Grafana    | Local settings and provisioned dashboard database | Until the volume is removed |

Named volumes survive `bun run podman:down`. Files under [Grafana provisioning](../../infrastructure/observability/grafana) define the data sources and dashboards. Edit dashboard JSON there. Restart Grafana after changing data source provisioning.

The telemetry network is private. Grafana binds to `127.0.0.1` on `GRAFANA_PORT` (default 3002) and grants anonymous viewer access. Local users can query all telemetry, including run and trace IDs. Keep this development configuration on a trusted machine. Configure authentication before sharing it.

## Export settings

Compose defaults to `http://otel-collector:4318`. The bundled receiver is internal to Compose. Host processes export only when `OTEL_EXPORTER_OTLP_ENDPOINT` points to a reachable receiver. Overriding the Compose endpoint redirects all three signals away from the bundled Collector. Use HTTPS for a remote receiver. Credentials and query parameters in the base URL are rejected.

The SDK batches JSON over HTTP to `/v1/traces`, `/v1/logs` and `/v1/metrics`. Metric export runs every 15 seconds. Graceful shutdown flushes pending data. Collector buffers are in memory, so an outage may lose telemetry.

## Follow a run

1. Send a request to `POST /playground/versions/:id/runs`. Supply a W3C version 00 `traceparent` if continuing a caller trace. Read the response trace ID and the returned run ID.
2. Find the API request span and its `queue.publish` child. BullMQ stores only `traceparent` in job telemetry metadata. The job data remains `{ runId }`.
3. Follow `queue.consume` in the worker to `workflow.execute` and its `node.execute` children. Queue success means the delivery completed. Check the workflow outcome for business failures or cancellation. Duplicate claims have a separate outcome.
4. For recovered jobs or background in-process scans, correlate by run ID. These can start new traces. Rollback previews execute within the HTTP trace.

## Metrics

| Instrument                    | Meaning                                                |
| ----------------------------- | ------------------------------------------------------ |
| `workflow.operations`         | Count of completed operations by operation and outcome |
| `workflow.operation.duration` | Histogram of elapsed milliseconds for those operations |

Use the `service.name` resource to distinguish API and worker. HTTP labels include method, route template and status code. Execution mode distinguishes queue, in-process and preview. Run IDs and trace IDs stay out of metric labels. Node spans describe handler calls. PostgreSQL execution history remains the source for committed attempts and outputs.

Run `bun run --cwd packages/observability test` for a temporary loopback collector test. With disposable Redis configured, run `cd tests/integration && TEST_REDIS=1 bun test queue/tracing.test.ts` for a real queue propagation test.
