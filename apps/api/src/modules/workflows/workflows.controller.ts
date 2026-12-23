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
import { httpTargets } from "@workflow/orchestrator";
import {
  DraftDto,
  OrganizationDto,
  RenameDto,
  SaveDraftDto,
  TemplateDto,
} from "./dto/draft.dto";
import { PublishDto } from "./dto/publish.dto";
import { WorkflowsService } from "./workflows.service";

@Controller("playground")
export class WorkflowsController {
  constructor(
    @Inject(WorkflowsService) private readonly service: WorkflowsService,
  ) {}
  @Get("dependencies") dependencies() {
    return this.service.dependencies();
  }
  @Get("templates") templates() {
    return this.service.templates();
  }
  @Get("templates/:id") template(@Param("id", ParseUUIDPipe) id: string) {
    return this.service.template(id);
  }
  @Post("templates/:id/remove") removeTemplate(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.service.removeTemplate(id);
  }
  @Post("workflows/:id/templates")
  @ApiBody({ type: TemplateDto })
  createTemplate(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: TemplateDto,
  ) {
    return this.service.createTemplate(id, body);
  }
  @Get("http-targets")
  targets() {
    return { targets: httpTargets() };
  }
  @Get("workflows")
  list() {
    return this.service.list();
  }
  @Get("workflows/:id")
  load(
    @Param("id", ParseUUIDPipe) workflowId: string,
  ): Promise<SavedPlayground> {
    return this.service.load(workflowId);
  }
  @Get("workflows/:id/deliveries") deliveries(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.service.deliveries(id);
  }
  @Get("workflows/:id/versions")
  history(@Param("id", ParseUUIDPipe) workflowId: string) {
    return this.service.history(workflowId);
  }
  @Get("workflows/:id/versions/:versionId")
  snapshot(
    @Param("id", ParseUUIDPipe) workflowId: string,
    @Param("versionId", ParseUUIDPipe) versionId: string,
  ) {
    return this.service.snapshot(workflowId, versionId);
  }
  @Post("workflows")
  @ApiBody({ type: DraftDto })
  create(@Body() body: DraftDto) {
    return this.service.create(body);
  }
  @Put("workflows/:id/organization")
  @ApiBody({ type: OrganizationDto })
  organize(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: OrganizationDto,
  ) {
    return this.service.organize(id, body);
  }
  @Put("workflows/:id/name")
  @ApiBody({ type: RenameDto })
  rename(@Param("id", ParseUUIDPipe) id: string, @Body() body: RenameDto) {
    return this.service.rename(id, body.name, body.revision);
  }
  @Put("workflows/:id")
  @ApiBody({ type: SaveDraftDto })
  save(
    @Param("id", ParseUUIDPipe) workflowId: string,
    @Body() body: SaveDraftDto,
  ) {
    return this.service.save(workflowId, body);
  }
  @Post("workflows/:id/publish")
  @ApiBody({ type: PublishDto })
  publish(
    @Param("id", ParseUUIDPipe) workflowId: string,
    @Body() body: PublishDto,
  ) {
    return this.service.publish(workflowId, body.revision);
  }
}
