import { expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  duplicateGroup,
  example,
  tile,
  wire,
} from "../features/workflow-builder/model/graph";
import { ActionButtons } from "../features/workflow-builder/nodes/NodeActions";
import {
  edgeStatuses,
  nodeStatuses,
} from "../features/workflow-builder/nodes/node-status";

test("edges into the same merge follow emitted ports, even for falsy outputs", () => {
  const edges = [wire("check", "merge", "yes"), wire("check", "merge", "no")];
  const nodes = [
    tile("condition", "check", 0, 0),
    tile("merge", "merge", 300, 0),
  ];
  const result = {
    status: "running",
    attempts: [
      { nodeKey: "check", status: "succeeded", output: { no: false } },
    ],
  };
  const routes = () =>
    edgeStatuses(edges, nodeStatuses(nodes, edges, result), result);
  expect(edgeStatuses(edges, new Map()).size).toBe(0);
  expect([...routes().values()]).toEqual(["skipped", "pending"]);
  for (const status of ["running", "succeeded", "failed", "cancelled"]) {
    result.attempts.push({ nodeKey: "merge", status });
    expect([...routes().values()]).toEqual(["skipped", status]);
  }
});

test("unresolved sources and inactive paths never show a live signal", () => {
  const { nodes, edges } = example();
  const result = {
    status: "running",
    attempts: [{ nodeKey: "trigger", status: "running" }],
  };
  expect(
    edgeStatuses(edges, nodeStatuses(nodes, edges, result), result).size,
  ).toBe(0);
  result.status = "failed";
  result.attempts[0].status = "failed";
  expect([
    ...edgeStatuses(edges, nodeStatuses(nodes, edges, result), result).values(),
  ]).toEqual(["skipped", "skipped", "skipped"]);
});

test("node tools label their target and omit duplicate on the trigger", () => {
  for (const manual of [true, false]) {
    const html = renderToStaticMarkup(
      createElement(ActionButtons, { manual, id: "a", label: "Order" }),
    );
    for (const name of ["Edit", "Focus", "Delete"])
      expect(html).toContain(`aria-label="${name} Order"`);
    expect(html.includes("Duplicate Order")).toBe(!manual);
  }
});

test("a copy keeps independent config and avoids occupied slots", () => {
  const { nodes } = example();
  const source = nodes[2];
  const [copy] = duplicateGroup(
    { nodes: [source], edges: [] },
    nodes,
    () => "copy",
  ).nodes;
  expect(copy.id).toBe("copy");
  expect(copy.position.y).toBe(384);
  expect(copy.data.label).toBe("Priority order copy");
  expect(copy.data.config).toEqual(source.data.config);
  expect(copy.data.config).not.toBe(source.data.config);
});
