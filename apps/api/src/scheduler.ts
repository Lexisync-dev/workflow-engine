import "reflect-metadata";
import { setTimeout as delay } from "node:timers/promises";
import { executionConfig } from "@workflow/config";
import { databaseOptions, dispatchDueWaits } from "@workflow/database";
import { createLogger } from "@workflow/logger";
import { RunPublisher } from "@workflow/queue";
import { ErrorTriggers, Schedules } from "@workflow/triggers";
import { DataSource } from "typeorm";

const log = createLogger("scheduler");
async function main() {
  const local = executionConfig().mode === "in-process";
  const db = await new DataSource({
    ...databaseOptions(),
    migrationsRun: false,
  }).initialize();
  const publisher = new RunPublisher();
  const schedules = new Schedules(db);
  const failures = new ErrorTriggers(db);
  const stop = new AbortController();
  for (const signal of ["SIGINT", "SIGTERM"] as const)
    process.once(signal, () => stop.abort());
  try {
    log.info("scheduler.started");
    while (!stop.signal.aborted) {
      if (!local)
        await dispatchDueWaits(db, (id) => publisher.dispatch(id)).catch(() =>
          log.error("wait.dispatch_failed"),
        );
      if (!local)
        await failures
          .dispatchPending((id) => publisher.dispatch(id))
          .catch(() => log.error("error_trigger.dispatch_failed"));
      await schedules
        .admitDue()
        .catch(() => log.error("schedule.admission_failed"));
      await schedules
        .dispatchPending(async (id) => {
          if (!local) await publisher.dispatch(id);
        })
        .catch(() => log.error("schedule.dispatch_failed"));
      await delay(5000, undefined, { signal: stop.signal }).catch(() => {});
    }
  } finally {
    await Promise.all([publisher.close(), db.destroy()]);
  }
}
main().catch(() => {
  log.error("scheduler.stopped_unexpectedly");
  process.exitCode = 1;
});
