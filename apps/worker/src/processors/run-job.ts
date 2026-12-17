import type { Executors, WorkflowRuntime } from "@workflow/engine";
import { InvalidTransitionError } from "@workflow/fsm";
import { handlers } from "@workflow/nodes";

const executors: Executors = {
  ...handlers,
  manual: (ctx) =>
    ctx.config.json === undefined ? { out: ctx.input } : handlers.manual(ctx),
};

import { type RunJob, validateJob } from "@workflow/queue";
export async function processRun(
  engine: Pick<WorkflowRuntime, "execute">,
  job: { name: string; id?: string; data: RunJob },
) {
  const runId = validateJob(job);
  try {
    // Only the locked PostgreSQL claim can authorize a start or a takeover.
    await engine.execute(runId, executors);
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
