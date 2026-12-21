import { evaluateExpression } from "@workflow/expressions";
import {
  aggregateItems,
  filterItems,
  type ItemCollection,
  limitItems,
  loopItems,
  readCollection,
  removeDuplicates,
  sortItems,
  splitOut,
} from "@workflow/items";
import {
  aggregateOptions,
  checkJson,
  compileFilter,
  compileSort,
  duplicateOptions,
  limitOptions,
  loopOptions,
  object,
} from "@workflow/node-definitions";
import { previewContext, type previewSource } from "./expression-preview";
import type { Draft, Tile } from "./graph";

export type CollectionProps = {
  node: Tile;
  graph: Pick<Draft, "nodes" | "edges">;
  change: (rules: string) => void;
};

// Only simulate a linear, local chain. Recorded data always refers to the
// selected node's original input, independent of later graph edits.
export function collectionInput(
  { node, graph }: Pick<CollectionProps, "node" | "graph">,
  data: ReturnType<typeof previewSource>,
) {
  const context = previewContext(node.id, data.source, data.override);
  const input = context.json;
  if (data.snapshot || !object(input)) return readCollection(input);
  const chain: Tile[] = [];
  let current = node;
  for (let step = 0; step < graph.nodes.length; step++) {
    const incoming = graph.edges.filter((e) => e.target === current.id);
    if (incoming.length !== 1) break;
    const parent = graph.nodes.find((n) => n.id === incoming[0].source);
    if (!parent) break;
    if (parent.data.kind === "manual" && current.data.kind === "splitOut") {
      const { value, valueMode } = current.data.config;
      let result = splitOut(
        valueMode === "expression"
          ? evaluateExpression(value, context)
          : Object.hasOwn(input, value)
            ? input[value]
            : undefined,
      );
      checkJson(result);
      for (const { data } of chain.reverse()) {
        switch (data.kind) {
          case "sort":
            result = sortItems(result, compileSort(data.config));
            break;
          case "filter":
            result = filterItems(result, compileFilter(data.config));
            break;
          case "removeDuplicates":
            result = removeDuplicates(
              result,
              duplicateOptions(data.config),
            ).out;
            break;
          case "aggregate":
            result = aggregateItems(result, aggregateOptions(data.config));
            break;
          case "loopOverItems":
            result = loopItems(result, loopOptions(data.config));
            break;
          case "limit":
            result = limitItems(result, limitOptions(data.config));
            break;
        }
      }
      return result;
    }
    if (current.data.kind === "splitOut") break;
    if (
      [
        "filter",
        "sort",
        "limit",
        "removeDuplicates",
        "aggregate",
        "loopOverItems",
      ].includes(parent.data.kind)
    )
      chain.push(parent);
    else if (parent.data.kind !== "splitOut") break;
    current = parent;
  }
  return readCollection(input);
}

export function collectionFields(input: ItemCollection) {
  const keys = new Set(["{{ $item }}", "{{ $index }}"]);
  function visit(value: unknown, prefix = "") {
    if (!object(value) || keys.size >= 50) return;
    for (const [key, child] of Object.entries(value)) {
      if (keys.size >= 50) break;
      if (
        !/^[a-zA-Z_$][\w$]*$/.test(key) ||
        ["constructor", "__proto__", "prototype"].includes(key)
      )
        continue;
      const path = prefix + key;
      if (object(child)) visit(child, `${path}.`);
      else if (!Array.isArray(child)) keys.add(path);
    }
  }
  for (const item of input.items.slice(0, 10)) visit(item.json);
  return [...keys];
}
