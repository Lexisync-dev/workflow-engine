import { executionConfig } from "@workflow/config";
import { databaseOptions, WorkflowRunEntity } from "@workflow/database";
import { createLogger } from "@workflow/logger";
import { executeLeased } from "@workflow/orchestrator";
import {
  queueName,
  type RunJob,
  redisConnection,
  workerConcurrency,
} from "@workflow/queue";
import { type Job, Worker } from "bullmq";
import { DataSource } from "typeorm";
import { runUntilShutdown } from "./lifecycle/shutdown";
import { processRun } from "./processors/workflow.processor";
import { startScanner } from "./recovery/recovery-scanner";

export async function bootstrap() {
  if (executionConfig().mode === "in-process") return;
  const logger = createLogger("worker");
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
    worker.on("error", () => logger.error("worker.error"));
    worker.on("failed", () => logger.error("job.delivery_failed"));
    worker.on("ready", () => logger.info("worker.ready", { concurrency }));

    // Start the worker and the recovery scanner, and wait for shutdown signal.
    await runUntilShutdown(worker, startScanner(runs));
  } finally {
    await db.destroy();
  }
}
