import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import type { PlaygroundKind } from "@workflow/contracts";
import { definitions } from "@workflow/node-definitions";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from "class-validator";

class NodeDto {
  @ApiProperty({ type: String }) @Matches(/^[a-zA-Z0-9_-]{1,64}$/) id!: string;
  @ApiProperty({ enum: Object.keys(definitions) })
  @IsIn(Object.keys(definitions))
  kind!: PlaygroundKind;
  @ApiProperty({ type: Object, additionalProperties: { type: "string" } })
  @IsObject()
  config!: Record<string, string>;
}
class DraftNodeDto extends NodeDto {
  @ApiProperty({ type: String }) @IsString() @MaxLength(120) label!: string;
  @ApiProperty({ type: Number }) @IsNumber() @Min(-1e7) @Max(1e7) x!: number;
  @ApiProperty({ type: Number }) @IsNumber() @Min(-1e7) @Max(1e7) y!: number;
}
class EdgeDto {
  @ApiProperty({ type: String }) @IsString() @MaxLength(64) source!: string;
  @ApiProperty({ type: String }) @IsString() @MaxLength(64) target!: string;
  @ApiProperty({ type: String }) @IsString() @MaxLength(64) sourcePort!: string;
}
class EdgesDto {
  @ApiProperty({ type: [EdgeDto] })
  @IsArray()
  @ArrayMaxSize(80)
  @ValidateNested({ each: true })
  @Type(() => EdgeDto)
  edges!: EdgeDto[];
}
export class PreviewDto extends EdgesDto {
  @ApiProperty({ type: [NodeDto] })
  @IsArray()
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => NodeDto)
  nodes!: NodeDto[];
}
export class DraftDto extends EdgesDto {
  @ApiProperty({ type: String })
  @IsString()
  @MaxLength(120)
  @Matches(/\S/)
  name!: string;
  @ApiProperty({ type: [DraftNodeDto] })
  @IsArray()
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => DraftNodeDto)
  nodes!: DraftNodeDto[];
}
export class SaveDraftDto extends DraftDto {
  @ApiProperty({ type: Number }) @IsInt() @Min(1) revision!: number;
}
export class PublishDto {
  @ApiProperty({ type: Number }) @IsInt() @Min(1) revision!: number;
}
export class RerunDto {
  @ApiPropertyOptional({ type: Object, additionalProperties: true })
  @ValidateIf((_, value) => value !== undefined)
  @IsObject()
  input?: Record<string, unknown>;
}
export class HistoryQuery {
  @ApiPropertyOptional({ type: String, format: "uuid" })
  @ValidateIf((_, value) => value !== undefined)
  @IsUUID()
  before?: string;
}
