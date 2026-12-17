import { expect, test } from "bun:test";
import { configureLogger, createLogger } from "../src";

test("JSON logs filter severity and omit payloads, headers and error details", () => {
  const lines: string[] = [];
  configureLogger("worker", "warn");
  const log = createLogger("queue", (line) => lines.push(line));
  log.info("hidden");
  const fields = {
    runId: "abc",
    input: "private",
    authorization: "private",
    error: new Error("private"),
    output: "private",
    status: "failed",
  };
  log.error("job.failed", fields);
  expect(lines).toHaveLength(1);
  expect(JSON.parse(lines[0])).toMatchObject({
    service: "worker",
    level: "error",
    component: "queue",
    event: "job.failed",
    runId: "abc",
  });
  expect(lines[0]).not.toContain("private");
  expect(() => configureLogger("api", "typo")).toThrow();
  expect(() =>
    createLogger("broken", () => {
      throw Error();
    }).error("failed"),
  ).not.toThrow();
});
