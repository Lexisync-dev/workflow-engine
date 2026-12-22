import { expect, test } from "bun:test";
import { readPolicy, WorkflowStop } from "../src";

test("retry policies are bounded, opt in and exclude network side effects", () => {
  const policy = { retries: "3", retryDelay: "2", backoff: "exponential" };
  expect([1, 2, 3].map(readPolicy("math", policy).delayMs)).toEqual([
    2000, 4000, 8000,
  ]);
  expect(readPolicy("math", { ...policy, backoff: "fixed" }).delayMs(3)).toBe(
    2000,
  );
  for (const kind of ["unknown", "httpRequest", "stopAndError", "manual"])
    expect(readPolicy(kind, policy)).toBeUndefined();
  for (const retries of ["-1", "6", "1.5", "01"])
    expect(readPolicy("math", { retries })).toBeUndefined();
  expect(readPolicy("math", { retryDelay: "3601" })).toBeUndefined();
  expect(readPolicy("httpRequest", { onError: "route" }).retries).toBe(0);
  expect(() => new WorkflowStop("bad code", "fail")).toThrow();
  expect(() => new WorkflowStop("STOP", " ")).toThrow();
});
