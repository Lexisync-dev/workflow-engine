import { executionConfig } from "@workflow/config";
import "reflect-metadata";
import { databaseOptions, WorkflowRunEntity } from "@workflow/database";
import { DataSource } from "typeorm";
import { ExecutionEngineService } from "../../modules/executions/services/execution-engine.service";
import { DispatchError, RunQueueService } from "./run-queue.service";

async function main() {
  if (executionConfig().mode === "in-process") {
    console.error("Use the playground API in in-process mode.");
    process.exitCode = 1;
    return;
  }
  const [mode, id] = process.argv.slice(2);
  if (!id || (mode !== "version" && mode !== "retry")) {
    console.error(
      "Usage: dispatch version <published-version-id> | retry <run-id>",
    );
    process.exitCode = 1;
    return;
  }
  const dataSource = await new DataSource({
    ...databaseOptions(),
    migrationsRun: false,
  }).initialize();
  const runs = dataSource.getRepository(WorkflowRunEntity);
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
      await dataSource.destroy();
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
