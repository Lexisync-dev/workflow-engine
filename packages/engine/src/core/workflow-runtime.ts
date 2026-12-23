import { readPolicy, WorkflowStop } from "@workflow/errors";
import {
  attemptMachine,
  type RunEvent,
  runMachine,
  transitionAttempt,
  transitionRun,
} from "@workflow/fsm";
import type { ExecutionStore } from "../interfaces/execution-store";
import type {
  AttemptRecord,
  RunRecord,
  RunTransaction,
} from "../interfaces/run-transaction";
import {
  ExecutionPlan,
  type Executors,
  GraphError,
  InvalidPlan,
  type Json,
  type Outputs,
  type WorkflowNode,
} from "../planning/execution-plan";
import { restoreAttempts } from "../recovery/restore-attempts";

export interface ExecutionOptions {
  /** Resolve a durable deadline before opening a node attempt. */
  suspendUntil?: (node: WorkflowNode, now: Date) => Date | undefined;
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

  enqueue(
    versionId: string,
    input: Json = null,
    breakpoints?: string[],
    debugPolicy?: { field?: string; equals?: string; onFailure?: boolean },
  ) {
    return this.store.create({
      ...queuedRun(versionId, input),
      ...(debugPolicy ? { debugPolicy } : {}),
      ...(breakpoints?.length ? { breakpoints } : {}),
    });
  }

