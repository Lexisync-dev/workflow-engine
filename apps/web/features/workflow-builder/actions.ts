"use server";

import type {
  CancelWorkflowResponse,
  Delivery,
  DispatchResponse,
  ErrorTriggerStatus,
  ExecutionFilters,
  HttpTarget,
  PlaygroundDraft,
  PlaygroundEntry,
  PlaygroundGraph,
  PlaygroundResult,
  PlaygroundVersion,
  RunAnalytics,
  RunDetail,
  RunPage,
  SavedPlayground,
  ScheduleAction,
  ScheduleStatus,
  TemplateEntry,
  TriggerAction,
  WebhookAction,
  WebhookStatus,
  WorkflowHistory,
  WorkflowOrganization,
  WorkspaceRunPage,
} from "@workflow/contracts";
import { request } from "../../lib/api/client";
import { rerunRequest } from "./execution-panel/rerun-input";
import { readRunLogs } from "./execution-panel/run-logs";
import { measureRun } from "./execution-panel/run-metrics";
import { readRunTraces } from "./execution-panel/run-traces";

// Server actions receive untrusted arguments. Keep the endpoint and method fixed
// per action, and never interpolate an arbitrary path supplied by the browser.
function id(value: string) {
  if (
    typeof value !== "string" ||
    !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value)
  )
    throw new Error("Invalid workflow identifier.");
  return value;
}

export async function listWorkflows() {
  return request<PlaygroundEntry[]>("workflows");
}
export async function loadWorkflow(workflowId: string) {
  return request<SavedPlayground>(`workflows/${id(workflowId)}`);
}
export async function saveWorkflow(
  draft: PlaygroundDraft,
  current?: { id: string; revision: number },
) {
  return current
    ? request<PlaygroundVersion>(`workflows/${id(current.id)}`, "PUT", {
        ...draft,
        revision: current.revision,
      })
    : request<PlaygroundVersion>("workflows", "POST", draft);
}
export async function publishWorkflow(workflowId: string, revision: number) {
  return request<PlaygroundVersion>(
    `workflows/${id(workflowId)}/publish`,
    "POST",
    { revision },
  );
}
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

export async function listHttpTargets() {
  return request<{ targets: HttpTarget[] }>("http-targets");
}

export async function webhookStatus(workflowId: string) {
  return request<WebhookStatus>(`workflows/${id(workflowId)}/webhook`);
}
export async function changeWebhook(workflowId: string, body: WebhookAction) {
  return request<WebhookStatus>(
    `workflows/${id(workflowId)}/webhook`,
    "POST",
    body,
  );
}

export async function scheduleStatus(workflowId: string) {
  return request<ScheduleStatus>(`workflows/${id(workflowId)}/schedule`);
}
export async function changeSchedule(workflowId: string, body: ScheduleAction) {
  return request<ScheduleStatus>(
    `workflows/${id(workflowId)}/schedule`,
    "POST",
    body,
  );
}

export async function errorTriggerStatus(workflowId: string) {
  return request<ErrorTriggerStatus>(
    `workflows/${id(workflowId)}/error-trigger`,
  );
}
export async function changeErrorTrigger(
  workflowId: string,
  body: TriggerAction,
) {
  return request<ErrorTriggerStatus>(
    `workflows/${id(workflowId)}/error-trigger`,
    "POST",
    body,
  );
}

export async function versionHistory(workflowId: string) {
  return request<WorkflowHistory>(`workflows/${id(workflowId)}/versions`);
}
export async function versionSnapshot(workflowId: string, versionId: string) {
  return request<SavedPlayground>(
    `workflows/${id(workflowId)}/versions/${id(versionId)}`,
  );
}

export async function manageWorkflow(
  workflowId: string,
  revision: number,
  name: string,
  action: "Rename" | "Duplicate",
) {
  if (action === "Rename")
    return request<PlaygroundVersion>(
      `workflows/${id(workflowId)}/name`,
      "PUT",
      { revision, name },
    );
  if (action !== "Duplicate") throw Error("Unknown workflow action");
  const original = await loadWorkflow(workflowId);
  if ("error" in original) return original;
  if (original.revision !== revision)
    return { error: "Workflow changed. Refresh before duplicating." };
  const { nodes, edges, annotations } = original;
  return saveWorkflow({ name, nodes, edges, annotations });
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

export async function organizeWorkflow(
  workflowId: string,
  body: WorkflowOrganization,
) {
  return request<WorkflowOrganization>(
    `workflows/${id(workflowId)}/organization`,
    "PUT",
    body,
  );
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
export async function deliveries(workflow: string) {
  return request<Delivery[]>(`workflows/${id(workflow)}/deliveries`);
}
export async function analytics(from: string, until: string) {
  return request<RunAnalytics>(
    `analytics?${new URLSearchParams({ from, until })}`,
  );
}
export async function listTemplates() {
  return request<TemplateEntry[]>("templates");
}
export async function templateSnapshot(key: string) {
  return request<{ format: string; draft: PlaygroundDraft }>(
    `templates/${id(key)}`,
  );
}
export async function removeTemplate(key: string) {
  return request<{ id: string }>(`templates/${id(key)}/remove`, "POST");
}
export async function createTemplate(
  key: string,
  revision: number,
  name: string,
  category: string,
) {
  return request<{ id: string }>(`workflows/${id(key)}/templates`, "POST", {
    revision,
    name,
    category,
  });
}
export async function dependencies() {
  return request<import("@workflow/contracts").Dependency[]>("dependencies");
}
