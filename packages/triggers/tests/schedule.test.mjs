import { expect, test } from "bun:test";
import { scheduleTimes } from "@workflow/node-definitions";

test("preview and scheduler agree on local weekdays, spring gap and repeated hour", () => {
  const next = (cron, timezone, date) =>
    scheduleTimes({ cron, timezone }, new Date(date)).map((at) =>
      at.toISOString(),
    );
  expect(next("0 9 * * 1-5", "Asia/Karachi", "2026-12-18T04:00:00Z")[0]).toBe(
    "2026-12-21T04:00:00.000Z",
  );
  expect(next("30 2 * * *", "America/New_York", "2026-03-08")[0]).toBe(
    "2026-03-08T07:30:00.000Z",
  );
  expect(
    next("30 1 * * *", "America/New_York", "2026-11-01").slice(0, 2),
  ).toEqual(["2026-11-01T05:30:00.000Z", "2026-11-02T06:30:00.000Z"]);
  expect(next("* * * * *", "America/New_York", "2026-11-01T06:01:00Z")[0]).toBe(
    "2026-11-01T07:00:00.000Z",
  );
});
test("reject invalid, impossible and sub-minute schedules", () => {
  for (const cron of [
    "*/0 * * * *",
    "* * * * * *",
    "0 0 31 2 *",
    "0 30 * * *",
    "@daily",
  ])
    expect(() => scheduleTimes({ cron, timezone: "UTC" })).toThrow();
  expect(() =>
    scheduleTimes({ cron: "* * * * *", timezone: "Unknown/Zone" }),
  ).toThrow();
});
