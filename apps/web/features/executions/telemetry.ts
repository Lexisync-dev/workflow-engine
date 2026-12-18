import type { RunSummary } from "@workflow/contracts";
import { isLocal } from "../../lib/environment";

type Run = Pick<RunSummary, "id" | "queuedAt" | "finishedAt">;
type Span = {
  spanID: string;
  name: string;
  startTimeUnixNano: string;
  durationNanos: string;
  attributes: { key: string; value: { stringValue?: string } }[];
};
type TraceResult = {
  traceID: string;
  startTimeUnixNano: string;
  durationMs: number;
  spanSet: { matched: number; spans: Span[] };
};
type LokiResult = { data: { result: { values: [string, string][] }[] } };
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const traceId = /^[a-f0-9]{32}$/i;

function parseLog(body: string, id: string) {
  try {
    const entry = JSON.parse(body);
    if (
      entry.runId !== id ||
      !Number.isFinite(Date.parse(entry.timestamp)) ||
      typeof entry.event !== "string"
    )
      return [];
    return [
      {
        time: String(entry.timestamp),
        spanId: String(entry.spanId ?? ""),
        event: entry.event as string,
        level: String(entry.level),
        service: String(entry.service),
        status: String(entry.status ?? ""),
        node: String(entry.nodeKind ?? ""),
        duration:
          typeof entry.durationMs === "number" ? entry.durationMs : null,
        traceId: traceId.test(entry.traceId) ? String(entry.traceId) : null,
      },
    ];
  } catch {
    return [];
  }
}

function parseTrace(trace: TraceResult, id: string) {
  if (!traceId.test(trace.traceID)) return [];
  const spans = trace.spanSet.spans
    .flatMap((span) => {
      const attr = (key: string) =>
        span.attributes.find((a) => a.key === key)?.value.stringValue;
      if (attr("workflow.run.id") !== id) return [];
      return [
        {
          id: span.spanID,
          name: span.name,
          service: attr("service.name"),
          status: attr("workflow.outcome"),
          node: attr("workflow.node.kind"),
          offset: Math.max(
            0,
            (Number(span.startTimeUnixNano) - Number(trace.startTimeUnixNano)) /
              1e6,
          ),
          duration: Number(span.durationNanos) / 1e6,
        },
      ];
    })
    .sort((a, b) => a.offset - b.offset);
  if (!spans.length) return [];
  const duration = Math.max(
    0.001,
    trace.durationMs,
    ...spans.map((s) => s.offset + s.duration),
  );
  return [
    { id: trace.traceID, duration, spans, matched: trace.spanSet.matched },
  ];
}

export async function queryTelemetry(run: Run, now = Date.now()) {
  if (!uuid.test(run.id)) throw Error("Invalid run ID");
  const from = Date.parse(run.queuedAt) - 60000;
  const to = (run.finishedAt ? Date.parse(run.finishedAt) : now) + 60000;
  const dashboard = isLocal()
    ? process.env.GRAFANA_PUBLIC_URL ||
      `http://localhost:${process.env.GRAFANA_PORT || 3002}`
    : null;
  function link(path: string, variables: Record<string, string>) {
    if (!dashboard) return null;
    const base = new URL(dashboard);
    if (
      !["http:", "https:"].includes(base.protocol) ||
      base.username ||
      base.password
    )
      return null;
    const url = new URL(path, base);
    url.search = new URLSearchParams({
      ...variables,
      from: String(from),
      to: String(to),
    }).toString();
    return url.href;
  }
  const traceLink = (id: string) =>
    link("/d/workflow-trace/workflow-trace", { "var-trace": id });
  async function query<T>(
    source: "loki" | "tempo",
    path: string,
    params: Record<string, string>,
  ) {
    // Host development can use the loopback Grafana proxy when the stores are private.
    const direct =
      source === "loki" ? process.env.LOKI_URL : process.env.TEMPO_URL;
    const proxy = dashboard && (process.env.GRAFANA_INTERNAL_URL || dashboard);
    if (!direct && !proxy) throw Error("Telemetry unavailable");
    const url = direct
      ? new URL(path, direct)
      : new URL(
          `/api/datasources/proxy/uid/workflow-${source}${path}`,
          proxy ?? undefined,
        );
    url.search = new URLSearchParams({
      ...params,
      start: String(Math.floor(from / 1000)),
      end: String(Math.ceil(to / 1000)),
    }).toString();
    const response = await fetch(url, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
      headers: { Accept: "application/json" },
    });
    if (!response.ok) throw Error("Telemetry unavailable");
    return (await response.json()) as T;
  }
  const [logs, traces] = await Promise.all([
    query<LokiResult>("loki", "/loki/api/v1/query_range", {
      query: `{service_name=~"workflow-api|workflow-worker"} |= "${run.id}" | json runId="runId" | runId="${run.id}"`,
      limit: "200",
      direction: "backward",
    })
      .then(({ data }) =>
        data.result
          .flatMap((stream) =>
            stream.values.flatMap(([, line]) => parseLog(line, run.id)),
          )
          .sort((a, b) => Date.parse(a.time) - Date.parse(b.time))
          .map((entry) => ({
            ...entry,
            href: entry.traceId ? traceLink(entry.traceId) : null,
          })),
      )
      .catch(() => null),
    query<{ traces?: TraceResult[] }>("tempo", "/api/search", {
      q: `{ span.workflow.run.id = "${run.id}" } | select(name, resource.service.name, span.workflow.node.kind, span.workflow.outcome)`,
      spss: "100",
      limit: "20",
    })
      .then((result) =>
        (result.traces ?? [])
          .flatMap((trace) => parseTrace(trace, run.id))
          .map((trace) => ({ ...trace, href: traceLink(trace.id) })),
      )
      .catch(() => null),
  ]);
  return {
    logs,
    traces,
    href: link("/d/workflow-executions/workflow-executions", {
      "var-run": run.id,
    }),
  };
}
export type RunTelemetry = Awaited<ReturnType<typeof queryTelemetry>>;
