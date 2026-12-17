import { Controller, Get, Inject, Param } from "@nestjs/common";
import { NodesService } from "./nodes.service";
@Controller("api/v1/nodes")
export class NodesController {
  constructor(@Inject(NodesService) private readonly nodes: NodesService) {}
  @Get() list() {
    return this.nodes.list();
  }
  @Get(":type") get(@Param("type") type: string) {
    return this.nodes.get(type);
  }
}
