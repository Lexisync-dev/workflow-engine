import { createLogger } from "@workflow/logger";
import type { Runs } from "@workflow/orchestrator";
import { createProducer, jobName, runJob } from "@workflow/queue";
export const scanMs = 10000;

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
export function startScanner(runs: Runs) {
  let scan: Promise<void> | undefined;
  const sweep = () => {
    scan ??= recoverExpired(runs)
      .catch(() => createLogger("recovery").error("recovery.scan_failed"))
      .finally(() => {
        scan = undefined;
      });
  };
  const timer = setInterval(sweep, scanMs);
  sweep();
  return () => {
    clearInterval(timer);
    return scan;
  };
}
