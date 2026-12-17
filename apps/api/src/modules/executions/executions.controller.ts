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
import { HistoryQuery, RerunDto } from "../../common/dto/workflow.dto";
import { ExecutionsService } from "./executions.service";
@Controller("playground")
export class ExecutionsController {
  constructor(
    @Inject(ExecutionsService) private readonly service: ExecutionsService,
  ) {}
  @Post("versions/:id/runs")
  async enqueue(@Param("id", ParseUUIDPipe) id: string) {
    return this.service.enqueue(id);
  }
  @Get("workflows/:id/runs")
  @ApiQuery({ type: HistoryQuery })
  history(
    @Param("id", ParseUUIDPipe) id: string,
    @Query() query: HistoryQuery,
  ) {
    return this.service.history(id, query.before);
  }
  @Get("workflows/:id/runs/:runId")
  inspect(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("runId", ParseUUIDPipe) runId: string,
  ) {
    return this.service.inspect(id, runId);
  }
  @Post("workflows/:id/runs/:runId/cancel")
  @HttpCode(200)
  async cancel(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("runId", ParseUUIDPipe) runId: string,
  ) {
    return this.service.cancel(id, runId);
  }
  @Post("workflows/:id/runs/:runId/rerun")
  @ApiBody({ type: RerunDto })
  async rerun(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("runId", ParseUUIDPipe) runId: string,
    @Body() body: RerunDto = {},
  ) {
    return this.service.rerun(id, runId, body);
  }
  @Post("workflows/:id/runs/:runId/retry")
  async retryFailed(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("runId", ParseUUIDPipe) runId: string,
  ) {
    return this.service.retryFailed(id, runId);
  }
  @Get("runs/:id")
  status(@Param("id", ParseUUIDPipe) id: string) {
    return this.service.status(id);
  }
  @Post("runs/:id/dispatch")
  async retry(@Param("id", ParseUUIDPipe) id: string) {
    return this.service.retry(id);
  }
}
