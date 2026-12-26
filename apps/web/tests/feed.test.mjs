import { expect, test } from "bun:test";
import { dateRange, statistics } from "../features/executions/feed";

test("execution day uses consecutive local midnights", () => {
  const range = dateRange("2026-03-08");
  expect(new Date(range.from).getHours()).toBe(0);
  expect(new Date(range.until).getDate()).toBe(9);
  expect(dateRange("")).toEqual({});
});
test("execution statistics exclude active runs from duration", () => {
  expect(
    statistics([
      { status: "running" },
      {
        status: "failed",
        queuedAt: new Date(0).toISOString(),
        finishedAt: new Date(100).toISOString(),
      },
    ]),
  ).toEqual({ failed: 1, average: 100 });
  expect(statistics([]).average).toBeNull();
});
