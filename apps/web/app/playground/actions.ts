"use server";

import type {
  PlaygroundDraft,
  PlaygroundEntry,
  PlaygroundResult,
  PlaygroundVersion,
  RunDetail,
  RunPage,
  SavedPlayground,
} from "@workflow/contracts";
import { type DispatchResponse, RerunSchema } from "@workflow/contracts";

async function request<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T | { error: string }> {
  try {
    const response = await fetch(
      new URL(
        `/playground/${path}`,
        process.env.API_URL ?? "http://127.0.0.1:3001",
      ),
      {
        method,
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10000),
      },
    );
    if (response.ok) return await response.json();
    if ([400, 404, 409, 413, 503].includes(response.status))
      return { error: String((await response.json()).message) };
  } catch {}
  return {
    error:
      "Could not reach the playground API. Check the connection and reopen the workflow to verify its status.",
  };
}

function key(id: string) {
  return typeof id === "string" && /^[a-f0-9-]{36}$/i.test(id) ? id : "invalid";
}
export async function library() {
  return request<PlaygroundEntry[]>("workflows");
}
export async function openWorkflow(id: string) {
  return request<SavedPlayground>(`workflows/${key(id)}`);
}
export async function saveDraft(
  draft: PlaygroundDraft,
  current: PlaygroundVersion | null,
) {
  return current
    ? request<PlaygroundVersion>(`workflows/${key(current.id)}`, "PUT", {
        ...draft,
        revision: current.revision,
      })
    : request<PlaygroundVersion>("workflows", "POST", draft);
}
export async function publishDraft(current: PlaygroundVersion) {
  return request<PlaygroundVersion>(
    `workflows/${key(current.id)}/publish`,
    "POST",
    { revision: current.revision },
  );
}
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
  return request<DispatchResponse>(
    `workflows/${key(workflowId)}/runs/${key(runId)}/retry`,
    "POST",
  );
}

export async function cancelRun(workflowId: string, runId: string) {
  return request<{ runId: string; status: "cancelled" }>(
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
