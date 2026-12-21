export interface PlaygroundEdge {
  source: string;
  target: string;
  sourcePort: string;
  targetPort?: string | undefined;
}
export type WorkflowEdge = PlaygroundEdge;
