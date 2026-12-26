import { expect, test } from "bun:test";
import { splitOut } from "@workflow/items";
import { inputPorts } from "@workflow/node-definitions";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { splitEdge } from "../features/workflow-builder/canvas/edge-insertion";
import {
  historySnapshot,
  testSnapshot,
} from "../features/workflow-builder/expressions/expression-preview";
import {
  collectionInput,
  joinPreviewInputs,
} from "../features/workflow-builder/inspector/collection-preview";
import { JoinSettings } from "../features/workflow-builder/inspector/JoinSettings";
import {
  cleanDraft,
  duplicateGroup,
  fromDraft,
  restore,
  serialize,
  tile,
  toDraft,
  wire,
} from "../features/workflow-builder/model/graph";
import { createBuilderStore } from "../features/workflow-builder/stores/builder-store";
import { BuilderStoreContext } from "../features/workflow-builder/stores/useBuilderStore";
import {
  handleIssue,
  validateCanvas,
} from "../features/workflow-builder/validation/validation";

function fixture() {
  const nodes = ["manual", "splitOut", "splitOut", "join", "sort"].map(
    (kind, i) => tile(kind, String(i), i * 300, 0),
  );
  nodes[0].data.config.json =
    '{"customers":[{"id":1},{"id":2}],"orders":[{"customerId":1,"cost":5}]}';
  nodes[1].data.config.value = "customers";
  nodes[2].data.config.value = "orders";
  const edges = [
    wire("0", "1"),
    wire("0", "2"),
    wire("2", "3", "out", "right"),
    wire("1", "3", "out", "left"),
    wire("3", "4"),
  ];
  return { name: "Join orders", nodes, edges };
}
test("Named ports survive draft serialization, copying and splitting connections", () => {
  const graph = fixture();
  expect(inputPorts("manual")).toEqual([]);
  expect(inputPorts("merge")[0].multiple).toBe(true);
  expect(restore(JSON.stringify(graph))).toEqual(cleanDraft(graph));
  expect(fromDraft(toDraft(graph))).toEqual(cleanDraft(graph));
  expect(serialize(graph).edges[0]).not.toHaveProperty("targetPort");
  expect(serialize(graph).edges[2].targetPort).toBe("right");
  expect(validateCanvas(graph.nodes, graph.edges).valid).toBe(true);
  expect(duplicateGroup(graph, []).edges.map((e) => e.targetHandle)).toEqual(
    graph.edges.map((e) => e.targetHandle),
  );
  const after = splitEdge(graph, graph.edges[2].id, "limit", "out", "recent");
  expect(after.edges[3].targetHandle).toBe("right");
  expect(validateCanvas(after.nodes, after.edges).valid).toBe(true);
});
test("Both inputs can use the same source, with independent edits and duplicate protection", () => {
  const graph = fixture();
  graph.edges.splice(2, 1);
  const store = createBuilderStore(graph);
  const { actions } = store.getState();
  expect(
    handleIssue(
      serialize(graph),
      { nodeId: "3", id: "left", type: "target" },
      { nodeId: "2", id: "out", type: "source" },
    ),
  ).toMatch(/already/);
  expect(actions.connect("1", "3", "out", "right")).toBe(true);
  const current = store.getState();
  expect(new Set(current.edges.map((e) => e.id)).size).toBe(
    current.edges.length,
  );
  expect(actions.connect("2", "3", "out", "right")).toBe(false);
  expect(actions.connect("2", "3", "out", "bad")).toBe(false);
  actions.undo();
  expect(store.getState().edges).toHaveLength(4);
  actions.redo();
  expect(store.getState().edges.at(-1).targetHandle).toBe("right");
});
test("Join shows per-side fields, previews match counts and feeds downstream nodes", () => {
  const graph = fixture();
  const node = graph.nodes[3];
  const html = renderToStaticMarkup(
    createElement(
      BuilderStoreContext.Provider,
      { value: createBuilderStore(graph) },
      createElement(JoinSettings, { node, graph }),
    ),
  );
  expect(html).toContain("1 row · 1 pair");
  expect(html).toContain("Unmatched · Left 1 · Right 0");
  expect(html).toContain('value="cost"');
  expect(
    collectionInput(
      { node: graph.nodes[4], graph },
      { source: graph.nodes[0].data.config.json },
    ),
  ).toEqual(splitOut([{ id: 1, customerId: 1, cost: 5 }]));
});
test("Recorded inputs keep their original sides after graph edits", () => {
  const graph = fixture();
  const left = splitOut([{ id: 9 }]),
    right = splitOut([{ customerId: 9 }]);
  const testData = testSnapshot(serialize(graph), {
    attempts: [
      { nodeKey: "1", status: "succeeded", output: { out: left } },
      { nodeKey: "2", status: "succeeded", output: { out: right } },
      { nodeKey: "3", status: "succeeded" },
    ],
  });
  const history = historySnapshot({
    id: "run",
    versionNo: 1,
    nodes: [
      {
        id: "3",
        inputs: [
          { targetPort: "right", value: right },
          { targetPort: "left", value: left },
        ],
        attempts: [],
      },
    ],
  });
  graph.edges = [];
  for (const snapshot of [testData, history]) {
    const inputs = joinPreviewInputs(
      { node: graph.nodes[3], graph },
      { snapshot },
    );
    expect(inputs.find((i) => i.port === "left").value).toEqual(left);
    expect(inputs.find((i) => i.port === "right").value).toEqual(right);
  }
});
