import type { WorkerLease } from "@workflow/database";
import type { Runs } from "./lease";
export async function heartbeat(runs: Runs, id: string, lease: WorkerLease) {
  await runs.query(
    `UPDATE workflow_runs
 SET lease_until=clock_timestamp()+($3::integer * interval '1 millisecond')
 WHERE id=$1 AND worker_token=$2 AND status='running' AND lease_until>clock_timestamp()`,
    [id, lease.token, lease.durationMs],
  );
}
