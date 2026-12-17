import {
  attemptMachine,
  type RunEvent,
  runMachine,
  transitionAttempt,
  transitionRun,
} from "@workflow/fsm";
import type {
  AttemptRecord,
  ExecutionStore,
  RunRecord,
  RunTransaction,
} from "./persistence";
import {
  ExecutionPlan,
  type Executors,
  GraphError,
  InvalidPlan,
  type Json,
  type Outputs,
  type WorkflowNode,
} from "./plan";

export interface ExecutionOptions {
  /** Total attempts per node, including the first. Only retry idempotent handlers. */
  maxAttempts?: number;
  /** Maximum concurrent handlers per run. Defaults to sequential execution. */
  maxConcurrency?: number;
}

export type ExecutionEvent =
  | { nodeKey: string; status: "running" }
  | { nodeKey: string; status: "failed" }
  | {
      nodeKey: string;
      status: "succeeded";
      output: Outputs;
      runOutput?: Record<string, Outputs>;
    };

export function queuedRun(
  versionId: string,
  input: Json,
): Omit<RunRecord, "id"> {
  return {
    versionId,
    input,
    status: runMachine.initial,
    queuedAt: new Date(),
    startedAt: null,
    finishedAt: null,
    output: null,
    errorMessage: null,
  };
}

async function change<R extends RunRecord>(
  tx: RunTransaction<R>,
  event: RunEvent,
  metadata: Record<string, unknown> = {},
  at = new Date(),
) {
  const { run } = tx;
  const fromStatus = run.status;
  const next = transitionRun(run, event, at);
  if ((event === "cancel" || event === "fail") && run.status === "running") {
    for (const attempt of await tx.activeAttempts()) {
      Object.assign(attempt, transitionAttempt(attempt, "cancel", at));
      await tx.saveAttempt(attempt);
    }
  }
  Object.assign(run, next);
  await tx.saveRun({
    runId: run.id,
    fromStatus,
    toStatus: run.status,
    event,
    metadata,
    createdAt: at,
  });
  return run;
}

export class WorkflowRuntime<R extends RunRecord = RunRecord> {
  constructor(private readonly store: ExecutionStore<R>) {}

  enqueue(versionId: string, input: Json = null) {
    return this.store.create(queuedRun(versionId, input));
  }

  transition(
    runId: string,
    event: RunEvent,
    metadata: Record<string, unknown> = {},
    at?: Date,
  ) {
    return this.store.withRun(runId, async (tx) => {
      if (
        (event === "succeed" || event === "fail") &&
        (await tx.activeAttempts()).length
      ) {
        throw new Error("Cannot finish a run with an active attempt.");
      }
      return change(tx, event, metadata, at);
    });
  }

  cancel(runId: string, metadata: Record<string, unknown> = {}) {
    return this.transition(runId, "cancel", metadata);
  }

  async execute(
    runId: string,
    executors: Executors,
    options: ExecutionOptions = {},
  ): Promise<R> {
    const stream = runSteps(this.store, runId, executors, options);
    let next = await stream.next();
    while (!next.done) next = await stream.next();
    return next.value;
  }
}

// Runs under the same lock as the lease takeover. A failed claim cannot leave
// half the interrupted attempts closed.
async function restoreAttempts<R extends RunRecord>(
  tx: RunTransaction<R>,
  nodes: readonly WorkflowNode[],
  previous: Map<string, number>,
) {
  const { run, recovery } = tx;
  const completed = new Map<string, Outputs>();
  for (const attempt of tx.retry?.attempts ?? []) {
    if (
      attempt.status !== "succeeded" ||
      !attempt.output ||
      attempt.versionId !== run.versionId
    )
      throw new InvalidPlan("Invalid saved retry output.");
    completed.set(attempt.nodeKey, attempt.output);
  }
  if (recovery) {
    if (run.status !== "running") throw new Error("Invalid recovery claim.");
    if (recovery.exhausted)
      throw new InvalidPlan("Worker recovery limit reached.");
    const kinds = new Map(nodes.map((node) => [node.nodeKey, node.kind]));
    const at = new Date();
    for (const attempt of recovery.attempts) {
      const key = attempt.nodeKey;
      previous.set(key, Math.max(previous.get(key) ?? 0, attempt.attempt));
      if (attempt.status === "succeeded") {
        if (!attempt.output)
          throw new InvalidPlan("Missing saved node output.");
        completed.set(key, attempt.output);
      }
      if (attempt.status === "running") {
        const kind = kinds.get(key);
        if (!kind || !recovery.replayableKinds.has(kind))
          throw new InvalidPlan(
            `Interrupted node requires manual review: ${key}.`,
          );
        Object.assign(attempt, transitionAttempt(attempt, "fail", at));
        attempt.errorMessage = "Worker lease expired.";
        await tx.saveAttempt(attempt);
      }
    }
  }
  return completed;
}

