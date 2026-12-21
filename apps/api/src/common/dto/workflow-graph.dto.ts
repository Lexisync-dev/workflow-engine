import { ApiProperty } from "@nestjs/swagger";
import type { PlaygroundKind } from "@workflow/contracts";
import { definitions } from "@workflow/node-definitions";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsObject,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from "class-validator";

export class NodeDto {
  @ApiProperty({ type: String }) @Matches(/^[a-zA-Z0-9_-]{1,64}$/) id!: string;
  @ApiProperty({ enum: Object.keys(definitions) })
  @IsIn(Object.keys(definitions))
  kind!: PlaygroundKind;
  @ApiProperty({ type: Object, additionalProperties: { type: "string" } })
  @IsObject()
  config!: Record<string, string>;
}
class EdgeDto {
  @ApiProperty({ type: String }) @IsString() @MaxLength(64) source!: string;
  @ApiProperty({ type: String }) @IsString() @MaxLength(64) target!: string;
  @ApiProperty({ type: String }) @IsString() @MaxLength(64) sourcePort!: string;
  @ApiProperty({ type: String, required: false })
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @MaxLength(64)
  targetPort?: string;
}
export class EdgesDto {
  @ApiProperty({ type: [EdgeDto] })
  @IsArray()
  @ArrayMaxSize(80)
  @ValidateNested({ each: true })
  @Type(() => EdgeDto)
  edges!: EdgeDto[];
}
