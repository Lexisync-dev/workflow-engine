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
import type {
  PlaygroundDraft,
  Revision,
  SavedPlayground,
} from "@workflow/contracts";
import { RevisionPipe } from "../../common/pipes/revision.pipe";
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
  create(@Body() body: PlaygroundDraft) {
    return this.service.create(body);
  }
  @Put("workflows/:id")
  save(
    @Param("id", ParseUUIDPipe) id: string,
    @Body(RevisionPipe) body: PlaygroundDraft & Revision,
  ) {
    return this.service.save(id, body);
  }
  @Post("workflows/:id/publish")
  publish(
    @Param("id", ParseUUIDPipe) id: string,
    @Body(RevisionPipe) body: Revision,
  ) {
    return this.service.publish(id, body.revision);
  }
}
