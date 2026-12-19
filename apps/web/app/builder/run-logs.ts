import type { RunDetail, RunSummary } from "@workflow/contracts";
import { isLocal } from "../../lib/environment";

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
  const path = "/loki/api/v1/query_range";
  const direct = process.env.LOKI_URL;
  if (!direct && !isLocal()) throw Error("Logs unavailable");
  const url = direct
    ? new URL(path, direct)
    : new URL(
        `http://127.0.0.1:${process.env.GRAFANA_PORT || 3002}/api/datasources/proxy/uid/workflow-loki${path}`,
      );
  const end = run.finishedAt ? Date.parse(run.finishedAt) : Date.now();
  url.search = new URLSearchParams({
    query: `{service_name=~"workflow-api|workflow-worker"} |= "${run.id}" | json runId="runId" | runId="${run.id}"`,
    start: String(Math.floor(Date.parse(run.queuedAt) / 1000) - 60),
    end: String(Math.ceil(end / 1000) + 60),
    direction: "backward",
    limit: "201",
  }).toString();
  const response = await fetch(url, {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw Error("Logs unavailable");
  const { data } = (await response.json()) as Streams;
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
  const {
    id,
    versionNo,
    status,
    queuedAt,
    startedAt,
    finishedAt,
    retryOf,
    retryNode,
    rerunOf,
  } = detail;
  const run = {
    id,
    versionNo,
    status,
    queuedAt,
    startedAt,
    finishedAt,
    retryOf,
    retryNode,
    rerunOf,
  };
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
