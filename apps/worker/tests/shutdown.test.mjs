import { expect, test } from "bun:test";
import { runUntilShutdown } from "../src/lifecycle/shutdown";

test("worker drains an active recovery scan before shutdown and removes signal listeners", async () => {
  const scan = Promise.withResolvers();
  const stops = [];
  const before = process.listenerCount("SIGTERM");
  const finished = runUntilShutdown(
    {
      run: async () => {},
      close: async () => {
        stops.push("close");
      },
    },
    () => {
      stops.push("stop");
      return scan.promise;
    },
  ).then(() => stops.push("done"));
  await Bun.sleep(0);
  expect(stops).toEqual(["stop", "close"]);
  scan.resolve();
  await finished;
  expect(stops).toEqual(["stop", "close", "done"]);
  expect(process.listenerCount("SIGTERM")).toBe(before);
});
