import { expect, test } from "bun:test";
import { restoreDraft } from "../features/versions/restore";

test("restore copies the graph, keeps the workflow name and excludes publication and run identity", () => {
  const current = { id: "w", name: "Current", revision: 6 };
  const graph = {
    nodes: [{ id: "a" }],
    edges: [],
    annotations: [{ id: "note" }],
  };
  const source = {
    ...current,
    ...graph,
    name: "Old",
    published: true,
    versionId: "old",
    runId: "last",
  };
  expect(restoreDraft(current, source)).toEqual({ ...graph, name: "Current" });
  for (const change of [{ id: "other" }, { published: false }, { revision: 5 }])
    expect(() => restoreDraft(current, { ...source, ...change })).toThrow();
});
