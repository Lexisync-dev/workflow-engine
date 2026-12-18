import type { Json, Outputs } from "@workflow/types";

export type { Json, Outputs } from "@workflow/types";
export interface NodeContext {
  /** A private copy of a completed ancestor’s port outputs. */
  getNodeOutput?: (id: string) => Outputs | undefined;
  signal?: AbortSignal;
  runId: string;
  attempt: number;
  nodeKey: string;
  config: Record<string, unknown>;
  input: Json;
  inputs: { port: string; source: string; value: Json }[];
}
export type NodeExecutor = (context: NodeContext) => Outputs | Promise<Outputs>;
export type Executors = Readonly<Record<string, NodeExecutor>>;

export interface WorkflowNode {
  nodeKey: string;
  kind: string;
  config: Record<string, unknown>;
  outgoing: readonly {
    targetKey: string;
    sourcePort: string;
    targetPort: string;
  }[];
}
