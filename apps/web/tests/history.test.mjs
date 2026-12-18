import { expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { RerunForm } from "../app/builder/RerunForm";
import { Results } from "../app/builder/Results";
import { RunInspector } from "../app/builder/RunHistory";
import { rerunRequest } from "../app/builder/rerun-input";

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
    renderToStaticMarkup(
      createElement(Results, {
        workflowId,
        showHistory,
        panelOpen: true,
        nodes: [],
      }),
    );
  const results = render("saved", false);
  expect(results.match(/role="tab"/g)).toHaveLength(2);
  expect(results).toContain("Execution results");
  expect(results).toContain("History");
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
  const html = renderToStaticMarkup(
    createElement(Results, {
      nodes: [],
      runId: "test-run",
      result: {
        status: "cancelled",
        attempts: [],
        output: null,
        durationMs: 35,
      },
    }),
  );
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
