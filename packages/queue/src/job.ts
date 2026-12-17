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

export function runJob(id: string, recovery?: number) {
  const runId = canonicalId(id);
  return {
    data: { runId },
    options: {
      jobId: recovery === undefined ? runId : `${runId}-recover-${recovery}`,
      attempts: 3,
      backoff: { type: "exponential", delay: 1000 },
      removeOnComplete: true,
      removeOnFail: true,
    },
  };
}

export function validateJob(job: { name: string; id?: string; data: RunJob }) {
  if (
    job.name !== jobName ||
    !job.data ||
    Object.keys(job.data).length !== 1 ||
    typeof job.id !== "string"
  )
    throw new Error("Invalid workflow job.");
  const runId = canonicalId(job.data.runId);
  if (
    job.id !== runId &&
    !(
      job.id.startsWith(runId) &&
      /^-recover-\d+$/.test(job.id.slice(runId.length))
    )
  )
    throw new Error("Invalid workflow job.");
  return runId;
}
