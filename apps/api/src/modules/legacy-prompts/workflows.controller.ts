import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
} from "@nestjs/common";
import { WorkflowsService } from "./workflows.service";

@Controller("workflows")
export class WorkflowsController {
  constructor(
    @Inject(WorkflowsService) private readonly workflows: WorkflowsService,
  ) {}
  @Get()
  list() {
    return this.workflows.list();
  }
  @Get(":id")
  get(@Param("id") id: string) {
    return this.workflows.get(id);
  }
  @Post()
  create(@Body() body: unknown) {
    return this.workflows.create(body);
  }
  @Patch(":id")
  update(@Param("id") id: string, @Body() body: unknown) {
    return this.workflows.update(id, body);
  }
  @Delete(":id")
  @HttpCode(204)
  remove(@Param("id") id: string) {
    return this.workflows.remove(id);
  }
}
