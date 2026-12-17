import { expect, test } from "bun:test";
import { type RunRecord, WorkflowRuntime } from "@workflow/engine";
import { InvalidTransitionError } from "@workflow/fsm";
import { jobName, runJob, workerConcurrency } from "@workflow/queue";
import {
  DispatchError,
  RunQueueService,
} from "../../../apps/api/src/infrastructure/queue/run-queue.service";
import { processRun } from "../../../apps/worker/src/processors/workflow.processor";

const id: string = crypto.randomUUID();
const job = { name: jobName, id, data: { runId: id } };

test("duplicate dispatches have a stable job ID and only carry the run ID", () => {
  expect(runJob(id.toUpperCase())).toEqual(runJob(id));
  expect(runJob(id).options.jobId).toBe(id);
  expect(runJob(id).data).toEqual({ runId: id });
  expect(() => runJob("other:id")).toThrow();
});

test("worker concurrency is bounded and integral", () => {
  expect(workerConcurrency("8")).toBe(8);
  for (const raw of ["", "0", "-1", "1.2", "Infinity", "1025"])
    expect(() => workerConcurrency(raw)).toThrow();
});

test("reject unexpected job data before claiming", async () => {
  let calls = 0;
  const engine = {
    execute: async () => {
      calls++;
      throw new Error();
    },
  };
  for (const invalid of [
    { ...job, name: "other" },
    { ...job, id: crypto.randomUUID() },
    { ...job, data: { runId: id, input: "extra" } },
  ])
    await expect(processRun(engine, invalid)).rejects.toThrow(
      "Invalid workflow job",
    );
  expect(calls).toBe(0);
});

test("only lost start races are acknowledged, other errors are sanitized", async () => {
  const reject = (error: Error) =>
    processRun(
      {
        execute: async () => {
          throw error;
        },
      },
      job,
    );
  for (const status of ["running", "cancelled", "failed", "succeeded"])
    await reject(new InvalidTransitionError(status, "start"));
  for (const error of [
    new InvalidTransitionError("failed", "succeed"),
    new Error("private details"),
  ])
    await expect(reject(error)).rejects.toThrow(
      "Workflow execution interrupted.",
    );
});

test("an uncertain publish preserves the committed ID for retry", async () => {
  const engine = new WorkflowRuntime({
    create: async (run) => ({ ...run, id }),
    withRun: async () => {
      throw new Error();
    },
  });
  const ids: string[] = [];
  class OfflineQueue extends RunQueueService {
    override async dispatch(runId: string) {
      ids.push(runId);
      if (ids.length === 1) throw new Error("unavailable");
    }
  }
  const queue = new OfflineQueue(engine);
  const error = await queue.enqueue("version").catch((e: unknown) => e);
  expect(error).toBeInstanceOf(DispatchError);
  if (error instanceof DispatchError) await queue.dispatch(error.runId);
  expect(ids).toEqual([id, id]);
});

test("the runtime claims once, uses stored input and ignores late or cancelled deliveries", async () => {
  let run: RunRecord;
  const events: string[] = [];
  const engine = new WorkflowRuntime({
    create: async (initial) => (run = { ...initial, id }),
    withRun: async (_, work) =>
      work({
        run,
        nodes: async () => [
          { nodeKey: "trigger", kind: "manual", config: {}, outgoing: [] },
        ],
        saveRun: async (change) => {
          events.push(change.event);
        },
        saveAttempt: async (attempt) => {
          events.push(attempt.status);
        },
        activeAttempts: async () => [],
      }),
  });
  const record = await engine.enqueue("v", { value: 42 });
  await processRun(engine, job);
  await processRun(engine, job);
  expect(record.output).toEqual({ trigger: { out: { value: 42 } } });
  await engine.enqueue("v");
  await engine.cancel(id);
  await processRun(engine, job);
  expect(events).toEqual([
    "start",
    "running",
    "succeeded",
    "succeed",
    "cancel",
  ]);
});
