import type { WorkerLease, WorkflowRunEntity } from "@workflow/database";
import type { Executors } from "@workflow/engine";
import { createLogger } from "@workflow/logger";
import {
  executeHttpRequest,
  executeLoop,
  replayableKinds,
  waitUntil,
} from "@workflow/nodes";
import type { Repository } from "typeorm";
import { heartbeat } from "./heartbeat";
import { leasedHttpRequest } from "./http-request";
import { loopJournal } from "./loop-journal";
import { WorkflowOrchestrator } from "./orchestrator";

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
  const runtime = new WorkflowOrchestrator(runs, lease);
  let renewing: Promise<void> | undefined;
  const timer = setInterval(() => {
    renewing ??= heartbeat(runs, id, lease)
      .catch(() =>
        createLogger("lease").error("heartbeat.failed", { runId: id }),
      )
      .finally(() => {
        renewing = undefined;
      });
  }, lease.durationMs / 3);
  try {
    const leased = { ...handlers };
    if (handlers.httpRequest === executeHttpRequest)
      leased.httpRequest = leasedHttpRequest(runs, lease.token);
    if (handlers.loopOverItems === executeLoop)
      leased.loopOverItems = (ctx) =>
        executeLoop(ctx, loopJournal(runs, lease.token, ctx));
    return await runtime.execute(id, leased, {
      suspendUntil: (node, now) =>
        node.kind === "wait" ? waitUntil(node.config, now) : undefined,
    });
  } finally {
    clearInterval(timer);
    await renewing;
  }
}
