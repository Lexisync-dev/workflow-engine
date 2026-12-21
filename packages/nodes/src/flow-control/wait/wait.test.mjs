import { expect, test } from "bun:test";
import { waitUntil } from "@workflow/node-definitions";

test("Wait durations are bounded and absolute deadlines require an explicit zone", () => {
  const now = new Date(1000);
  const duration = { mode: "duration", unit: "days", amount: "30" };
  expect(waitUntil(duration, now).getTime()).toBe(1000 + 30 * 86400000);
  for (const amount of ["0", "-1", "0.1", "31", "1e2", ""])
    expect(() => waitUntil({ ...duration, amount }, now)).toThrow();
  for (const until of [
    "2027-01-01",
    "2027-02-29T11:00:00Z",
    "2027-01-01T11:00:00",
  ])
    expect(() => waitUntil({ mode: "until", until }, now)).toThrow();
  expect(
    waitUntil(
      { mode: "until", until: "1970-01-01T05:00:00+05:00" },
      now,
    ).getTime(),
  ).toBe(0);
});
