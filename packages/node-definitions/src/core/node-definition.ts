import type { OutputPort, PlaygroundKind } from "@workflow/types";
import type { NodePort } from "./node-port";
import type { NodeProperty } from "./node-property";
export interface NodeDefinition {
  type: PlaygroundKind;
  category: string;
  properties: NodeProperty[];
  validate(config: Record<string, string>): void;
  version: number;
  ports: NodePort[];
  resolvePorts?(config: Record<string, string>): OutputPort[];
  name: string;
  color: string;
  defaults: Record<string, string>;
  hint: string;
}
