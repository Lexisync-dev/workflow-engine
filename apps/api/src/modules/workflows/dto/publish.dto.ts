import { ApiProperty } from "@nestjs/swagger";
import { IsInt, Min } from "class-validator";

export class PublishDto {
  @ApiProperty({ type: Number }) @IsInt() @Min(1) revision!: number;
}
