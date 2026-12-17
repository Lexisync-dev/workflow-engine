import { Controller, Get, ServiceUnavailableException } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import type { HealthResponse } from "@workflow/contracts";
import type { DataSource } from "typeorm";

@Controller("health")
export class HealthController {
  constructor(@InjectDataSource() private readonly database: DataSource) {}

  @Get()
  async check(): Promise<HealthResponse> {
    try {
      await this.database.query("SELECT 1");
      return { status: "ok" };
    } catch {
      throw new ServiceUnavailableException("PostgreSQL unavailable.");
    }
  }
}
