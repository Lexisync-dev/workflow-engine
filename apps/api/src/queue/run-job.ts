import type { Executors, WorkflowRuntime } from "@workflow/engine";
import { InvalidTransitionError } from "@workflow/fsm";
import { handlers } from "../workflows/playground";

const executors: Executors = {
  ...handlers,
  manual: (ctx) =>
    ctx.config.json === undefined ? { out: ctx.input } : handlers.manual(ctx),
};

export const queueName = "workflow-runs";
export const jobName = "execute";
export interface RunJob {
  runId: string;
}

function canonicalId(id: unknown) {
  if (
    typeof id !== "string" ||
    !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)
  )
    throw new Error("Expected a workflow run UUID.");
  return id.toLowerCase();
}

export function runJob(id: string) {
  const runId = canonicalId(id);
  return {
    data: { runId },
    options: {
      jobId: runId,
      attempts: 3,
      backoff: { type: "exponential", delay: 1000 },
      removeOnComplete: true,
      removeOnFail: true,
    },
  };
}

export async function processRun(
  engine: Pick<WorkflowRuntime, "execute">,
  job: { name: string; id?: string; data: RunJob },
) {
  if (
    job.name !== jobName ||
    !job.data ||
    Object.keys(job.data).length !== 1 ||
    canonicalId(job.data.runId) !== job.id
  )
    throw new Error("Invalid workflow job.");
  try {
    // execute owns the locked queued -> running transition and its audit row.
    // Never check status in a separate read or start the run twice.
    await engine.execute(job.id, executors);
  } catch (error) {
    if (
      error instanceof InvalidTransitionError &&
      error.event === "start" &&
      error.state !== "queued"
    )
      return;
    // BullMQ stores error text in Redis. Keep database details out of it.
    throw new Error("Workflow execution interrupted.");
  }
}
