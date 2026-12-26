import { expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  cleanDraft,
  example,
  tile,
  wire,
} from "../features/workflow-builder/model/graph";
import { NodeStatusBadge } from "../features/workflow-builder/nodes/NodeStatusBadge";
import { nodeStatuses } from "../features/workflow-builder/nodes/node-status";

const attempt = (nodeKey, status, output = null) => ({
  nodeKey,
  status,
  output,
});
const snapshot = (draft, status, ...attempts) =>
  nodeStatuses(draft.nodes, draft.edges, { status, attempts });

test("the current attempt replaces old state and waiting nodes stay pending", () => {
  const graph = example();
  const before = cleanDraft(graph);
  expect(nodeStatuses(graph.nodes, graph.edges).size).toBe(0);
  expect([...snapshot(graph, "queued").values()]).toEqual(
    Array(4).fill("pending"),
  );
  const running = snapshot(
    graph,
    "running",
    attempt("trigger", "succeeded", { out: {} }),
    attempt("check", "failed"),
    attempt("check", "running"),
  );
  expect(Object.fromEntries(running)).toEqual({
    trigger: "succeeded",
    check: "running",
    priority: "pending",
    standard: "pending",
  });
  expect(cleanDraft(graph)).toEqual(before);
  expect(JSON.stringify(graph)).not.toContain("pending");
});

test("inactive ports propagate skips in any order and a live merge still waits for other inputs", () => {
  const graph = example();
  graph.nodes.push(tile("set", "child", 0, 0), tile("merge", "join", 0, 0));
  graph.edges.unshift(
    wire("child", "join"),
    wire("priority", "child"),
    wire("standard", "join"),
  );
  const result = snapshot(
    graph,
    "running",
    attempt("trigger", "succeeded", { out: {} }),
    attempt("check", "succeeded", { no: false }),
  );
  expect(result.get("priority")).toBe("skipped");
  expect(result.get("child")).toBe("skipped");
  expect(result.get("standard")).toBe("pending");
  expect(result.get("join")).toBe("pending");
});

test("terminal runs retain actual outcomes and mark unexecuted nodes skipped", () => {
  const graph = example();
  for (const status of ["failed", "cancelled", "succeeded"]) {
    const result = snapshot(
      graph,
      status,
      attempt("trigger", "succeeded", { out: {} }),
      attempt("check", status),
    );
    expect(result.get("trigger")).toBe("succeeded");
    expect(result.get("check")).toBe(status);
    expect(result.get("standard")).toBe("skipped");
  }
});

test("every node state has a text label and icon", () => {
  for (const status of [
    "running",
    "succeeded",
    "failed",
    "skipped",
    "pending",
    "cancelled",
  ]) {
    const html = renderToStaticMarkup(
      createElement(NodeStatusBadge, { status }),
    );
    expect(html).toContain(`data-state="${status}"`);
    expect(html).toContain(`>${status}</span>`);
    expect(html).toContain("<svg");
  }
});

test("a suspended run highlights only its Wait and keeps downstream nodes pending", () => {
  const nodes = [
    tile("manual", "start", 0, 0),
    tile("wait", "pause", 0, 0),
    tile("output", "end", 0, 0),
  ];
  const states = nodeStatuses(
    nodes,
    [wire("start", "pause"), wire("pause", "end")],
    {
      status: "waiting",
      wait: { nodeKey: "pause" },
      attempts: [attempt("start", "succeeded", { out: {} })],
    },
  );
  expect(Object.fromEntries(states)).toEqual({
    start: "succeeded",
    pause: "waiting",
    end: "pending",
  });
  expect(
    renderToStaticMarkup(createElement(NodeStatusBadge, { status: "waiting" })),
  ).toContain("waiting");
});
