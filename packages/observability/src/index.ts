import {
  context,
  propagation,
  ROOT_CONTEXT,
  type Span,
  SpanKind,
  SpanStatusCode,
  trace,
} from "@opentelemetry/api";
import { createLogger, type LogFields } from "@workflow/logger";
import { record } from "./provider";

export { startTelemetry } from "./provider";

const kinds = {
  "http.request": SpanKind.SERVER,
  "queue.publish": SpanKind.PRODUCER,
  "queue.consume": SpanKind.CONSUMER,
  "workflow.execute": SpanKind.INTERNAL,
  "node.execute": SpanKind.INTERNAL,
};
type Operation = keyof typeof kinds;
type Outcome =
  | "succeeded"
  | "waiting"
  | "failed"
  | "cancelled"
  | "duplicate"
  | "rejected"
  | "interrupted";
const log = createLogger("operations");
export function traceparent() {
  const carrier: { traceparent?: string } = {};
  propagation.inject(context.active(), carrier);
  return carrier.traceparent;
}
// Background scans may pick up runs belonging to unrelated requests.
export function detached<T>(work: () => T): T {
  return context.with(ROOT_CONTEXT, work);
}
export async function observe<T>(
  operation: Operation,
  fields: LogFields,
  work: (span: Span) => Promise<T>,
  options: {
    outcome?: (result: T) => Outcome;
    failure?: (error: unknown) => Outcome;
    parent?: string;
  } = {},
): Promise<T> {
  const { parent } = options;
  const remote = operation === "http.request" || operation === "queue.consume";
  const base = remote
    ? propagation.extract(ROOT_CONTEXT, {
        traceparent:
          typeof parent === "string" && parent.length === 55 ? parent : "",
      })
    : context.active();
  return trace
    .getTracer("workflow")
    .startActiveSpan(
      operation,
      { kind: kinds[operation] },
      base,
      async (span) => {
        const start = performance.now();
        let status: Outcome = "interrupted";
        try {
          const result = await work(span);
          status = options.outcome?.(result) ?? "succeeded";
          return result;
        } catch (error) {
          status = options.failure?.(error) ?? "interrupted";
          throw error;
        } finally {
          const ms = performance.now() - start;
          const failed = status === "failed" || status === "interrupted";
          if (failed) span.setStatus({ code: SpanStatusCode.ERROR });
          span.setAttribute("workflow.outcome", status);
          if (fields.runId) span.setAttribute("workflow.run.id", fields.runId);
          if (fields.attempt)
            span.setAttribute("workflow.node.attempt", fields.attempt);
          if (fields.nodeKind)
            span.setAttribute("workflow.node.kind", fields.nodeKind);
          const labels: Record<string, string> = { operation, status };
          if (fields.route) labels.route = String(fields.route);
          if (fields.method) labels.method = String(fields.method);
          if (fields.statusCode) labels.status_code = String(fields.statusCode);
          if (fields.mode) labels.mode = String(fields.mode);
          record?.(ms, labels);
          const write = failed
            ? log.error
            : operation === "node.execute" || fields.route === "/health"
              ? log.debug
              : log.info;
          write(operation, {
            ...fields,
            status,
            durationMs: Math.round(ms * 100) / 100,
          });
          span.end();
        }
      },
    );
}
