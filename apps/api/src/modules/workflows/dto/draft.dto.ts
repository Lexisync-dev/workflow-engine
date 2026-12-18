import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsNumber,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";
import { EdgesDto, NodeDto } from "../../../common/dto/workflow-graph.dto";

class DraftNodeDto extends NodeDto {
  @ApiProperty({ type: String }) @IsString() @MaxLength(120) label!: string;
  @ApiProperty({ type: Number }) @IsNumber() @Min(-1e7) @Max(1e7) x!: number;
  @ApiProperty({ type: Number }) @IsNumber() @Min(-1e7) @Max(1e7) y!: number;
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
