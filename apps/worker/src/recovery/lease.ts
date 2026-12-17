import type { WorkflowRunEntity } from "@workflow/database";
import { TypeOrmExecutionStore, type WorkerLease } from "@workflow/database";
import { type Executors, WorkflowRuntime } from "@workflow/engine";
import { replayableKinds } from "@workflow/nodes";
import type { Repository } from "typeorm";
import { heartbeat } from "./heartbeat";

export type Runs = Repository<WorkflowRunEntity>;
const leaseMs = 30000;
// Only these local, side-effect-free handlers can be restarted after an
// ambiguous outcome. Registering a new handler does not opt it into replay.
export function freshLease(): WorkerLease {
  return {
    token: crypto.randomUUID(),
    durationMs: leaseMs,
    maxRecoveries: 3,
    replayableKinds: new Set(replayableKinds),
  };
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
