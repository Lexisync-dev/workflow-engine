import { expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  MetricSummary,
  sortTimings,
} from "../features/workflow-builder/execution-panel/RunMetrics";
import { measureRun } from "../features/workflow-builder/execution-panel/run-metrics";
import { renderResults } from "./render-results";

const time = (ms) => new Date(ms).toISOString();
const attempt = (start, end, number = 1, status = "succeeded") => ({
  attempt: number,
  status,
  startedAt: time(start),
  finishedAt: end === null ? null : time(end),
  output: { value: "private" },
  errorMessage: "private",
});
const node = (id, ...attempts) => ({
  id,
  label: id,
  kind: "math",
  attempts,
  inputs: ["private"],
});
const run = {
  id: "selected-run",
  status: "succeeded",
  queuedAt: time(0),
  startedAt: time(50),
  finishedAt: time(250),
  input: { value: "private" },
  nodes: [],
};

test("Metrics selects the current worker run with refresh and history navigation", () => {
  const html = renderResults({
    view: "metrics",
    workflowId: "saved",
    runId: run.id,
    panelOpen: true,
    nodes: [],
  });
  for (const text of ["Run selected", "Refresh metrics", "Workflow runs"])
    expect(html).toContain(text);
});

test("node time combines attempts, excludes reused work and keeps parallel work separate from elapsed time", () => {
  const page = measureRun({
    ...run,
    nodes: [
      node("parallel", attempt(50, 200)),
      node("slowest", attempt(50, 140, 1, "failed"), attempt(150, 250, 2)),
      { ...node("prior", attempt(0, 500)), reusedFrom: "source" },
      node("skipped"),
    ],
  });
  expect(page.metrics).toMatchObject({
    totalMs: 250,
    queueMs: 50,
    executionMs: 200,
    attemptCount: 3,
    failedAttempts: 1,
    reused: 1,
  });
  expect(page.metrics.nodes.map((n) => [n.id, n.durationMs, n.status])).toEqual(
    [
      ["slowest", 190, "succeeded"],
      ["parallel", 150, "succeeded"],
    ],
  );
  expect(JSON.stringify(page)).not.toContain("private");
  const html = renderToStaticMarkup(createElement(MetricSummary, { page }));
  for (const text of [
    "Queue wait",
    "190 ms",
    "Attempt 2",
    "failed",
    "reused node excluded",
    "<details",
  ])
    expect(html).toContain(text);
});

test("live timing uses one snapshot and queued cancellation stops the clock", () => {
  const queued = {
    ...run,
    status: "queued",
    startedAt: null,
    finishedAt: null,
  };
  expect(measureRun(queued, 35).metrics).toMatchObject({
    queueMs: 35,
    totalMs: 35,
    executionMs: null,
  });
  expect(
    measureRun({ ...queued, status: "cancelled", finishedAt: time(40) }, 300)
      .metrics,
  ).toMatchObject({ queueMs: 40, totalMs: 40, executionMs: null });
  const active = {
    ...run,
    status: "running",
    finishedAt: null,
    nodes: [node("active", attempt(60, null, 1, "running"))],
  };
  const { metrics } = measureRun(active, 120);
  expect(metrics.executionMs).toBe(70);
  expect(metrics.nodes[0].durationMs).toBe(60);
  expect(
    measureRun({ ...active, status: "cancelled", finishedAt: time(80) }, 300)
      .metrics.nodes[0].durationMs,
  ).toBeNull();
});

test("millisecond precision preserves zero and hides reversed timestamps", () => {
  const { metrics } = measureRun({
    ...run,
    nodes: [
      node("unknown", attempt(100, 80)),
      node("instant", attempt(60, 60)),
    ],
  });
  expect(metrics.nodes.map((n) => n.durationMs)).toEqual([0, null]);
});

test("timing sort keeps the original duration scale and distinguishes retries from elapsed time", () => {
  const page = measureRun({
    ...run,
    nodes: [
      node("z", attempt(50, 245)),
      node("a", attempt(50, 55, 1, "failed"), attempt(60, 65, 2)),
    ],
  });
  const { nodes } = page.metrics;
  expect(sortTimings(nodes, "attempts")[0].id).toBe("a");
  expect(sortTimings(nodes, "name")[0].id).toBe("a");
  expect(sortTimings(nodes, "duration")[0].id).toBe("z");
  const html = renderToStaticMarkup(createElement(MetricSummary, { page }));
  expect(html).toContain('aria-label="Sort node timings"');
  expect(html).toContain("width:20%");
  expect(html).toContain("width:80%");
  const instant = measureRun({
    ...run,
    queuedAt: time(0),
    startedAt: time(0),
    finishedAt: time(0),
  });
  expect(
    renderToStaticMarkup(createElement(MetricSummary, { page: instant })),
  ).not.toContain("NaN");
});
