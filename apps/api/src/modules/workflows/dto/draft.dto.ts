import { ApiProperty } from "@nestjs/swagger";
import type { CanvasAnnotation } from "@workflow/contracts";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsNumber,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from "class-validator";
import { EdgesDto, NodeDto } from "../../../common/dto/workflow-graph.dto";

class DraftNodeDto extends NodeDto {
  @ApiProperty({ type: String }) @IsString() @MaxLength(120) label!: string;
  @ApiProperty({ type: Number }) @IsNumber() @Min(-1e7) @Max(1e7) x!: number;
  @ApiProperty({ type: Number }) @IsNumber() @Min(-1e7) @Max(1e7) y!: number;
}
export class DraftDto extends EdgesDto {
  @ApiProperty({
    required: false,
    type: [Object],
    description: "Canvas notes and named node groups, stored per version.",
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(40)
  annotations?: CanvasAnnotation[];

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

export class RenameDto {
  @ApiProperty({ type: String })
  @IsString()
  @Matches(/\S/)
  @MaxLength(120)
  name!: string;
  @ApiProperty({ type: Number }) @IsInt() @Min(1) revision!: number;
}

export class OrganizationDto {
  @ApiProperty({ type: Number }) @IsInt() @Min(0) revision!: number;
  @ApiProperty({ type: String }) @IsString() @MaxLength(60) folder!: string;
  @ApiProperty({ type: Boolean }) @IsBoolean() favorite!: boolean;
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(12)
  @IsString({ each: true })
  @Matches(/\S/, { each: true })
  @MaxLength(60, { each: true })
  tags!: string[];
}
export class TemplateDto extends RenameDto {
  @ApiProperty({ type: String })
  @IsString()
  @Matches(/\S/)
  @MaxLength(60)
  category!: string;
}
