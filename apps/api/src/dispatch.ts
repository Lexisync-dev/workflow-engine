import "reflect-metadata";
import { DataSource } from "typeorm";
import { databaseOptions } from "./database/options";
import { DispatchError, RunQueueService } from "./queue/run-queue.service";
import { ExecutionEngineService } from "./workflows/execution-engine.service";
import { WorkflowRunEntity } from "./workflows/run.entity";

async function main() {
  const [mode, id] = process.argv.slice(2);
  if (!id || (mode !== "version" && mode !== "retry")) {
    console.error(
      "Usage: dispatch version <published-version-id> | retry <run-id>",
    );
    process.exitCode = 1;
    return;
  }
  const db = await new DataSource({
    ...databaseOptions(),
    migrationsRun: false,
  }).initialize();
  const runs = db.getRepository(WorkflowRunEntity);
  const queue = new RunQueueService(new ExecutionEngineService(runs));
  try {
    if (mode === "retry") {
      if (!(await runs.existsBy({ id, status: "queued" }))) throw new Error();
      await queue.dispatch(id);
      console.info(id);
    } else {
      console.info((await queue.enqueue(id)).id);
    }
  } finally {
    try {
      await queue.onModuleDestroy();
    } finally {
      await db.destroy();
    }
  }
}

main().catch((error) => {
  console.error(
    error instanceof DispatchError
      ? error.message
      : "Dispatch failed. Check the ID, PostgreSQL and Redis.",
  );
  process.exitCode = 1;
});
