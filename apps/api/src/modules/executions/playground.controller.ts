import { Body, Controller, Inject, Post } from "@nestjs/common";
import { ApiBody } from "@nestjs/swagger";
import { PreviewDto } from "./dto/preview.dto";
import { WorkflowPreviewService } from "./services/workflow-preview.service";
@Controller("playground")
export class PlaygroundController {
  constructor(
    @Inject(WorkflowPreviewService)
    private readonly preview: WorkflowPreviewService,
  ) {}
  @Post("execute")
  @ApiBody({ type: PreviewDto })
  run(@Body() body: PreviewDto) {
    return this.preview.run(body);
  }
}
