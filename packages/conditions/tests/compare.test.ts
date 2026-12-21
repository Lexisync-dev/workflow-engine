import { expect, test } from "bun:test";
import { acceptsOperand, compare } from "../src";

test("scalar comparisons preserve types, including null and boolean values", () => {
  expect(compare(false, "equals", false)).toBe(true);
  expect(compare(null, "equals", null)).toBe(true);
  expect(compare("2", "equals", 2)).toBe(false);
  expect(compare("2", "notEquals", 2)).toBe(true);
  expect(compare(undefined, "notEquals", 2)).toBe(false);
  expect(compare({}, "notEquals", null)).toBe(false);
  expect(compare("paid", "contains", "ai")).toBe(true);
  expect(compare("paid", "startsWith", "P")).toBe(false);
  expect(compare("12", "gte", 10)).toBe(false);
  expect(compare(12, "gt", 12)).toBe(false);
  expect(compare(12, "gte", 12)).toBe(true);
  expect(compare(12, "lt", 12)).toBe(false);
  expect(compare(12, "lte", 12)).toBe(true);
});
test("calendar dates use UTC, offsets compare by instant and invalid days fail", () => {
  expect(compare("2026-01-01T01:00:00+02:00", "before", "2026-01-01")).toBe(
    true,
  );
  expect(compare("2024-02-29", "after", "2024-02-28")).toBe(true);
  expect(compare("2025-02-29", "after", "2024-02-28")).toBe(false);
  for (const invalid of [
    "2025-02-29",
    "2025-13-01",
    "2026-01-01T12:00:00",
    "tomorrow",
    123,
  ])
    expect(acceptsOperand("before", invalid)).toBe(false);
});
