import { expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  insertReference,
  referenceOptions,
} from "../features/workflow-builder/expressions/expression-editor";
import { Inspector } from "../features/workflow-builder/inspector/Nodes";
import { tile } from "../features/workflow-builder/model/graph";
import { createBuilderStore } from "../features/workflow-builder/stores/builder-store";
import { BuilderStoreContext } from "../features/workflow-builder/stores/useBuilderStore";

test("reference menu includes only connected upstream nodes with stable IDs", () => {
  const nodes = ["a", "b", "c", "d", "other"].map((id) =>
    tile("set", id, 0, 0, "Same label"),
  );
  const edges = [
    { source: "a", target: "b" },
    { source: "b", target: "c" },
    { source: "c", target: "d" },
  ];
  const { options, ancestors } = referenceOptions("c", { nodes, edges });
  expect(ancestors).toEqual(["b", "a"]);
  expect(options.map((o) => o.value)).toEqual([
    "{{ $json }}",
    "{{ $execution.id }}",
    "{{ $node['b'].json }}",
    "{{ $node['a'].json }}",
  ]);
  expect(
    referenceOptions("c", {
      nodes,
      edges: [...edges, { source: "missing", target: "c" }],
    }).options,
  ).toEqual(options.slice(0, 2));
});

test("insert preserves surrounding text, replaces selection and positions the caret for paths", () => {
  const result = insertReference("Cost: OLD USD", "{{ $json }}", 6, 9);
  expect(result.text).toBe("Cost: {{ $json }} USD");
  expect(result.text.slice(0, result.caret)).toBe("Cost: {{ $json");
  const node = insertReference("A B", "{{ $node['a'].json }}", 2);
  expect(node.text.slice(node.caret)).toBe(" }}B");
  const run = insertReference("Run ", "{{ $execution.id }}");
  expect(run.text).toBe("Run {{ $execution.id }}");
  expect(run.caret).toBe(run.text.length);
});

test("only opted-in fields get a multiline expression editor and reference menu", () => {
  for (const kind of ["set", "math", "condition"]) {
    const node = tile(kind, "test", 0, 0);
    const graph = { name: "Draft", nodes: [node], edges: [] };
    const store = createBuilderStore(graph);
    const render = () =>
      renderToStaticMarkup(
        createElement(
          BuilderStoreContext.Provider,
          { value: store },
          createElement(Inspector, { node, graph }),
        ),
      );
    expect(render()).not.toContain("Insert reference");
    node.data.config.valueMode = "expression";
    expect(render()).toContain("Insert reference");
    expect(render()).toContain("Live preview");
    expect(render()).toContain("Sample input JSON");
  }
});
