import { type Executors, WorkflowRuntime } from "@workflow/engine";
import type { Repository } from "typeorm";
import type { WorkflowRunEntity } from "../workflows/run.entity";
import {
  TypeOrmExecutionStore,
  type WorkerLease,
} from "../workflows/typeorm-execution-store";
import { createProducer } from "./producer";
import { jobName, runJob } from "./run-job";

type Runs = Repository<WorkflowRunEntity>;
const leaseMs = 30000;
export const scanMs = 10000;

// Only these local, side-effect-free handlers can be restarted after an
// ambiguous outcome. Registering a new handler does not opt it into replay.
export function freshLease(): WorkerLease {
  return {
    token: crypto.randomUUID(),
    durationMs: leaseMs,
    maxRecoveries: 3,
    replayableKinds: new Set([
      "manual",
      "math",
      "set",
      "condition",
      "merge",
      "output",
    ]),
  };
}

export async function heartbeat(runs: Runs, id: string, lease: WorkerLease) {
  await runs.query(
    `UPDATE workflow_runs
 SET lease_until=clock_timestamp()+($3::integer * interval '1 millisecond')
 WHERE id=$1 AND worker_token=$2 AND status='running' AND lease_until>clock_timestamp()`,
    [id, lease.token, lease.durationMs],
  );
}

export async function executeLeased(
  runs: Runs,
  id: string,
  handlers: Executors,
) {
  const lease = freshLease();
  const runtime = new WorkflowRuntime(new TypeOrmExecutionStore(runs, lease));
  let renewing: Promise<void> | undefined;
  const timer = setInterval(() => {
    renewing ??= heartbeat(runs, id, lease)
      .catch(() => console.error("Run heartbeat failed."))
      .finally(() => {
        renewing = undefined;
      });
  }, lease.durationMs / 3);
  try {
    return await runtime.execute(id, handlers);
  } finally {
    clearInterval(timer);
    await renewing;
  }
}

// A distinct ID per lease generation lets recovery proceed even if the old
// BullMQ job is still active. PostgreSQL arbitrates simultaneous deliveries.
export async function recoverExpired(runs: Runs, queueName?: string) {
  const rows: { id: string; recovery_count: number }[] = await runs.query(`
 SELECT id,recovery_count FROM workflow_runs
 WHERE status='running' AND lease_until<=statement_timestamp()
 ORDER BY lease_until,id LIMIT 100`);
  if (!rows.length) return;
  const queue = createProducer(queueName);
  try {
    await queue.addBulk(
      rows.map((row) => {
        const { data, options } = runJob(row.id, row.recovery_count);
        return { name: jobName, data, opts: options };
      }),
    );
  } finally {
    await queue.close();
  }
}
