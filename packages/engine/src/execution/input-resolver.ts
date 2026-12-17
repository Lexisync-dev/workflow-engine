import type { NodeContext } from "../interfaces/node-context";
export function resolveInputs(
  inputs: Map<string, NodeContext["inputs"]>,
  nodeKey: string,
  rank: (key: string) => number,
) {
  const values = inputs.get(nodeKey) ?? [];
  values.sort((a, b) => rank(a.source) - rank(b.source));
  inputs.delete(nodeKey);
  return values;
}
