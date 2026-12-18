import { expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Results } from "../app/builder/Results";
import { RunInspector } from "../app/builder/RunHistory";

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
function inspect(overrides) {
  return renderToStaticMarkup(
    createElement(RunInspector, {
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

test("history is available for saved workflows even without a latest result", () => {
  const render = (workflowId) =>
    renderToStaticMarkup(createElement(Results, { workflowId, nodes: [] }));
  expect(render("saved")).toContain('aria-label="Execution history"');
  expect(render(undefined)).not.toContain('aria-label="Execution history"');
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
