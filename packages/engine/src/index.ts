import type { RunRecord, RunTransaction } from "./persistence";
import {
  ExecutionPlan,
  type Executors,
  type Json,
  type WorkflowNode,
} from "./plan";
import { type ExecutionOptions, queuedRun, runSteps } from "./runtime";

export type {
  AttemptRecord,
  ExecutionStore,
  RunChange,
  RunRecord,
  RunTransaction,
} from "./persistence";
export {
  type Executors,
  GraphError,
  InvalidPlan,
  type Json,
  type NodeContext,
  type NodeExecutor,
  type Outputs,
  type WorkflowNode,
} from "./plan";
export {
  type ExecutionEvent,
  type ExecutionOptions,
  WorkflowRuntime,
} from "./runtime";

// Reuse a validated plan with a private, ephemeral transaction per invocation.
export class WorkflowEngine {
  private readonly plan: ExecutionPlan;
  constructor(nodes: readonly WorkflowNode[], executors: Executors) {
    this.plan = new ExecutionPlan(nodes, executors);
  }
  execute(runId: string, input: Json = null, options: ExecutionOptions = {}) {
    const run = { id: runId, ...queuedRun("local", input) };
    const tx: RunTransaction<RunRecord> = {
      run,
      nodes: async () => [],
      saveRun: async () => {},
      saveAttempt: async () => {},
      activeAttempts: async () => [],
    };
    return runSteps<RunRecord>(
      { withRun: (_, work) => work(tx) },
      runId,
      this.plan,
      options,
    );
  }
}
