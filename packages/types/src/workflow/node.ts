export type PlaygroundKind =
  | "manual"
  | "webhook"
  | "schedule"
  | "set"
  | "math"
  | "condition"
  | "merge"
  | "output"
  | "httpRequest";

export interface PlaygroundNode {
  id: string;
  kind: PlaygroundKind;
  config: Record<string, string>;
}
export type WorkflowNode = PlaygroundNode & {
  label: string;
  x: number;
  y: number;
};

export interface HttpTarget {
  url: string;
  method: string;
  credentialId: string;
  kind: "bearer" | "apiKey" | null;
  response: "status" | "json";
}
