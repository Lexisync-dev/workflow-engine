import { Injectable, NotFoundException } from "@nestjs/common";
import {
  definitions,
  inputPorts,
  type NodeDefinition,
  outputPorts,
} from "@workflow/node-definitions";
@Injectable()
export class NodesService {
  list() {
    return Object.values(definitions).map(
      ({ validate: _, resolvePorts, ...metadata }: NodeDefinition) => ({
        ...metadata,
        inputs: inputPorts(metadata.type),
        ...(resolvePorts ? { outputPorts: outputPorts(metadata.type) } : {}),
      }),
    );
  }
  get(type: string) {
    const node = this.list().find((n) => n.type === type);
    if (!node) throw new NotFoundException("Node type not found.");
    return node;
  }
}
