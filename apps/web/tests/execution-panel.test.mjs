import { expect, test } from "bun:test";
import { filterLogs } from "../features/workflow-builder/execution-panel/RunLogs";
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

test("log filters combine severity and case-insensitive event, status, node or source text", () => {
  const entries = [
    {
      event: "Node finished",
      level: "error",
      node: "Check total",
      source: "History",
      status: "failed",
    },
    { event: "Node started", level: "info" },
  ];
  for (const query of [" NODE ", "total", "HISTORY", "Failed"])
    expect(filterLogs(entries, query, "error")).toEqual([entries[0]]);
  expect(filterLogs(entries, "total", "info")).toEqual([]);
  expect(filterLogs(entries, "", "")).toEqual(entries);
});
