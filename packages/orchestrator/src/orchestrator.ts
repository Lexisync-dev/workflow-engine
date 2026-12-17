import { executionConfig } from "@workflow/config";
import {
  TypeOrmExecutionStore,
  type WorkerLease,
  type WorkflowRunEntity,
} from "@workflow/database";
import {
  type ExecutionOptions,
  type Executors,
  type NodeExecutor,
  WorkflowRuntime,
} from "@workflow/engine";
import type { Runs } from "./lease";

// A single budget covers every node in this delivery, including node retries.
function bounded(handler: NodeExecutor, deadline: number): NodeExecutor {
  return async (context) => {
    const remaining = deadline - performance.now();
    if (remaining <= 0) throw new Error("Run timed out");
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error("Run timed out"));
        }, remaining);
      });
      const result = await Promise.race([
        handler({ ...context, signal: controller.signal }),
        timeout,
      ]);
      if (performance.now() >= deadline) throw new Error("Run timed out");
      return result;
    } finally {
      clearTimeout(timer);
    }
  };
}

export class WorkflowOrchestrator extends WorkflowRuntime<WorkflowRunEntity> {
  constructor(runs: Runs, lease?: WorkerLease) {
    super(new TypeOrmExecutionStore(runs, lease));
  }
  override execute(
    id: string,
    handlers: Executors,
    options: ExecutionOptions = {},
  ) {
    const deadline = performance.now() + executionConfig().timeoutMs;
    const guarded = Object.fromEntries(
      Object.entries(handlers).map(([kind, handler]) => [
        kind,
        bounded(handler, deadline),
      ]),
    );
    return super.execute(id, guarded, options);
  }
}
