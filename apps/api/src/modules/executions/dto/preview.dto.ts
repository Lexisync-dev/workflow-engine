import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, IsArray, ValidateNested } from "class-validator";
import { EdgesDto, NodeDto } from "../../../common/dto/workflow-graph.dto";

export class PreviewDto extends EdgesDto {
  @ApiProperty({ type: [NodeDto] })
  @IsArray()
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => NodeDto)
  nodes!: NodeDto[];
}
