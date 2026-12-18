import { context, propagation, trace } from "@opentelemetry/api";
import { SeverityNumber } from "@opentelemetry/api-logs";
import { W3CTraceContextPropagator } from "@opentelemetry/core";
import { OTLPLogExporter } from "@opentelemetry/exporter-logs-otlp-http";
import { OTLPMetricExporter } from "@opentelemetry/exporter-metrics-otlp-http";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { resourceFromAttributes } from "@opentelemetry/resources";
import {
  BatchLogRecordProcessor,
  LoggerProvider,
} from "@opentelemetry/sdk-logs";
import {
  MeterProvider,
  PeriodicExportingMetricReader,
} from "@opentelemetry/sdk-metrics";
import { BatchSpanProcessor } from "@opentelemetry/sdk-trace-base";
import { NodeTracerProvider } from "@opentelemetry/sdk-trace-node";
import {
  configureLogger,
  createLogger,
  setLogExporter,
} from "@workflow/logger";

export function startTelemetry(
  service: string,
  endpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT,
) {
  configureLogger(service);
  if (endpoint) {
    const url = new URL(endpoint);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    )
      throw new Error("Invalid OTEL_EXPORTER_OTLP_ENDPOINT");
    endpoint = url.href.replace(/\/$/, "");
  }
  const resource = resourceFromAttributes({ "service.name": service });
  const logs = new LoggerProvider({
    resource,
    processors: endpoint
      ? [
          new BatchLogRecordProcessor(
            new OTLPLogExporter({
              url: `${endpoint}/v1/logs`,
              timeoutMillis: 3000,
            }),
            { scheduledDelayMillis: 1000 },
          ),
        ]
      : [],
  });
  if (endpoint) {
    const logger = logs.getLogger("workflow");
    const severity = {
      debug: SeverityNumber.DEBUG,
      info: SeverityNumber.INFO,
      warn: SeverityNumber.WARN,
      error: SeverityNumber.ERROR,
    };
    setLogExporter((body, level) =>
      logger.emit({
        body,
        severityNumber: severity[level],
        severityText: level.toUpperCase(),
      }),
    );
  }
  const traces = new NodeTracerProvider({
    resource,
    spanProcessors: endpoint
      ? [
          new BatchSpanProcessor(
            new OTLPTraceExporter({
              url: `${endpoint}/v1/traces`,
              timeoutMillis: 3000,
            }),
          ),
        ]
      : [],
  });
  const metrics = new MeterProvider({
    resource,
    readers: endpoint
      ? [
          new PeriodicExportingMetricReader({
            exporter: new OTLPMetricExporter({
              url: `${endpoint}/v1/metrics`,
              timeoutMillis: 3000,
            }),
            exportIntervalMillis: 15000,
          }),
        ]
      : [],
  });
  traces.register({ propagator: new W3CTraceContextPropagator() });
  const meter = metrics.getMeter("workflow");
  const count = meter.createCounter("workflow.operations");
  const duration = meter.createHistogram("workflow.operation.duration", {
    unit: "ms",
  });
  record = (ms, labels) => {
    count.add(1, labels);
    duration.record(ms, labels);
  };
  return async () => {
    record = undefined;
    setLogExporter(undefined);
    trace.disable();
    propagation.disable();
    context.disable();
    const results = await Promise.allSettled([
      logs.shutdown(),
      metrics.shutdown(),
      traces.shutdown(),
    ]);
    if (results.some((r) => r.status === "rejected"))
      createLogger("telemetry").warn("export.shutdown_failed");
  };
}

export let record:
  | ((ms: number, labels: Record<string, string>) => void)
  | undefined;
