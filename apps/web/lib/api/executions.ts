"use server";

import type {
  CancelWorkflowResponse,
  DispatchResponse,
  ExecutionFilters,
  PlaygroundGraph,
  PlaygroundResult,
  RunAnalytics,
  RunDetail,
  RunPage,
  WorkspaceRunPage,
} from "@workflow/contracts";
import { rerunRequest } from "../executions/rerun-input";
import { readRunLogs } from "../executions/run-logs";
import { measureRun } from "../executions/run-metrics";
import { readRunTraces } from "../executions/run-traces";
import { request } from "./client";

import { id } from "./id";
export async function executeWorkflow(versionId: string) {
  return request<DispatchResponse>(`versions/${id(versionId)}/runs`, "POST");
}
export async function runResult(runId: string) {
  return request<PlaygroundResult>(`runs/${id(runId)}`);
}
export async function retryDelivery(runId: string) {
  return request<DispatchResponse>(`runs/${id(runId)}/dispatch`, "POST");
}
export async function testWorkflow(graph: PlaygroundGraph) {
  return request<PlaygroundResult>("execute", "POST", graph);
}

export async function runHistory(workflowId: string, before?: string) {
  const cursor = before === undefined ? "" : `?before=${id(before)}`;
  return request<RunPage>(`workflows/${id(workflowId)}/runs${cursor}`);
}

export async function inspectRun(workflowId: string, runId: string) {
  return request<RunDetail>(`workflows/${id(workflowId)}/runs/${id(runId)}`);
}

export async function retryFailedRun(workflowId: string, runId: string) {
  return request<DispatchResponse>(
    `workflows/${id(workflowId)}/runs/${id(runId)}/retry`,
    "POST",
  );
}

export async function cancelRun(workflowId: string, runId: string) {
  return request<CancelWorkflowResponse>(
    `workflows/${id(workflowId)}/runs/${id(runId)}/cancel`,
    "POST",
  );
}

export async function rerunWorkflow(
  workflowId: string,
  runId: string,
  inputText?: string,
) {
  const path = `workflows/${id(workflowId)}/runs/${id(runId)}/rerun`;
  const body = rerunRequest(inputText);
  if ("error" in body) return body;
  return request<DispatchResponse>(path, "POST", body);
}

async function checkedRun(workflowId: string, runId: string) {
  const run = await inspectRun(workflowId, runId);
  if ("error" in run) return run;
  if (run.id !== runId) return { error: "Run not found." };
  return run;
}

export async function runLogs(workflowId: string, runId: string) {
  const run = await checkedRun(workflowId, runId);
  return "error" in run ? run : readRunLogs(run);
}

export async function runTraces(workflowId: string, runId: string) {
  const run = await checkedRun(workflowId, runId);
  return "error" in run ? run : readRunTraces(run);
}

export async function runMetrics(workflowId: string, runId: string) {
  const run = await checkedRun(workflowId, runId);
  return "error" in run ? run : measureRun(run);
}

export async function workspaceRuns({
  workflowId,
  status,
  before,
  from,
  until,
}: ExecutionFilters) {
  const query = new URLSearchParams();
  if (workflowId) query.set("workflowId", id(workflowId));
  if (before) query.set("before", id(before));
  if (status) query.set("status", status);
  if (from) query.set("from", from);
  if (until) query.set("until", until);
  return request<WorkspaceRunPage>(`runs?${query}`);
}

export async function debugWorkflow(
  versionId: string,
  breakpoints: string[],
  policy?: { field?: string; equals?: string; onFailure?: boolean },
) {
  return request<DispatchResponse>(`versions/${id(versionId)}/debug`, "POST", {
    breakpoints,
    ...policy,
  });
}
export async function releaseBreakpoint(
  runId: string,
  nodeKey: string,
  step = false,
  failure = false,
) {
  return request<{ runId: string }>(`runs/${id(runId)}/continue`, "POST", {
    nodeKey,
    step,
    failure,
  });
}
export async function analytics(from: string, until: string) {
  return request<RunAnalytics>(
    `analytics?${new URLSearchParams({ from, until })}`,
  );
}
