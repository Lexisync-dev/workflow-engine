import { expect, test } from "bun:test";
import { jobName, type RunJob, redisConnection, runJob } from "@workflow/queue";

test.skipIf(process.env.TEST_REDIS !== "1")(
  "BullMQ deduplicates queued IDs and drains active work on close",
  async () => {
    const { Worker } = await import("bullmq");
    const { createProducer } = await import("@workflow/queue");
    const name = `test-runs-${crypto.randomUUID()}`;
    const queue = createProducer(name);
    const { data, options } = runJob(crypto.randomUUID());
    const started = Promise.withResolvers<RunJob>();
    const finish = Promise.withResolvers<void>();
    let completed = false;
    const worker = new Worker(
      name,
      async (job: { data: RunJob }) => {
        started.resolve(job.data);
        await finish.promise;
        completed = true;
      },
      {
        connection: { ...redisConnection(), maxRetriesPerRequest: null },
        autorun: false,
      },
    );
    try {
      await Promise.all([
        queue.add(jobName, data, options),
        queue.add(jobName, data, options),
      ]);
      expect(await queue.getWaitingCount()).toBe(1);
      const running = worker.run();
      expect(await started.promise).toEqual(data);
      const closed = worker.close();
      finish.resolve();
      await closed;
      await running;
      expect(completed).toBe(true);
      expect(await queue.getJob(data.runId)).toBeUndefined();
    } finally {
      finish.resolve();
      await worker.close();
      await queue.close();
    }
  },
  15000,
);

test("an unavailable Redis returns the committed run ID instead of reconnecting forever", async () => {
  const { DispatchError, RunQueueService } = await import(
    "../../../apps/api/src/infrastructure/queue/run-queue.service"
  );
  const { WorkflowRuntime } = await import("@workflow/engine");
  const id = crypto.randomUUID();
  const queue = new RunQueueService(
    new WorkflowRuntime({
      create: async (initial) => ({ ...initial, id }),
      withRun: async () => {
        throw new Error("Unexpected claim");
      },
    }),
  );
  const { REDIS_HOST, REDIS_PORT } = process.env;
  const offline = Bun.listen({
    hostname: "127.0.0.1",
    port: 0,
    socket: {
      open(socket) {
        socket.terminate();
      },
      data() {},
    },
  });
  try {
    process.env.REDIS_HOST = "127.0.0.1";
    process.env.REDIS_PORT = String(offline.port);
    const error = await queue.enqueue("version").catch((err: unknown) => err);
    expect(error).toBeInstanceOf(DispatchError);
    expect(error).toMatchObject({ runId: id });
  } finally {
    offline.stop(true);
    if (REDIS_HOST === undefined) delete process.env.REDIS_HOST;
    else process.env.REDIS_HOST = REDIS_HOST;
    if (REDIS_PORT === undefined) delete process.env.REDIS_PORT;
    else process.env.REDIS_PORT = REDIS_PORT;
    await queue.onModuleDestroy();
  }
}, 10000);
