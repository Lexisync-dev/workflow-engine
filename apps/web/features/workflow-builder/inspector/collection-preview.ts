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
  isTransform,
  joinPlan,
  limitOptions,
  loopOptions,
  object,
  transform,
} from "@workflow/node-definitions";
import {
  previewContext,
  type previewSource,
} from "../expressions/expression-preview";
import type { Draft, Tile } from "../model/graph";

export type CollectionProps = {
  node: Tile;
  graph: Pick<Draft, "nodes" | "edges">;
  change: (rules: string) => void;
};

type PreviewProps = Pick<CollectionProps, "node" | "graph">;
type PreviewValue = ReturnType<typeof previewContext>["json"];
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
  evaluate: (node: Tile) => PreviewValue,
) {
  return inputPorts(node.data.kind).map(({ id: port, label }) => {
    const edge = graph.edges.find(
      (e) => e.target === node.id && e.targetHandle === port,
    );
    const parent = graph.nodes.find((n) => n.id === edge?.source);
    if (!parent) throw new ItemError(`Connect the ${label} input.`);
    return { port, value: readCollection(evaluate(parent)) };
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
  const cache = new Map<string, PreviewValue>();
  function evaluate(current: Tile): PreviewValue {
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
  function compute(current: Tile): PreviewValue {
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
          return readCollection(evaluate(parent));
        }),
      );
    }
    const incoming = graph.edges.filter((edge) => edge.target === current.id);
    const parent = graph.nodes.find((n) => n.id === incoming[0]?.source);
    const source = () => (parent ? evaluate(parent) : input);
    if (isTransform(data.kind))
      return transform(data.kind, data.config, source());
    if (data.kind === "splitOut") {
      const raw = source();
      const { value, valueMode } = data.config;
      return splitOut(
        valueMode === "expression"
          ? evaluateExpression(value, { ...context, json: raw })
          : object(raw) && Object.hasOwn(raw, value)
            ? raw[value]
            : undefined,
      );
    }
    const upstream = () => readCollection(source());
    switch (data.kind) {
      case "manual":
        return input;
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
  return readCollection(sampleOutput(props, data));
}

export function collectionInput(props: PreviewProps, data: Source) {
  return readCollection(transformInput(props, data));
}
export function transformInput({ node, graph }: PreviewProps, data: Source) {
  const input = previewContext(node.id, data.source, data.override).json;
  if (data.snapshot || !object(input)) return input;
  const edge = graph.edges.find((e) => e.target === node.id);
  const parent = graph.nodes.find((n) => n.id === edge?.source);
  if (!parent) return input;
  return sampleOutput({ node: parent, graph }, data);
}

export function collectionFields(input: ItemCollection, arrays = false) {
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
      else if (arrays === Array.isArray(child)) keys.add(path);
    }
  }
  for (const item of input.items.slice(0, 10)) visit(item.json);
  return [...keys];
}