  transition(
    runId: string,
    event: RunEvent,
    metadata: Record<string, unknown> = {},
    at?: Date,
  ) {
    return this.store.withRun(runId, async (tx) => {
      if (event === "suspend" || event === "resume")
        throw new Error("Wait transitions require an execution claim.");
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

// Keep the persistent stream internal. Public execution always drains it, so a
// consumer cannot abandon a database run between starting and finishing a node.
export async function* runSteps<R extends RunRecord>(
  store: Pick<ExecutionStore<R>, "withRun">,
  runId: string,
  executors: Executors | ExecutionPlan,
  { maxAttempts = 1, maxConcurrency = 1, suspendUntil }: ExecutionOptions = {},
): AsyncGenerator<ExecutionEvent, R> {
  if (
    !Number.isSafeInteger(maxAttempts) ||
    maxAttempts < 1 ||
    maxAttempts > 2147483647
  )
    throw new RangeError("maxAttempts must be a positive 32-bit integer.");
  if (!Number.isSafeInteger(maxConcurrency) || maxConcurrency < 1)
    throw new RangeError("maxConcurrency must be a positive safe integer.");
  if (suspendUntil && maxConcurrency !== 1)
    throw new RangeError("Durable suspension requires sequential execution.");
  const previous = new Map<string, number>();
  const claimed = await store.withRun(
    runId,
    async (tx) => {
      const { run, recovery } = tx;
      if (tx.resuming)
        await change(tx, "resume", { nodeKey: run.waitNode }, tx.lockedAt);
      else if (!recovery)
        await change(
          tx,
          "start",
          tx.retry ? { retryNode: tx.retry.nodeKey } : {},
        );
      if (run.debugPolicy?.failed) {
        const { nodeKey, message, code } = run.debugPolicy.failed;
        run.errorMessage = message;
        return {
          schedule: null,
          run: await change(tx, "fail", code ? { nodeKey, code } : { nodeKey }),
        };
      }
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
            run.waitNode && !completed.has(run.waitNode)
              ? run.waitNode
              : recovery
                ? undefined
                : tx.retry?.nodeKey,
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
  type Completion = {
    step: Step;
    attempt: AttemptRecord;
    output?: Outputs;
    message?: string;
    retryMs?: number;
    code?: string;
  };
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
        // Keep the resumed key until completion so a lease takeover cannot restart its timer.
        if (suspendUntil && run.waitNode !== nodeKey) {
          const now = tx.lockedAt ?? new Date();
          // A manual hold uses a non-due deadline until the operator releases this key.
          // Stop on the next scheduled operation, respecting Wait timers and retries.
          const policy = run.debugPolicy;
          if (policy?.field && run.breakpoints?.includes(nodeKey)) {
            const field = policy.field;
            const match = step.debugInputs.some((data) => {
              if (
                !data ||
                typeof data !== "object" ||
                Array.isArray(data) ||
                !Object.hasOwn(data, field)
              )
                return false;
              const v = data[field];
              return (
                (v === null || typeof v !== "object") &&
                String(v) === policy.equals
              );
            });
            if (!match)
              run.breakpoints = run.breakpoints.filter((k) => k !== nodeKey);
          }
          if (run.stepPending && step.node.kind !== "wait" && attemptNo === 1) {
            run.stepPending = false;
            run.breakpoints = Array.from(
              new Set([...(run.breakpoints ?? []), nodeKey]),
            );
          }
          const paused = run.breakpoints?.includes(nodeKey);
          const due = paused
            ? new Date("9999-12-31T00:00:00Z")
            : suspendUntil(step.node, now);
          if (due && due > now) {
            run.waitNode = nodeKey;
            run.resumeAt = due;
            await change(
              tx,
              "suspend",
              {
                nodeKey,
                resumeAt: due.toISOString(),
                ...(paused ? { breakpoint: true } : {}),
              },
              now,
            );
            return { run, attempt: null };
          }
        }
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
      step.invoke(attemptNo).then((result) => {
        const completion: Completion = { step, attempt };
        if (result instanceof WorkflowStop) {
          completion.message = `${result.code}: ${result.message}`;
          completion.code = result.code;
        } else if (result) completion.output = result;
        else {
          const { kind, config } = step.node;
          const policy = readPolicy(kind, config);
          const limit =
            policy && config.retries !== undefined
              ? policy.retries + 1
              : lastAttempt(nodeKey);
          if (attemptNo < limit)
            completion.retryMs = policy?.delayMs(attemptNo) ?? 0;
          else if (policy && policy.onError !== "stop") {
            const port = policy.onError === "route" ? "error" : "out";
            completion.output = {
              [port]: {
                error: {
                  code: "NODE_FAILED",
                  message: "Node execution failed.",
                  nodeKey,
                },
              },
            };
            completion.message = `Node execution failed. Error handled on ${port}.`;
          }
        }
        // A terminal failure can settle while another attempt is committing.
        if (!completion.output && completion.retryMs === undefined)
          exhausted = true;
        completed.push(completion);
        wake?.();
      });
    }

    if (!active) throw new Error("Execution ended without a terminal state.");
    if (!completed.length)
      await new Promise<void>((resolve) => {
        wake = resolve;
      });
    wake = undefined;
    const { step, attempt, output, message, code, retryMs } =
      completed.shift() as Completion;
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
      attempt.errorMessage =
        message ?? (output ? null : "Node execution failed.");
      await tx.saveAttempt(attempt);
      if (!output && retryMs === undefined) {
        if (suspendUntil && run.debugPolicy?.onFailure) {
          run.debugPolicy = {
            ...run.debugPolicy,
            failed: {
              nodeKey,
              message: message ?? `Node execution failed at ${nodeKey}.`,
              code,
            },
          };
          run.breakpoints = [nodeKey];
          run.waitNode = nodeKey;
          run.resumeAt = new Date("9999-12-31T00:00:00Z");
          return change(
            tx,
            "suspend",
            {
              nodeKey,
              resumeAt: run.resumeAt.toISOString(),
              breakpoint: true,
              failure: true,
            },
            at,
          );
        }
        run.errorMessage = message ?? `Node execution failed at ${nodeKey}.`;
        return change(tx, "fail", code ? { nodeKey, code } : { nodeKey }, at);
      }
      // A leased run checkpoints a delayed retry in the same transaction as the failed attempt.
      if (retryMs && suspendUntil) {
        const now = tx.lockedAt ?? at;
        run.waitNode = nodeKey;
        run.resumeAt = new Date(now.getTime() + retryMs);
        return change(
          tx,
          "suspend",
          {
            nodeKey,
            resumeAt: run.resumeAt.toISOString(),
            retryAttempt: attempt.attempt + 1,
          },
          now,
        );
      }
      if (runOutput) {
        run.output = runOutput;
        return change(tx, "succeed", {}, at);
      }
      return run;
    });
    if (run.status === "cancelled" || run.status === "waiting") return run;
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
