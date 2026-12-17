import type {
  NodeContext,
  Outputs,
  WorkflowNode,
} from "../interfaces/node-context";
export function routeOutputs(
  inputs: Map<string, NodeContext["inputs"]>,
  node: WorkflowNode,
  output: Outputs,
) {
  const { nodeKey } = node;
  for (const { sourcePort, targetKey, targetPort } of node.outgoing) {
    if (!Object.hasOwn(output, sourcePort)) continue;
    const incoming = inputs.get(targetKey) ?? [];
    incoming.push({
      port: targetPort,
      source: nodeKey,
      value: output[sourcePort],
    });
    inputs.set(targetKey, incoming);
  }
}
