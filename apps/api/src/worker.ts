import "reflect-metadata";
import { type Job, Worker } from "bullmq";
import { DataSource } from "typeorm";
import { databaseOptions } from "./database/options";
import { redisConnection, workerConcurrency } from "./queue/config";
import { executeLeased, recoverExpired, scanMs } from "./queue/recovery";
import { processRun, queueName, type RunJob } from "./queue/run-job";
import { WorkflowRunEntity } from "./workflows/run.entity";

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
