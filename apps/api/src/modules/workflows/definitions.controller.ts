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
import { DefinitionsService } from "./definitions.service";
@Controller("playground")
export class DefinitionsController {
  constructor(
    @Inject(DefinitionsService) private readonly service: DefinitionsService,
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
    @Body() body: PlaygroundDraft & Revision,
  ) {
    return this.service.save(id, body);
  }
  @Post("workflows/:id/publish")
  publish(
    @Param("id", ParseUUIDPipe) id: string,
    @Body("revision") revision: number,
  ) {
    return this.service.publish(id, revision);
  }
}
