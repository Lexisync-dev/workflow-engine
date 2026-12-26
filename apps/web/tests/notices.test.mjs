import { expect, test } from "bun:test";
import { notices, readIds } from "../features/notifications/notices";

test("paused and finished notices remain distinct and exclude revoked reminders", () => {
  const run = { id: "run", workflowName: "Demo" };
  const items = notices(
    [
      { ...run, status: "running" },
      { ...run, status: "waiting", wait: { breakpoint: true, nodeKey: "a" } },
      { ...run, status: "failed", finishedAt: "today" },
    ],
    [{ id: "c", updatedAt: "2020-01-01", revokedAt: "2020-01-02" }],
    [],
    Date.now(),
  );
  expect(new Set(items.map((i) => i.id)).size).toBe(2);
  expect(readIds("invalid")).toEqual([]);
  expect(readIds('["one",{}]')).toEqual(["one"]);
});
