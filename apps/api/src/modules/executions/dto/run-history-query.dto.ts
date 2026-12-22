import { ApiPropertyOptional } from "@nestjs/swagger";
import { type RunStatus, runStatuses } from "@workflow/fsm";
import { IsIn, IsISO8601, IsUUID, ValidateIf } from "class-validator";

export class RunHistoryQueryDto {
  @ApiPropertyOptional({ type: String, format: "uuid" })
  @ValidateIf((_, value) => value !== undefined)
  @IsUUID()
  before?: string;
}

export class WorkspaceRunsDto extends RunHistoryQueryDto {
  @ValidateIf((_, v) => v !== undefined) @IsUUID() workflowId?: string;
  @ValidateIf((_, v) => v !== undefined) @IsIn(runStatuses) status?: RunStatus;
  @ValidateIf((_, v) => v !== undefined)
  @IsISO8601({ strict: true })
  from?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsISO8601({ strict: true })
  until?: string;
}

export class AnalyticsDto {
  @IsISO8601({ strict: true }) from!: string;
  @IsISO8601({ strict: true }) until!: string;
}
