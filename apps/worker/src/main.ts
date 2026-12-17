import "reflect-metadata";
import { databaseOptions, WorkflowRunEntity } from "@workflow/database";
import {
  queueName,
  type RunJob,
  redisConnection,
  workerConcurrency,
} from "@workflow/queue";
import { type Job, Worker } from "bullmq";
import { DataSource } from "typeorm";
import { processRun } from "./processors/run-job";
import { executeLeased, recoverExpired, scanMs } from "./recovery/leases";

async function main() {
  const concurrency = workerConcurrency();
  const connection = { ...redisConnection(), maxRetriesPerRequest: null };
  // Only the API applies migrations, even when several workers boot together.
  const db = await new DataSource({
    ...databaseOptions(),
    migrationsRun: false,
  }).initialize();
  try {
    const runs = db.getRepository(WorkflowRunEntity);
    const worker = new Worker<RunJob>(
      queueName,
      (job: Job<RunJob>) =>
        processRun(
          { execute: (id, handlers) => executeLeased(runs, id, handlers) },
          job,
        ),
      { connection, concurrency, autorun: false },
    );
    worker.on("error", () => console.error("Workflow worker error."));
    worker.on("failed", () => console.error("Workflow job delivery failed."));
    worker.on("ready", () =>
      console.info(`Workflow worker ready (concurrency ${concurrency}).`),
    );

    let scan: Promise<void> | undefined;
    const sweep = () => {
      scan ??= recoverExpired(runs)
        .catch(() => console.error("Workflow recovery scan failed."))
        .finally(() => {
          scan = undefined;
        });
    };
    const timer = setInterval(sweep, scanMs);
    sweep();
    let closing: Promise<void> | undefined;
    const shutdown = () => {
      clearInterval(timer);
      closing ??= worker.close();
    };
    process.on("SIGTERM", shutdown);
    process.on("SIGINT", shutdown);
    try {
      await worker.run();
    } finally {
      shutdown();
      await Promise.all([closing, scan]);
      process.off("SIGTERM", shutdown);
      process.off("SIGINT", shutdown);
    }
  } finally {
    await db.destroy();
  }
}

main().catch(() => {
  console.error(
    "Workflow worker stopped unexpectedly. Check database, Redis and worker configuration.",
  );
  process.exitCode = 1;
});
