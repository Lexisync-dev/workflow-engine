import { Body, Controller, Inject, Post } from "@nestjs/common";
import { ApiBody } from "@nestjs/swagger";
import { PreviewDto } from "../../common/dto/workflow.dto";
import { PreviewService } from "./services/preview.service";
@Controller("playground")
export class PlaygroundController {
  constructor(
    @Inject(PreviewService) private readonly preview: PreviewService,
  ) {}
  @Post("execute")
  @ApiBody({ type: PreviewDto })
  run(@Body() body: PreviewDto) {
    return this.preview.run(body);
  }
}
