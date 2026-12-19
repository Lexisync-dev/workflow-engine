import type { RunDetail, RunSummary } from "@workflow/contracts";
import { queryTelemetry, runSummary } from "./telemetry";

type Entry = {
  time: string;
  level: string;
  event: string;
  source: string;
  status?: string;
  durationMs?: number;
  attempt?: number;
  node?: string;
};
export type LogPage = {
  run: RunSummary;
  entries: (Entry & { key: string })[];
  fallback: "empty" | "unavailable" | null;
  limited: boolean;
};

type Streams = { data: { result: { values: [string, string][] }[] } };

function field(value: unknown) {
  return typeof value === "string" && /^[\w.-]{1,100}$/.test(value)
    ? value
    : undefined;
}

// Never return raw lines, payloads, trace context or arbitrary logger fields.
function parse(line: string, id: string): Entry[] {
  try {
    const row = JSON.parse(line);
    const event = field(row.event);
    if (
      row.runId !== id ||
      !event ||
      typeof row.timestamp !== "string" ||
      !Number.isFinite(Date.parse(row.timestamp)) ||
      !["workflow-api", "workflow-worker"].includes(row.service) ||
      !["debug", "info", "warn", "error"].includes(row.level)
    )
      return [];
    return [
      {
        time: new Date(row.timestamp).toISOString(),
        level: row.level,
        event,
        source: row.service,
        status: field(row.status),
        node: field(row.nodeKind),
        durationMs: Number.isFinite(row.durationMs)
          ? row.durationMs
          : undefined,
        attempt: Number.isInteger(row.attempt) ? row.attempt : undefined,
      },
    ];
  } catch {
    return [];
  }
}

async function query(run: RunSummary) {
  const { data } = await queryTelemetry<Streams>("loki", run, {
    query: `{service_name=~"workflow-api|workflow-worker"} |= "${run.id}" | json runId="runId" | runId="${run.id}"`,
    direction: "backward",
    limit: "201",
  });
  return data.result.flatMap((stream) =>
    stream.values.flatMap(([, line]) => parse(line, run.id)),
  );
}

function timeline(run: RunDetail) {
  const entries: Entry[] = [];
  function add(
    time: string | null,
    event: string,
    status: string,
    node?: string,
    attempt?: number,
  ) {
    if (time)
      entries.push({
        time,
        event,
        status,
        node,
        attempt,
        source: "History",
        level:
          status === "failed" || status === "interrupted" ? "error" : "info",
      });
  }
  add(run.queuedAt, "Run queued", "queued");
  add(run.startedAt, "Run started", "running");
  for (const node of run.nodes)
    for (const attempt of node.attempts) {
      add(
        attempt.startedAt,
        "Node started",
        "running",
        node.label || node.kind,
        attempt.attempt,
      );
      add(
        attempt.finishedAt,
        "Node finished",
        attempt.status,
        node.label || node.kind,
        attempt.attempt,
      );
    }
  add(run.finishedAt, "Run finished", run.status);
  return entries;
}

export async function readRunLogs(detail: RunDetail): Promise<LogPage> {
  const run = runSummary(detail);
  const logs = await query(run).catch(() => null);
  const entries = logs?.length ? logs : timeline(detail);
  entries.sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
  return {
    run,
    entries: entries.slice(-200).map((entry, i) => ({
      ...entry,
      key: `${entry.time}-${entry.event}-${i}`,
    })),
    limited: entries.length > 200,
    fallback: logs === null ? "unavailable" : logs.length ? null : "empty",
  };
}
