import { expect, test } from "bun:test";
import { configureLogger } from "@workflow/logger";
import { observe, startTelemetry, traceparent } from "@workflow/observability";
import { type RunJob, RunPublisher, redisConnection } from "@workflow/queue";
import { Worker } from "bullmq";
import { processRun } from "../../../apps/worker/src/processors/workflow.processor";

test.skipIf(process.env.TEST_REDIS !== "1")(
  "BullMQ preserves W3C parent metadata and the run-only payload",
  async () => {
    const name = `trace-${crypto.randomUUID()}`;
    const id = crypto.randomUUID();
    const result = Promise.withResolvers<{
      data: RunJob;
      parent?: string;
      child?: string;
    }>();
    const stop = startTelemetry("trace-test", "");
    configureLogger("trace-test", "error");
    const queue = new RunPublisher(name);
    const worker = new Worker<RunJob>(
      name,
      async (job) => {
        let child: string | undefined;
        await processRun(
          {
            execute: async () => {
              child = traceparent();
              throw Error("simulated interruption");
            },
          },
          job,
        ).catch((e: Error) => {
          if (e.message !== "Workflow execution interrupted.") throw e;
        });
        result.resolve({
          data: job.data,
          parent: job.opts.telemetry?.metadata,
          child,
        });
      },
      { connection: { ...redisConnection(), maxRetriesPerRequest: null } },
    );
    worker.on("error", (e) => result.reject(e));
    worker.on("failed", (_, e) => result.reject(e));
    try {
      const root = await observe("http.request", {}, async () => {
        await queue.dispatch(id);
        return traceparent();
      });
      const delivered = await result.promise;
      expect(delivered.data).toEqual({ runId: id });
      expect(root).toBeDefined();
      expect(delivered.parent?.split("-")[1]).toBe(root?.split("-")[1]);
      expect(delivered.child?.split("-")[1]).toBe(root?.split("-")[1]);
      expect(delivered.parent).not.toBe(root);
      expect(delivered.child).not.toBe(delivered.parent);
    } finally {
      await worker.close();
      await queue.close();
      await stop();
      configureLogger("workflow", "info");
    }
  },
  12000,
);
