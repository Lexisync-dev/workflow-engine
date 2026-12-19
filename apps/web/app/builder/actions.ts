"use server";

import type {
  ApiError,
  CancelWorkflowResponse,
  DispatchResponse,
  PlaygroundDraft,
  PlaygroundEntry,
  PlaygroundGraph,
  PlaygroundResult,
  PlaygroundVersion,
  RunDetail,
  RunPage,
  SavedPlayground,
} from "@workflow/contracts";
import { headers } from "next/headers";
import { authorization } from "../../lib/api/authorization";
import { rerunRequest } from "./rerun-input";
import { readRunLogs } from "./run-logs";
import { measureRun } from "./run-metrics";
import { readRunTraces } from "./run-traces";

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

async function request<T>(
  path: string,
  method: "GET" | "POST" | "PUT" = "GET",
  body?: unknown,
): Promise<T | ApiError> {
  const token = authorization((await headers()).get("authorization"));
  try {
    const response = await fetch(
      new URL(
        `/playground/${path}`,
        process.env.API_URL ?? "http://127.0.0.1:3001",
      ),
      {
        method,
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: token } : {}),
        },
        body: JSON.stringify(body),
      },
    );
    if (response.ok) return await response.json();
    if (response.status >= 400 && response.status < 500) {
      const { message } = await response.json();
      if (typeof message === "string") return { error: message };
    }
  } catch {
    // A lost mutation response does not mean the transaction was rolled back.
  }
  return {
    error:
      method === "GET"
        ? "Could not load workflow data. Check the API connection."
        : "Could not confirm the operation. Reopen the workflow before trying again.",
  };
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
