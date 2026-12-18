import { expect, test } from "bun:test";
import { validateNode } from "@workflow/node-definitions";
import {
  localEntries,
  newPrefix,
  readDraft,
  storageKey,
  templates,
} from "../features/workflow-editor/utils/drafts";
import { starter } from "../features/workflow-editor/utils/layout";
import { serialize } from "../features/workflow-editor/utils/serialize";
import { filterEntries } from "../features/workflow-library/library";

test("name filtering preserves server order and sorting never mutates it", () => {
  const entries = [
    { id: "a", name: "Order 10" },
    { id: "b", name: "order 2" },
    { id: "c", name: "Invoices" },
  ];
  expect(
    filterEntries(entries, " ORDER ", "ascending").map((item) => item.id),
  ).toEqual(["b", "a"]);
  expect(filterEntries(entries, "order", "recent")).toEqual(
    entries.slice(0, 2),
  );
  expect(filterEntries(entries, "other", "descending")).toEqual([]);
  expect(entries[0].id).toBe("a");
});
test("blank and template graphs are independent and use valid node settings", () => {
  expect(starter(false)).toEqual({ nodes: [], edges: [] });
  for (const template of Object.keys(templates)) {
    const { nodes, edges } = starter(false, template);
    const portrait = starter(true, template);
    expect(serialize(nodes, edges)).toEqual(
      serialize(portrait.nodes, portrait.edges),
    );
    expect(nodes.filter((node) => node.data.kind === "manual")).toHaveLength(1);
    for (const node of serialize(nodes, edges).nodes) validateNode(node, false);
    nodes[0].data.config.json = "changed";
    expect(starter(false, template).nodes[0].data.config.json).not.toBe(
      "changed",
    );
  }
});
test("recovery separates scratch, saved edits and new drafts and skips malformed entries", () => {
  const id = crypto.randomUUID();
  const draft = JSON.stringify({ ...starter(false, "orders"), dirty: true });
  const records = new Map([
    [storageKey, draft],
    [`${storageKey}:${id}`, draft],
    [newPrefix + id, draft],
    [`${newPrefix}../invalid`, draft],
    [newPrefix + crypto.randomUUID(), "{"],
    [
      `${storageKey}:${crypto.randomUUID()}`,
      JSON.stringify({ ...starter(false), dirty: false }),
    ],
    ["unrelated", draft],
  ]);
  const storage = {
    length: records.size,
    key: (index) => [...records.keys()][index],
    getItem: (key) => records.get(key),
  };
  expect(localEntries(storage).map((entry) => entry.href)).toEqual([
    "/playground",
    `/workflows/${id}`,
    `/workflows/new?draft=${id}`,
  ]);
  expect(readDraft('{"nodes":[{}],"edges":[]}')).toBeNull();
});
