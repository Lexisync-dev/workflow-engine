import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
} from "@nestjs/common";
import { ScheduleActionSchema } from "@workflow/contracts";
import { Schedules } from "@workflow/triggers";
import { DataSource } from "typeorm";

@Controller("playground/workflows/:id/schedule")
export class SchedulesController {
  private readonly schedules: Schedules;
  constructor(@Inject(DataSource) db: DataSource) {
    this.schedules = new Schedules(db);
  }
  @Get()
  @Header("Cache-Control", "no-store")
  status(@Param("id", ParseUUIDPipe) id: string) {
    return this.schedules.status(id);
  }
  @Post()
  @HttpCode(200)
  change(@Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    const action = ScheduleActionSchema.safeParse(body);
    if (!action.success)
      throw new BadRequestException("Invalid schedule action.");
    return this.schedules.change(id, action.data);
  }
}
