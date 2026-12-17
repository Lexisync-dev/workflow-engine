# @workflow/observability

The API and worker start OpenTelemetry once per process. With the default settings, trace IDs appear in JSON logs and the API returns `X-Trace-Id`. No network export or telemetry database is required. Use `./scripts/podman.sh logs -f api worker` to follow events. Set `LOG_LEVEL=debug` to include successful node invocations and health requests.

## Export to a collector

Set `OTEL_EXPORTER_OTLP_ENDPOINT` to a collector base URL reachable from both processes and restart them. For host processes with a local collector, use `http://127.0.0.1:4318`. Inside Podman, use a reachable service address. Use HTTPS for remote collectors. Credentials and query parameters in the base URL are rejected.

The SDK batches OTLP HTTP JSON spans at `/v1/traces` and sends metrics to `/v1/metrics` every 15 seconds. Graceful shutdown flushes pending data. No collector or dashboards are provisioned by Compose.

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
