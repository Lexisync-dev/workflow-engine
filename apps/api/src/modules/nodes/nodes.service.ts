import { Injectable, NotFoundException } from "@nestjs/common";
import { definitions } from "@workflow/node-definitions";
@Injectable()
export class NodesService {
  list() {
    return Object.values(definitions).map(
      ({ validate: _, ...metadata }) => metadata,
    );
  }
  get(type: string) {
    const node = this.list().find((n) => n.type === type);
    if (!node) throw new NotFoundException("Node type not found.");
    return node;
  }
}
