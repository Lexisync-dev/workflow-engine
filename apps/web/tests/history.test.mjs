import { expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { RerunForm } from "../features/workflow-builder/execution-panel/RerunForm";
import {
  RunInspector,
  RunRow,
} from "../features/workflow-builder/execution-panel/RunHistory";
import { rerunRequest } from "../features/workflow-builder/execution-panel/rerun-input";
import { renderResults } from "./render-results";

const time = "2026-12-18T10:00:00Z";
const node = {
  id: "branch",
  label: "Original rule",
  kind: "condition",
  inputs: [],
  attempts: [],
};
const attempt = {
  attempt: 1,
  status: "failed",
  startedAt: time,
  finishedAt: time,
  errorMessage: "Missing value",
  output: null,
};
function inspect(overrides, retrying = false, cancelling = false) {
  return renderToStaticMarkup(
    createElement(RunInspector, {
      pending: cancelling ? "cancel" : retrying ? "retry" : null,
      onCancel: () => {},
      onUseForPreview: () => {},
      onDispatch: () => {},
      run: {
        id: "test-run",
        versionNo: 3,
        status: "failed",
        queuedAt: time,
        finishedAt: time,
        input: { total: 90 },
        nodes: [node],
        ...overrides,
      },
    }),
  );
}

test("results and history are sibling tabs with no dialog trigger", () => {
  const render = (workflowId, showHistory) =>
    renderResults({
      workflowId,
      view: showHistory ? "history" : "results",
      panelOpen: true,
      nodes: [],
    });
  const results = render("saved", false);
  expect(results.match(/role="tab"/g)).toHaveLength(5);
  for (const label of [
    "Execution results",
    "History",
    "Logs",
    "Traces",
    "Metrics",
  ]) {
    expect(results).toContain(`aria-label="${label}"`);
    expect(results).toContain(`title="${label}"`);
  }
  expect(results).not.toContain('aria-haspopup="dialog"');
  expect(results).not.toContain('aria-label="Workflow runs"');
  const history = render("saved", true);
  expect(history).toContain('aria-label="Workflow runs"');
  expect(history).toContain('aria-label="Refresh history"');
  expect(history).not.toContain('role="dialog"');
  expect(render(undefined, true)).toContain("Save this workflow");
});

test("history renders historical input sources, distinct attempts, output and reuse", () => {
  const html = inspect({
    status: "succeeded",
    nodes: [
      node,
      {
        id: "merge",
        kind: "merge",
        label: "Merge",
        reusedFrom: "prior-run",
        inputs: [
          { source: "branch", sourcePort: "no", value: { sourceValue: 12 } },
          { source: "other", sourcePort: "out", value: false },
        ],
        attempts: [
          attempt,
          {
            ...attempt,
            attempt: 2,
            status: "succeeded",
            errorMessage: null,
            output: { out: { answer: 42 } },
          },
        ],
      },
    ],
  });
  for (const text of [
    "Version 3",
    "Original rule · no",
    "Copy workflow input JSON",
    "Copy Merge input from Original rule · no JSON",
    "Copy Merge attempt 2 output JSON",
    "Latest attempt duration",
    "sourceValue",
    "other · out",
    "false",
    "Attempt 1",
    "Missing value",
    "Attempt 2",
    "answer",
    "Reused from run prior-run",
    "not executed",
  ])
    expect(html).toContain(text);
});

test("failure opens the failing node and distinguishes absent output from a skipped node", () => {
  const html = inspect({
    failedNode: "failure",
    nodes: [
      {
        ...node,
        attempts: [{ ...attempt, status: "succeeded", errorMessage: null }],
      },
      { ...node, id: "failure", label: "Failed rule", attempts: [attempt] },
    ],
  });
  expect(html).toContain("Missing value");
  expect(html).toContain("No recorded output");
  expect(inspect({})).toContain("This node did not execute");
  expect(inspect({ status: "queued", finishedAt: null })).toContain(
    "No attempt yet",
  );
});

test("only the API-designated failure can restart a historical version", () => {
  const failure = {
    nodes: [{ ...node, attempts: [attempt] }],
    failedNode: node.id,
  };
  const html = inspect(failure);
  expect(html).toContain("Resume at Original rule");
  expect(html).toContain("published version 3");
  expect(html).toContain("Retry from failed node");
  expect(inspect(failure, true)).toMatch(
    /disabled=""[^>]*>.*Requesting retry/s,
  );
  for (const status of ["succeeded", "running", "cancelled", "queued"]) {
    expect(inspect({ ...failure, status })).not.toContain(
      "Retry from failed node",
    );
  }
  expect(inspect({ ...failure, failedNode: null })).toContain(
    "no retryable node",
  );
});

test("a queued retry offers delivery recovery and identifies its parent and restart node", () => {
  const retry = {
    retryOf: "12345678-aaaa",
    retryNode: node.id,
    status: "queued",
  };
  const html = inspect(retry);
  expect(html).toContain("Retry of 12345678 from Original rule");
  expect(html).toContain("Retry delivery");
  expect(html).not.toContain("Retry from failed node");
  expect(inspect({ ...retry, status: "running" })).not.toContain(
    "Retry delivery",
  );
});

test("history offers cancellation only while a worker run is queued or running", () => {
  for (const status of ["queued", "running"]) {
    const run = { status, finishedAt: null };
    expect(inspect(run)).toContain("Cancel run");
    const pending = inspect({ ...run, retryOf: "original" }, false, true);
    expect(pending).toContain("Cancelling…");
    expect(pending).toContain("cannot be undone");
    expect(pending).not.toContain("Retry delivery");
    expect(pending.match(/disabled=""/g)).toHaveLength(2);
  }
  for (const status of ["succeeded", "failed", "cancelled"]) {
    expect(inspect({ status })).not.toContain("Cancel run");
  }
});

test("cancelled results explain how to inspect recorded steps", () => {
  const html = renderResults({
    nodes: [],
    runId: "test-run",
    result: {
      status: "cancelled",
      attempts: [],
      output: null,
      durationMs: 35,
    },
  });
  expect(html).toContain("Run cancelled");
  expect(html).not.toContain("<pre>null</pre>");
});

test("rerun starts with the source version and effective input and offers an editable copy", () => {
  const run = { versionNo: 7, input: { total: 48 } };
  const html = renderToStaticMarkup(
    createElement(RerunForm, { run, busy: false }),
  );
  for (const text of [
    "Rerun version 7 from the trigger",
    "Same input",
    "Edit input",
    "total",
    "48",
    "Start rerun",
  ])
    expect(html).toContain(text);
  for (const status of [
    "failed",
    "cancelled",
    "succeeded",
    "queued",
    "running",
  ]) {
    expect(inspect({ status })).toContain("Rerun");
  }
  const queued = inspect({ status: "queued", rerunOf: "12345678-aaaa" });
  expect(queued).toContain("Rerun of 12345678 from the trigger");
  expect(queued).toContain("Retry delivery");
});

test("rerun input must be valid JSON with an object at the root", () => {
  expect(rerunRequest()).toEqual({});
  expect(rerunRequest("{}")).toEqual({ input: {} });
  expect(rerunRequest('{"total":0,"items":[null,false]}')).toEqual({
    input: { total: 0, items: [null, false] },
  });
  for (const text of [
    "",
    "{",
    "null",
    "42",
    "false",
    "[]",
    '{"n":1e999}',
    JSON.stringify({ value: "\u0000" }),
    `${'{"x":'.repeat(14)}0${"}".repeat(14)}`,
  ]) {
    expect(rerunRequest(text)).toHaveProperty("error");
  }
});

test("Logs opens on the current worker run and offers the run list", () => {
  const html = renderResults({
    view: "logs",
    workflowId: "saved",
    runId: "selected-run",
    panelOpen: true,
    nodes: [],
  });
  expect(html).toContain('aria-label="Workflow runs"');
  expect(html).toContain('aria-label="Refresh logs"');
  expect(html).toContain("Run selected");
});

test("saved events remain inspectable without logging infrastructure or after retention", async () => {
  const { readRunLogs } = await import(
    "../features/workflow-builder/execution-panel/run-logs"
  );
  const { LogEntries } = await import(
    "../features/workflow-builder/execution-panel/RunLogs"
  );
  const original = globalThis.fetch;
  const old = process.env.LOKI_URL;
  process.env.LOKI_URL = "http://loki:3100";
  try {
    for (const empty of [false, true]) {
      globalThis.fetch = async () =>
        empty
          ? Response.json({ data: { result: [] } })
          : new Response(null, { status: 503 });
      const page = await readRunLogs({
        id: "test-run",
        queuedAt: time,
        startedAt: time,
        finishedAt: time,
        status: "failed",
        nodes: [{ ...node, attempts: [attempt] }],
      });
      expect(page.fallback).toBe(empty ? "empty" : "unavailable");
      const html = renderToStaticMarkup(createElement(LogEntries, { page }));
      expect(html).toContain("Showing saved run events");
      expect(html).toContain("Node finished");
      expect(html).toContain("Original rule");
      expect(html).toContain("failed");
      expect(html).not.toContain("Missing value");
    }
  } finally {
    globalThis.fetch = original;
    if (old === undefined) delete process.env.LOKI_URL;
    else process.env.LOKI_URL = old;
  }
});

test("Traces opens on the current run and renders expandable span details", async () => {
  const html = renderResults({
    view: "traces",
    workflowId: "saved",
    runId: "selected-run",
    panelOpen: true,
    nodes: [],
  });
  expect(html).toContain('aria-label="Workflow runs"');
  expect(html).toContain('aria-label="Refresh traces"');
  expect(html).toContain("Run selected");
  const { TraceList } = await import(
    "../features/workflow-builder/execution-panel/RunTraces"
  );
  const trace = {
    id: "a".repeat(32),
    duration: 10,
    startedAt: time,
    spans: [
      {
        id: "a".repeat(16),
        name: "node.execute",
        node: "math",
        attempt: 2,
        status: "failed",
        service: "workflow-worker",
        duration: 5,
        offset: 2,
      },
    ],
  };
  const chart = renderToStaticMarkup(
    createElement(TraceList, { page: { traces: [trace] } }),
  );
  for (const field of [
    "<details",
    "node.execute",
    "math",
    "Attempt 2",
    "failed",
    "workflow-worker",
    "Start +2 ms",
    "End +7 ms",
    'aria-label="failed"',
    "5 ms",
    "width:50%",
    "left:20%",
  ])
    expect(chart).toContain(field);
});

test("empty trace searches are distinct from unavailable Tempo", async () => {
  const { readRunTraces } = await import(
    "../features/workflow-builder/execution-panel/run-traces"
  );
  const { TraceList } = await import(
    "../features/workflow-builder/execution-panel/RunTraces"
  );
  const original = globalThis.fetch;
  const old = process.env.TEMPO_URL;
  process.env.TEMPO_URL = "http://tempo:3200";
  try {
    const run = { id: "test", queuedAt: time };
    globalThis.fetch = async () => Response.json({ traces: [] });
    const page = await readRunTraces(run);
    expect(renderToStaticMarkup(createElement(TraceList, { page }))).toContain(
      "No traces found",
    );
    globalThis.fetch = async () => new Response(null, { status: 503 });
    expect((await readRunTraces(run)).error).toContain("unavailable");
  } finally {
    globalThis.fetch = original;
    if (old === undefined) delete process.env.TEMPO_URL;
    else process.env.TEMPO_URL = old;
  }
});

test("compact execution rows preserve state, duration, version and retry identity", () => {
  const render = (overrides, selected) =>
    renderToStaticMarkup(
      createElement(RunRow, {
        run: {
          id: "12345678-1234-1234-1234-123456789012",
          queuedAt: time,
          versionNo: 4,
          status: "succeeded",
          finishedAt: "2026-12-18T10:00:00.767Z",
          ...overrides,
        },
        selected,
        disabled: false,
        onSelect: () => {},
      }),
    );
  const html = render({ retryOf: "original" }, true);
  for (const value of [
    'aria-pressed="true"',
    'data-state="succeeded"',
    "<time",
    "767 ms",
    "v4",
    "Retry",
    "<code>12345678</code>",
  ])
    expect(html).toContain(value);
  for (const status of ["queued", "running", "failed", "cancelled"]) {
    const row = render(
      { status, rerunOf: "original", finishedAt: null },
      false,
    );
    expect(row).toContain(`data-state="${status}"`);
    expect(row).toContain('aria-pressed="false"');
    expect(row).toContain("Rerun");
    expect(row).not.toContain("NaN");
  }
});

test("only terminal run details can supply a preview snapshot", () => {
  expect(inspect({ status: "running" })).not.toContain("Use for previews");
  expect(inspect({ status: "queued" })).not.toContain("Use for previews");
  expect(inspect({ status: "succeeded" })).toContain("Use for previews");
  expect(inspect({ status: "failed" })).toContain("Use for previews");
});
