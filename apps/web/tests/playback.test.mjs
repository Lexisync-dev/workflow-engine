import { expect, test } from "bun:test";
import { frame } from "../features/executions/run-timeline";

test("historical frames preserve retries and follow only emitted ports including falsy data", () => {
  const attempt = (t, status, output) => ({
    startedAt: new Date(t).toISOString(),
    status,
    output,
  });
  const run = {
    nodes: [
      { id: "end", attempts: [attempt(3, "succeeded", {})] },
      {
        id: "check",
        attempts: [
          attempt(1, "failed", null),
          attempt(2, "succeeded", { yes: false }),
        ],
      },
      { id: "unused", attempts: [] },
    ],
  };
  expect(frame(run, 0).states.get("check")).toBe("failed");
  expect(frame(run, 1).states.get("end")).toBe("pending");
  const last = frame(run, 2);
  expect(last.traversed("check", "yes", "end")).toBe(true);
  expect(last.traversed("check", "no", "end")).toBe(false);
  expect(last.states.get("unused")).toBe("skipped");
});
