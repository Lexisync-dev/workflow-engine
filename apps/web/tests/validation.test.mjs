import { expect, test } from "bun:test";
import { connectionIssue } from "@workflow/contracts";
import { ReactFlowProvider } from "@xyflow/react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Inspector } from "../features/workflow-builder/inspector/Nodes";
import {
  example,
  serialize,
  tile,
  wire,
} from "../features/workflow-builder/model/graph";
import { orderStarter } from "../features/workflow-builder/model/order-starter";
import { createBuilderStore } from "../features/workflow-builder/stores/builder-store";
import { GraphValidation } from "../features/workflow-builder/validation/GraphValidation";
import {
  handleIssue,
  validateCanvas,
} from "../features/workflow-builder/validation/validation";

test("both starter graphs pass, including merge branches and upstream expressions", () => {
  for (const { nodes, edges } of [example(), orderStarter()])
    expect(validateCanvas(nodes, edges).issues).toEqual([]);
});

test("dragging either way enforces port direction, unique links and single inputs", () => {
  const draft = example();
  draft.nodes.push(tile("output", "end", 0, 0), tile("merge", "join", 0, 0));
  draft.edges.push(wire("check", "join", "yes"));
  const graph = serialize(draft);
  const check = (source, target, sourcePort = "out") =>
    connectionIssue(graph, { source, target, sourcePort });
  expect(check("trigger", "missing")).toMatch(/existing/);
  expect(check("priority", "priority")).toMatch(/itself/);
  expect(check("priority", "trigger")).toMatch(/trigger/);
  expect(check("end", "join")).toMatch(/output node/);
  expect(check("check", "end")).toMatch(/port/);
  expect(check("trigger", "check")).toMatch(/already/);
  expect(check("trigger", "priority")).toMatch(/Merge/);
  expect(check("check", "join", "no")).toBeUndefined();
  const input = { nodeId: "join", type: "target", id: "in" };
  expect(handleIssue(graph, input, input)).toMatch(/output to an input/);
  expect(
    handleIssue(graph, input, { nodeId: "check", type: "source", id: "yes" }),
  ).toMatch(/already/);
});

test("cycles cannot enter history and imported cycles mark their edges", () => {
  const nodes = [tile("set", "a", 0, 0), tile("set", "b", 0, 0)];
  const edges = [wire("a", "b")];
  const store = createBuilderStore({ name: "Cycle", nodes, edges });
  const before = store.getState();
  expect(before.actions.connect("b", "a", "out")).toBe(false);
  expect(store.getState()).toBe(before);
  const cycle = [...edges, wire("b", "a")];
  const result = validateCanvas(nodes, cycle);
  expect(result.canSave).toBe(false);
  expect(result.invalidEdges).toEqual(new Set(cycle.map((e) => e.id)));
});

test("disconnected drafts are saveable and validation follows undo and redo", () => {
  const store = createBuilderStore(example());
  const { actions } = store.getState();
  const validate = () =>
    validateCanvas(store.getState().nodes, store.getState().edges);
  actions.addNode(tile("output", "end", 0, 0));
  expect(validate().byNode.get("end")[0]).toMatch(/Connect/);
  expect(validate().canSave).toBe(true);
  expect(actions.connect("priority", "end", "out")).toBe(true);
  expect(validate().valid).toBe(true);
  actions.undo();
  expect(validate().valid).toBe(false);
  actions.redo();
  expect(validate().valid).toBe(true);
});

test("configuration errors and references to siblings block execution only", () => {
  const { nodes, edges } = example();
  nodes[0].data.config.json = "{";
  Object.assign(nodes[2].data.config, {
    valueMode: "expression",
    value: "{{ $node['standard'].json.total }}",
  });
  const issues = validateCanvas(nodes, edges);
  expect(issues.canSave).toBe(true);
  expect([...issues.byNode.keys()]).toEqual(["trigger", "priority"]);
  nodes[0].data.config.json = "{}";
  nodes[2].data.config.value = "{{ $node['trigger'].json.total }}";
  expect(validateCanvas(nodes, edges).valid).toBe(true);
});

test("trigger requirements differ from structural limits", () => {
  expect(validateCanvas([], [])).toMatchObject({ valid: false, canSave: true });
  const { nodes, edges } = example();
  nodes.push(tile("manual", "another", 0, 0));
  expect(validateCanvas(nodes, edges).issues[0].message).toMatch(/exactly one/);
  expect(validateCanvas(Array(41).fill(nodes[0]), []).canSave).toBe(false);
  expect(validateCanvas(nodes, Array(81).fill(edges[0])).canSave).toBe(false);
});

test("canvas status and inspector present the same live validation results", () => {
  const { nodes, edges } = example();
  const render = (validation) =>
    renderToStaticMarkup(
      createElement(
        ReactFlowProvider,
        null,
        createElement(GraphValidation, { nodes, validation }),
      ),
    );
  expect(render(validateCanvas(nodes, edges))).toContain("Valid graph");
  const validation = validateCanvas(nodes, edges.slice(1));
  expect(render(validation)).toContain("Review 1 workflow issue");
  const issues = validation.byNode.get("check");
  expect(
    renderToStaticMarkup(createElement(Inspector, { node: nodes[1], issues })),
  ).toContain("Connect this node");
});

test("connection preview marks pending, allowed and blocked drops without intercepting pointer events", async () => {
  const { ConnectionPreview } = await import(
    "../features/workflow-builder/canvas/ConnectionPreview"
  );
  for (const connectionStatus of [null, "valid", "invalid"]) {
    const html = renderToStaticMarkup(
      createElement(
        "svg",
        null,
        createElement(ConnectionPreview, {
          fromX: 5,
          fromY: 25,
          fromPosition: "right",
          toX: 300,
          toY: 90,
          toPosition: "left",
          connectionStatus,
        }),
      ),
    );
    expect(html).toContain(`data-validity="${connectionStatus ?? "pending"}"`);
    expect(html).toContain('pointer-events="none"');
    expect(html).toContain('cx="300"');
    expect(html).not.toContain("NaN");
  }
});

import { diagnostics } from "../features/workflow-builder/validation/diagnostics";

test("diagnostics distinguish disconnected branches, revoked credentials and HTTP policy", () => {
  const graph = {
    nodes: [
      { id: "a", kind: "manual", config: {} },
      { id: "b", kind: "httpRequest", config: { credentialId: "old" } },
    ],
    edges: [],
  };
  expect(
    diagnostics(graph, { enabled: true, credentials: [] }, []),
  ).toHaveLength(3);
  graph.edges.push({ source: "a", target: "b" });
  expect(diagnostics(graph)).toEqual([]);
});
