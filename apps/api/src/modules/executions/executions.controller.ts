import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from "@nestjs/common";
import { ApiBody, ApiQuery } from "@nestjs/swagger";
import { ContinueDto, DebugDto } from "./dto/debug.dto";
import { RerunDto } from "./dto/rerun.dto";
import {
  AnalyticsDto,
  RunHistoryQueryDto,
  WorkspaceRunsDto,
} from "./dto/run-history-query.dto";
import { ExecutionsService } from "./executions.service";
@Controller("playground")
export class ExecutionsController {
  constructor(
    @Inject(ExecutionsService) private readonly service: ExecutionsService,
  ) {}
  @Post("versions/:id/debug") @ApiBody({ type: DebugDto }) debug(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: DebugDto,
  ) {
    return this.service.enqueue(id, body.breakpoints, {
      field: body.field,
      equals: body.equals,
      onFailure: body.onFailure,
    });
  }
  @Post("runs/:id/continue")
  @HttpCode(200)
  @ApiBody({ type: ContinueDto })
  release(@Param("id", ParseUUIDPipe) id: string, @Body() body: ContinueDto) {
    return this.service.release(id, body.nodeKey, body.step, body.failure);
  }
  @Post("versions/:id/runs")
  async enqueue(@Param("id", ParseUUIDPipe) versionId: string) {
    return this.service.enqueue(versionId);
  }
  @Get("analytics") @ApiQuery({ type: AnalyticsDto }) analytics(
    @Query() query: AnalyticsDto,
  ) {
    return this.service.analytics(query.from, query.until);
  }
  @Get("runs")
  @ApiQuery({ type: WorkspaceRunsDto })
  workspace(@Query() query: WorkspaceRunsDto) {
    return this.service.workspace(query);
  }
  @Get("workflows/:id/runs")
  @ApiQuery({ type: RunHistoryQueryDto })
  history(
    @Param("id", ParseUUIDPipe) workflowId: string,
    @Query() query: RunHistoryQueryDto,
  ) {
    return this.service.history(workflowId, query.before);
  }
  @Get("workflows/:id/runs/:runId")
  inspect(
    @Param("id", ParseUUIDPipe) workflowId: string,
    @Param("runId", ParseUUIDPipe) runId: string,
  ) {
    return this.service.inspect(workflowId, runId);
  }
  @Post("workflows/:id/runs/:runId/cancel")
  @HttpCode(200)
  async cancel(
    @Param("id", ParseUUIDPipe) workflowId: string,
    @Param("runId", ParseUUIDPipe) runId: string,
  ) {
    return this.service.cancel(workflowId, runId);
  }
  @Post("workflows/:id/runs/:runId/rerun")
  @ApiBody({ type: RerunDto })
  async rerun(
    @Param("id", ParseUUIDPipe) workflowId: string,
    @Param("runId", ParseUUIDPipe) runId: string,
    @Body() body: RerunDto = {},
  ) {
    return this.service.rerun(workflowId, runId, body);
  }
  @Post("workflows/:id/runs/:runId/retry")
  async retryFailed(
    @Param("id", ParseUUIDPipe) workflowId: string,
    @Param("runId", ParseUUIDPipe) runId: string,
  ) {
    return this.service.retryFailed(workflowId, runId);
  }
  @Get("runs/:id")
  status(@Param("id", ParseUUIDPipe) runId: string) {
    return this.service.status(runId);
  }
  @Post("runs/:id/dispatch")
  async retry(@Param("id", ParseUUIDPipe) runId: string) {
    return this.service.retry(runId);
  }
}
