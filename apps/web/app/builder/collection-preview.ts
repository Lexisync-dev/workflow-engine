import { evaluateExpression } from "@workflow/expressions";
import {
  aggregateItems,
  appendItems,
  filterItems,
  type ItemCollection,
  ItemError,
  limitItems,
  loopItems,
  orderedSources,
  readCollection,
  removeDuplicates,
  sortItems,
  splitOut,
} from "@workflow/items";
import {
  aggregateOptions,
  appendOrder,
  checkJson,
  compileFilter,
  compileSort,
  duplicateOptions,
  inputPorts,
  joinPlan,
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

type PreviewProps = Pick<CollectionProps, "node" | "graph">;
type Source = ReturnType<typeof previewSource>;

export function appendBranches({ node, graph }: PreviewProps) {
  return orderedSources(
    graph.edges.filter((edge) => edge.target === node.id),
    appendOrder(node.data.config),
  );
}

// Evaluate only local collection nodes. Memoize shared parents when branches converge.
function namedCollections(
  { node, graph }: PreviewProps,
  evaluate: (node: Tile) => ItemCollection,
) {
  return inputPorts(node.data.kind).map(({ id: port, label }) => {
    const edge = graph.edges.find(
      (e) => e.target === node.id && e.targetHandle === port,
    );
    const parent = graph.nodes.find((n) => n.id === edge?.source);
    if (!parent) throw new ItemError(`Connect the ${label} input.`);
    return { port, value: evaluate(parent) };
  });
}
export function joinPreviewInputs(props: PreviewProps, data: Source) {
  if (data.snapshot) {
    const inputs = data.snapshot.namedInputs?.get(props.node.id);
    if (!inputs?.length) throw new ItemError("No recorded inputs for Join.");
    return inputs.map(({ port, value }) => ({
      port,
      value: readCollection(value),
    }));
  }
  return namedCollections(props, sampleEvaluator(props, data));
}
function sampleOutput(props: PreviewProps, data: Source) {
  return sampleEvaluator(props, data)(props.node);
}
function sampleEvaluator({ node, graph }: PreviewProps, data: Source) {
  const context = previewContext(node.id, data.source, data.override);
  const input = context.json;
  const seen = new Set<string>();
  const cache = new Map<string, ItemCollection>();
  function evaluate(current: Tile): ItemCollection {
    const cached = cache.get(current.id);
    if (cached) return cached;
    if (seen.has(current.id))
      throw new ItemError("Remove the cycle to preview these branches.");
    seen.add(current.id);
    const result = compute(current);
    checkJson(result);
    cache.set(current.id, result);
    return result;
  }
  function compute(current: Tile): ItemCollection {
    const { data } = current;
    if (data.kind === "join")
      return joinPlan(
        data.config,
        namedCollections({ node: current, graph }, evaluate),
      ).output();
    if (data.kind === "append") {
      const branches = appendBranches({ node: current, graph });
      return appendItems(
        branches.map(({ source }) => {
          const parent = graph.nodes.find((n) => n.id === source);
          if (!parent)
            throw new ItemError("Connect a collection to each branch.");
          return evaluate(parent);
        }),
      );
    }
    const incoming = graph.edges.filter((edge) => edge.target === current.id);
    const parent = graph.nodes.find((n) => n.id === incoming[0]?.source);
    if (data.kind === "splitOut" && parent?.data.kind === "manual") {
      const { value, valueMode } = data.config;
      return splitOut(
        valueMode === "expression"
          ? evaluateExpression(value, context)
          : object(input) && Object.hasOwn(input, value)
            ? input[value]
            : undefined,
      );
    }
    const upstream = () => (parent ? evaluate(parent) : readCollection(input));
    switch (data.kind) {
      case "manual":
        return readCollection(input);
      case "sort":
        return sortItems(upstream(), compileSort(data.config));
      case "filter":
        return filterItems(upstream(), compileFilter(data.config));
      case "removeDuplicates":
        return removeDuplicates(upstream(), duplicateOptions(data.config)).out;
      case "aggregate":
        return aggregateItems(upstream(), aggregateOptions(data.config));
      case "loopOverItems":
        return loopItems(upstream(), loopOptions(data.config));
      case "limit":
        return limitItems(upstream(), limitOptions(data.config));
      default:
        throw new ItemError("Use Test or History to preview this branch.");
    }
  }
  return evaluate;
}

export function appendPreview(props: PreviewProps, data: Source) {
  if (data.snapshot)
    return readCollection(data.snapshot.outputs.get(props.node.id) ?? null);
  return sampleOutput(props, data);
}

export function collectionInput({ node, graph }: PreviewProps, data: Source) {
  const input = previewContext(node.id, data.source, data.override).json;
  if (data.snapshot || !object(input)) return readCollection(input);
  const edge = graph.edges.find((e) => e.target === node.id);
  const parent = graph.nodes.find((n) => n.id === edge?.source);
  if (!parent) return readCollection(input);
  return sampleOutput({ node: parent, graph }, data);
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
