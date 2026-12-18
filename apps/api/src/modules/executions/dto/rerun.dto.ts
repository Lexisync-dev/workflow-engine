import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsObject, ValidateIf } from "class-validator";

export class RerunDto {
  @ApiPropertyOptional({ type: Object, additionalProperties: true })
  @ValidateIf((_, value) => value !== undefined)
  @IsObject()
  input?: Record<string, unknown>;
}
