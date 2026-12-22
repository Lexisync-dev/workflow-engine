import { expect, test } from "bun:test";
import { renderResults } from "./render-results";

test("result preview distinguishes a missing output from JSON and exposes copy for recorded output", () => {
  const result = {
    status: "succeeded",
    attempts: [],
    durationMs: 0,
    output: { answer: { out: 42 } },
  };
  const html = renderResults({ result });
  for (const text of [
    "Preview",
    "Copy workflow output JSON",
    "Result views",
    "answer",
    "0 ms",
  ])
    expect(html).toContain(text);
  const empty = renderResults({
    result: {
      ...result,
      status: "failed",
      output: null,
      errorMessage: "Missing field",
    },
  });
  expect(empty).toContain("Missing field");
  expect(empty).toContain("No output recorded");
  expect(empty).not.toContain("Copy workflow output JSON");
});
