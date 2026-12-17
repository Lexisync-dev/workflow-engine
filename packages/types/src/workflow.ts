export type PlaygroundKind =
  "manual" | "set" | "math" | "condition" | "merge" | "output";

export interface PlaygroundNode {
  id: string;
  kind: PlaygroundKind;
  config: Record<string, string>;
}
export interface PlaygroundEdge {
  source: string;
  target: string;
  sourcePort: string;
}
export interface PlaygroundGraph {
  nodes: PlaygroundNode[];
  edges: PlaygroundEdge[];
}
