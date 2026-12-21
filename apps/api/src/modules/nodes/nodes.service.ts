import { Injectable, NotFoundException } from "@nestjs/common";
import {
  definitions,
  type NodeDefinition,
  outputPorts,
} from "@workflow/node-definitions";
@Injectable()
export class NodesService {
  list() {
    return Object.values(definitions).map(
      ({ validate: _, resolvePorts, ...metadata }: NodeDefinition) =>
        resolvePorts
          ? { ...metadata, outputPorts: outputPorts(metadata.type) }
          : metadata,
    );
  }
  get(type: string) {
    const node = this.list().find((n) => n.type === type);
    if (!node) throw new NotFoundException("Node type not found.");
    return node;
  }
}
