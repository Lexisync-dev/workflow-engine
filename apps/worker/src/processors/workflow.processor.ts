import type { WorkflowRuntime } from "@workflow/engine";
import { observe } from "@workflow/observability";
import { executors, isDuplicateDelivery } from "@workflow/orchestrator";
import { type RunJob, validateJob } from "@workflow/queue";

export async function processRun(
  engine: Pick<WorkflowRuntime, "execute">,
  job: {
    name: string;
    id?: string;
    data: RunJob;
    opts?: { telemetry?: { metadata?: string } };
  },
) {
  const runId = validateJob(job);
  await observe(
    "queue.consume",
    { runId },
    async () => {
      try {
        await engine.execute(runId, executors);
        return "succeeded" as const;
      } catch (error) {
        if (isDuplicateDelivery(error)) return "duplicate" as const;
        throw new Error("Workflow execution interrupted.");
      }
    },
    { outcome: (status) => status, parent: job.opts?.telemetry?.metadata },
  );
}
