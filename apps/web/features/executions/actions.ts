"use server";

import type {
  CancelWorkflowResponse,
  PlaygroundGraph,
  PlaygroundResult,
  RetryWorkflowResponse,
  RunDetail,
  RunPage,
} from "@workflow/contracts";
import { type DispatchResponse, RerunSchema } from "@workflow/contracts";
import { key, request } from "../../lib/api/client";
import { queryGrafana } from "./grafana";
export async function enqueue(versionId: string) {
  return request<DispatchResponse>(`versions/${key(versionId)}/runs`, "POST");
}
export async function retryDelivery(id: string) {
  return request<DispatchResponse>(`runs/${key(id)}/dispatch`, "POST");
}
export async function runStatus(id: string) {
  return request<PlaygroundResult>(`runs/${key(id)}`);
}

export async function listRuns(workflowId: string, before?: string) {
  return request<RunPage>(
    `workflows/${key(workflowId)}/runs${before ? `?before=${key(before)}` : ""}`,
  );
}

export async function inspectRun(workflowId: string, runId: string) {
  return request<RunDetail>(`workflows/${key(workflowId)}/runs/${key(runId)}`);
}

export async function retryFailedRun(workflowId: string, runId: string) {
  return request<RetryWorkflowResponse>(
    `workflows/${key(workflowId)}/runs/${key(runId)}/retry`,
    "POST",
  );
}

export async function cancelRun(workflowId: string, runId: string) {
  return request<CancelWorkflowResponse>(
    `workflows/${key(workflowId)}/runs/${key(runId)}/cancel`,
    "POST",
  );
}

export async function rerunWorkflow(
  workflowId: string,
  runId: string,
  text?: string,
) {
  let input: unknown;
  if (text !== undefined) {
    try {
      input = JSON.parse(text, (_, value) => {
        if (typeof value === "number" && !Number.isFinite(value))
          throw new Error();
        return value;
      });
    } catch {
      return { error: "Enter valid JSON with finite numbers." };
    }
  }
  const parsed = RerunSchema.safeParse({ input });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  return request<DispatchResponse>(
    `workflows/${key(workflowId)}/runs/${key(runId)}/rerun`,
    "POST",
    parsed.data,
  );
}
export async function executeGraph(input: PlaygroundGraph) {
  return request<PlaygroundResult>("execute", "POST", input);
}

// Recheck the caller's access and derive the query window from persisted run data.
export async function inspectTelemetry(workflowId: string, runId: string) {
  const run = await inspectRun(workflowId, runId);
  if ("error" in run) return run;
  const external =
    process.env.GRAFANA_PUBLIC_URL ||
    `http://localhost:${process.env.GRAFANA_PORT || 3002}`;
  return queryGrafana(
    run,
    process.env.GRAFANA_INTERNAL_URL || external,
    external,
  );
}
