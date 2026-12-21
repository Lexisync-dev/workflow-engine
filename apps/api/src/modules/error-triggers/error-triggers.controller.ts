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
import { TriggerActionSchema } from "@workflow/contracts";
import { ErrorTriggers } from "@workflow/triggers";
import { DataSource } from "typeorm";

@Controller("playground/workflows/:id/error-trigger")
export class ErrorTriggersController {
  private readonly triggers: ErrorTriggers;
  constructor(@Inject(DataSource) db: DataSource) {
    this.triggers = new ErrorTriggers(db);
  }
  @Get()
  @Header("Cache-Control", "no-store")
  status(@Param("id", ParseUUIDPipe) id: string) {
    return this.triggers.status(id);
  }
  @Post()
  @HttpCode(200)
  change(@Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    const action = TriggerActionSchema.safeParse(body);
    if (!action.success)
      throw new BadRequestException("Invalid error trigger action.");
    return this.triggers.change(id, action.data);
  }
}
