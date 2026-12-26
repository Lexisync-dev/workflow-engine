import type { RunSummary } from "@workflow/contracts";
import { isLocal } from "../../../lib/environment";

// Explicitly project the run so diagnostics never serialize the input or node outputs.
export function runSummary(detail: RunSummary): RunSummary {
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
  return {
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
}

export async function queryTelemetry<T>(
  source: "loki" | "tempo",
  run: RunSummary,
  params: Record<string, string>,
): Promise<T> {
  const path = source === "loki" ? "/loki/api/v1/query_range" : "/api/search";
  const direct =
    source === "loki" ? process.env.LOKI_URL : process.env.TEMPO_URL;
  if (!direct && !isLocal()) throw Error("Telemetry unavailable");
  const url = direct
    ? new URL(path, direct)
    : new URL(
        `http://127.0.0.1:${process.env.GRAFANA_PORT || 3002}/api/datasources/proxy/uid/workflow-${source}${path}`,
      );
  const end = run.finishedAt ? Date.parse(run.finishedAt) : Date.now();
  url.search = new URLSearchParams({
    ...params,
    start: String(Math.floor(Date.parse(run.queuedAt) / 1000) - 60),
    end: String(Math.ceil(end / 1000) + 60),
  }).toString();
  const response = await fetch(url, {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw Error("Telemetry unavailable");
  return (await response.json()) as T;
}
