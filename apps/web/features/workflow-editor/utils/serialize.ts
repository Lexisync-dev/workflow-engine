import type { PlaygroundGraph } from "@workflow/contracts";
import type { Edge } from "@xyflow/react";
import type { Tile } from "./graph";
export function serialize(nodes: Tile[], edges: Edge[]): PlaygroundGraph {
  return {
    nodes: nodes.map(({ id, data: { kind, config } }) => ({
      id,
      kind,
      config,
    })),
    edges: edges.map(({ source, target, sourceHandle }) => ({
      source,
      target,
      sourcePort: sourceHandle ?? "out",
    })),
  };
}
