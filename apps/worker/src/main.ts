import "reflect-metadata";
import { createLogger } from "@workflow/logger";
import { startTelemetry } from "@workflow/observability";
import { bootstrap } from "./bootstrap";

async function main() {
  const shutdown = startTelemetry("workflow-worker");
  try {
    await bootstrap();
  } finally {
    await shutdown();
  }
}
main().catch(() => {
  createLogger("worker").error("worker.stopped_unexpectedly");
  process.exitCode = 1;
});
