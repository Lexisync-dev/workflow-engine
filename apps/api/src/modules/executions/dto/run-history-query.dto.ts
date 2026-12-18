import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsUUID, ValidateIf } from "class-validator";

export class RunHistoryQueryDto {
  @ApiPropertyOptional({ type: String, format: "uuid" })
  @ValidateIf((_, value) => value !== undefined)
  @IsUUID()
  before?: string;
}
