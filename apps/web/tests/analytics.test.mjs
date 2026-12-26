import { expect, test } from "bun:test";
import { interval, outcomes } from "../features/analytics/report";

test("UTC report includes the last date and limits ranges", () => {
  expect(interval("2024-02-29", "2024-02-29").until).toBe(
    "2024-03-01T00:00:00.000Z",
  );
  expect(interval("2024-01-01", "2024-09-01")).toBeUndefined();
  expect(
    outcomes([{ total: 8, failed: 2, cancelled: 1, succeeded: 4 }]).active,
  ).toBe(1);
});
