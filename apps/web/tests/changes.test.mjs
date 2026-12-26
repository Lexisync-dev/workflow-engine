import { expect, test } from "bun:test";
import { changes } from "../features/versions/version-diff";

test("version comparison reports changed settings without displaying the values", () => {
  const node = { id: "a", label: "Transform", config: { value: "old" } };
  const draft = { nodes: [node], edges: [] };
  const result = changes(draft, {
    ...draft,
    nodes: [{ ...node, config: { value: "new" } }],
  });
  expect(result).toEqual([
    { kind: "Changed", label: "Transform", fields: ["value"] },
  ]);
});
test("comparison respects named ports and normalizes implicit input ports", () => {
  const edge = { source: "a", target: "b", sourcePort: "yes" };
  const draft = {
    nodes: [
      { id: "a", config: {} },
      { id: "b", config: {} },
    ],
    edges: [edge],
  };
  expect(
    changes(draft, { ...draft, edges: [{ ...edge, targetPort: "in" }] }),
  ).toEqual([]);
  expect(
    changes(draft, { ...draft, edges: [{ ...edge, targetPort: "left" }] }).map(
      (c) => c.kind,
    ),
  ).toEqual(["Removed", "Added"]);
});
