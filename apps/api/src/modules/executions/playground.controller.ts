import { Body, Controller, Inject, Post } from "@nestjs/common";
import type { PlaygroundGraph } from "@workflow/contracts";
import { PreviewService } from "./services/preview.service";
@Controller("playground")
export class PlaygroundController {
  constructor(
    @Inject(PreviewService) private readonly preview: PreviewService,
  ) {}
  @Post("execute")
  run(@Body() body: PlaygroundGraph) {
    return this.preview.run(body);
  }
}
