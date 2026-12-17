import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from "@nestjs/common";
import { ApiBody } from "@nestjs/swagger";
import type { SavedPlayground } from "@workflow/contracts";
import {
  DraftDto,
  PublishDto,
  SaveDraftDto,
} from "../../common/dto/workflow.dto";
import { WorkflowsService } from "./workflows.service";

@Controller("playground")
export class WorkflowsController {
  constructor(
    @Inject(WorkflowsService) private readonly service: WorkflowsService,
  ) {}
  @Get("workflows")
  list() {
    return this.service.list();
  }
  @Get("workflows/:id")
  load(@Param("id", ParseUUIDPipe) id: string): Promise<SavedPlayground> {
    return this.service.load(id);
  }
  @Post("workflows")
  @ApiBody({ type: DraftDto })
  create(@Body() body: DraftDto) {
    return this.service.create(body);
  }
  @Put("workflows/:id")
  @ApiBody({ type: SaveDraftDto })
  save(@Param("id", ParseUUIDPipe) id: string, @Body() body: SaveDraftDto) {
    return this.service.save(id, body);
  }
  @Post("workflows/:id/publish")
  @ApiBody({ type: PublishDto })
  publish(@Param("id", ParseUUIDPipe) id: string, @Body() body: PublishDto) {
    return this.service.publish(id, body.revision);
  }
}
