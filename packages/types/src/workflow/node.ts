export type PlaygroundKind =
  | "manual"
  | "webhook"
  | "errorTrigger"
  | "schedule"
  | "set"
  | "math"
  | "splitOut"
  | "filter"
  | "sort"
  | "limit"
  | "removeDuplicates"
  | "groupBy"
  | "flatten"
  | "dateTime"
  | "text"
  | "aggregate"
  | "loopOverItems"
  | "wait"
  | "condition"
  | "switch"
  | "join"
  | "append"
  | "merge"
  | "stopAndError"
  | "respondToWebhook"
  | "output"
  | "httpRequest";

export interface OutputPort {
  id: string;
  label: string;
  color?: string;
}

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