// Keep the persistent stream internal. Public execution always drains it, so a
// consumer cannot abandon a database run between starting and finishing a node.
export async function* runSteps<R extends RunRecord>(
  store: Pick<ExecutionStore<R>, "withRun">,
  runId: string,
  executors: Executors | ExecutionPlan,
  { maxAttempts = 1, maxConcurrency = 1 }: ExecutionOptions = {},
): AsyncGenerator<ExecutionEvent, R> {
  if (
    !Number.isSafeInteger(maxAttempts) ||
    maxAttempts < 1 ||
    maxAttempts > 2147483647
  )
    throw new RangeError("maxAttempts must be a positive 32-bit integer.");
  if (!Number.isSafeInteger(maxConcurrency) || maxConcurrency < 1)
    throw new RangeError("maxConcurrency must be a positive safe integer.");
  const previous = new Map<string, number>();
  const claimed = await store.withRun(
    runId,
    async (tx) => {
      const { run, recovery } = tx;
      if (!recovery)
        await change(
          tx,
          "start",
          tx.retry ? { retryNode: tx.retry.nodeKey } : {},
        );
      try {
        const nodes =
          executors instanceof ExecutionPlan ? [] : await tx.nodes();
        const completed = await restoreAttempts(tx, nodes, previous);
        const plan =
          executors instanceof ExecutionPlan
            ? executors
            : new ExecutionPlan(nodes, executors);
        return {
          schedule: plan.schedule(
            runId,
            run.input as Json,
            completed,
            recovery ? undefined : tx.retry?.nodeKey,
          ),
          run,
        };
      } catch (error) {
        if (!(error instanceof InvalidPlan || error instanceof GraphError))
          throw error;
        run.errorMessage = error.message;
        return { schedule: null, run: await change(tx, "fail") };
      }
    },
    "claim",
  );
  if (!claimed.schedule) return claimed.run;
  const { schedule } = claimed;
  const lastAttempt = (key: string) => (previous.get(key) ?? 0) + maxAttempts;
  type Step = NonNullable<ReturnType<typeof schedule.next>>;
  type Completion = { step: Step; attempt: AttemptRecord; output?: Outputs };
  // Only handlers overlap. One consumer serializes all routing and store writes.
  const completed: Completion[] = [];
  let wake: (() => void) | undefined;
  let active = 0;
  let exhausted = false;
  let retry: { step: Step; number: number } | undefined;
  while (true) {
    while (!exhausted && active < maxConcurrency) {
      const step: Step | undefined = retry?.step ?? schedule.next();
      if (!step) break;
      const attemptNo: number =
        retry?.number ?? (previous.get(step.nodeKey) ?? 0) + 1;
      retry = undefined;
      const { nodeKey } = step;
      const started = await store.withRun(runId, async (tx) => {
        const { run } = tx;
        if (run.status !== "running") return { run, attempt: null };
        const attempt: AttemptRecord = {
          runId,
          versionId: run.versionId,
          nodeKey,
          attempt: attemptNo,
          status: attemptMachine.initial,
          startedAt: new Date(),
          finishedAt: null,
          output: null,
          errorMessage: null,
        };
        await tx.saveAttempt(attempt);
        return { run, attempt };
      });
      const { attempt } = started;
      if (!attempt) return started.run;
      yield { nodeKey, status: "running" };
      active++;
      step.invoke(attemptNo).then((output) => {
        // A failure may settle while earlier completions are still being saved.
        if (!output && attemptNo === lastAttempt(nodeKey)) exhausted = true;
        completed.push({ step, attempt, output });
        wake?.();
      });
    }

    if (!active) throw new Error("Execution ended without a terminal state.");
    if (!completed.length)
      await new Promise<void>((resolve) => {
        wake = resolve;
      });
    wake = undefined;
    const { step, attempt, output } = completed.shift() as Completion;
    active--;
    const { nodeKey } = step;
    const runOutput = output && step.complete(output);
    const run = await store.withRun(runId, async (tx) => {
      const { run } = tx;
      if (run.status !== "running") return run;
      const at = new Date();
      Object.assign(
        attempt,
        transitionAttempt(attempt, output ? "succeed" : "fail", at),
      );
      attempt.output = output ? structuredClone(output) : null;
      attempt.errorMessage = output ? null : "Node execution failed.";
      await tx.saveAttempt(attempt);
      if (!output && attempt.attempt === lastAttempt(nodeKey)) {
        run.errorMessage = `Node execution failed at ${nodeKey}.`;
        return change(tx, "fail", { nodeKey }, at);
      }
      if (runOutput) {
        run.output = runOutput;
        return change(tx, "succeed", {}, at);
      }
      return run;
    });
    if (run.status === "cancelled") return run;
    if (output)
      yield {
        nodeKey,
        status: "succeeded",
        output: structuredClone(output),
        runOutput,
      };
    else {
      yield { nodeKey, status: "failed" };
      retry = { step, number: attempt.attempt + 1 };
    }
    if (runMachine.isTerminal(run.status)) return run;
  }
}
