import type { PlaygroundEdge } from "./edge";
import type { PlaygroundNode, WorkflowNode } from "./node";
export interface PlaygroundGraph {
  nodes: PlaygroundNode[];
  edges: PlaygroundEdge[];
}
export interface WorkflowDefinition extends PlaygroundGraph {
  nodes: WorkflowNode[];
}
