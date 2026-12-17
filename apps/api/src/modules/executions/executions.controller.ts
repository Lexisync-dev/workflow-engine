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
  history(
    @Param("id", ParseUUIDPipe) id: string,
    @Query("before", new ParseUUIDPipe({ optional: true })) before?: string,
  ) {
    return this.service.history(id, before);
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
  async rerun(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("runId", ParseUUIDPipe) runId: string,
    @Body() body: unknown = {},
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
