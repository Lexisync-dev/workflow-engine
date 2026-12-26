import type { RunSummary } from "@workflow/contracts";
import { queryTelemetry, runSummary } from "./telemetry";

type Span = {
  spanID: string;
  name: string;
  startTimeUnixNano: string;
  durationNanos: string;
  attributes: {
    key: string;
    value: { stringValue?: string; intValue?: string };
  }[];
};
type TraceResult = {
  traceID: string;
  spanSet?: { matched: number; spans: Span[] };
};

function parseTrace(trace: TraceResult, runId: string) {
  if (
    !/^[a-f0-9]{32}$/i.test(trace?.traceID) ||
    !Array.isArray(trace.spanSet?.spans)
  )
    return [];
  const spans = trace.spanSet.spans
    .flatMap((span) => {
      if (
        !Array.isArray(span?.attributes) ||
        !/^[a-f0-9]{16}$/i.test(span.spanID) ||
        !/^[0-9]{16,19}$/.test(span.startTimeUnixNano) ||
        !/^[0-9]{1,19}$/.test(span.durationNanos) ||
        ![
          "queue.publish",
          "queue.consume",
          "workflow.execute",
          "node.execute",
          "http.request",
        ].includes(span.name)
      )
        return [];
      const attr = (key: string) =>
        span.attributes.find((a) => a?.key === key)?.value;
      // A propagated trace can span multiple runs. Only expose this run's spans.
      if (attr("workflow.run.id")?.stringValue !== runId) return [];
      const field = (key: string) => {
        const value = attr(key)?.stringValue;
        return typeof value === "string" && /^[\w.-]{1,60}$/.test(value)
          ? value
          : undefined;
      };
      const attempt = Number(attr("workflow.node.attempt")?.intValue);
      return [
        {
          id: span.spanID,
          name: span.name,
          start: BigInt(span.startTimeUnixNano),
          duration: Number(span.durationNanos) / 1e6,
          service: field("service.name"),
          status: field("workflow.outcome"),
          node: field("workflow.node.kind"),
          attempt:
            Number.isSafeInteger(attempt) && attempt > 0 ? attempt : undefined,
        },
      ];
    })
    .sort((a, b) => Number(a.start - b.start) || b.duration - a.duration);
  if (!spans.length) return [];
  const first = spans[0].start;
  const rows = spans.slice(0, 100).map(({ start, ...span }) => ({
    ...span,
    offset: Number(start - first) / 1e6,
  }));
  return [
    {
      id: trace.traceID,
      startedAt: new Date(Number(first / 1000000n)).toISOString(),
      duration: Math.max(...rows.map((s) => s.offset + s.duration)),
      spans: rows,
      limited: trace.spanSet.matched > 100 || spans.length > 100,
    },
  ];
}

export type TracePage = {
  run: RunSummary;
  traces: ReturnType<typeof parseTrace>;
  limited: boolean;
};
export async function readRunTraces(
  detail: RunSummary,
): Promise<TracePage | { error: string }> {
  const run = runSummary(detail);
  try {
    const result = await queryTelemetry<{ traces?: TraceResult[] }>(
      "tempo",
      run,
      {
        q: `{ span.workflow.run.id = "${run.id}" } | select(name, resource.service.name, span.workflow.node.kind, span.workflow.outcome, span.workflow.node.attempt)`,
        limit: "21",
        spss: "100",
      },
    );
    const traces = (result.traces ?? [])
      .flatMap((trace) => parseTrace(trace, run.id))
      .sort((a, b) => a.startedAt.localeCompare(b.startedAt));
    return { run, traces: traces.slice(-20), limited: traces.length > 20 };
  } catch {
    return { error: "Traces are unavailable. Refresh to try again." };
  }
}
