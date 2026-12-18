import { isSpanContextValid, trace } from "@opentelemetry/api";

const levels = { debug: 10, info: 20, warn: 30, error: 40 };
type Level = keyof typeof levels;
let service = "workflow";
let threshold = levels.info;
let exportLine: ((line: string, level: Level) => void) | undefined;

export function setLogExporter(sink: typeof exportLine) {
  exportLine = sink;
}
export function configureLogger(
  name: string,
  level = process.env.LOG_LEVEL ?? "info",
) {
  if (!Object.hasOwn(levels, level)) throw new Error("Invalid LOG_LEVEL");
  service = name;
  threshold = levels[level as Level];
}

// Only operational metadata crosses this boundary. Never spread request or error objects.
const keys = [
  "runId",
  "status",
  "durationMs",
  "method",
  "route",
  "statusCode",
  "concurrency",
  "nodeKind",
  "attempt",
  "mode",
  "port",
] as const;
export type LogFields = Partial<Record<(typeof keys)[number], string | number>>;
export function createLogger(
  component: string,
  write: (line: string) => void = console.log,
) {
  function log(level: Level, event: string, fields: LogFields = {}) {
    if (levels[level] < threshold) return;
    try {
      const ctx = trace.getActiveSpan()?.spanContext();
      const record: Record<string, unknown> = {
        timestamp: new Date().toISOString(),
        level,
        service,
        component,
        event,
      };
      if (ctx && isSpanContextValid(ctx)) {
        record.traceId = ctx.traceId;
        record.spanId = ctx.spanId;
      }
      for (const key of keys) {
        const value = fields[key];
        if (typeof value === "string") record[key] = value.slice(0, 200);
        else if (typeof value === "number" && Number.isFinite(value))
          record[key] = value;
      }
      const line = JSON.stringify(record);
      write(line);
      exportLine?.(line, level);
    } catch {
      // A broken log sink must not interrupt a transaction or cause job redelivery.
    }
  }
  return {
    debug: (event: string, fields?: LogFields) => log("debug", event, fields),
    info: (event: string, fields?: LogFields) => log("info", event, fields),
    warn: (event: string, fields?: LogFields) => log("warn", event, fields),
    error: (event: string, fields?: LogFields) => log("error", event, fields),
  };
}
