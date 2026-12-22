import { ApiProperty } from "@nestjs/swagger";
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsString,
  MaxLength,
  ValidateIf,
} from "class-validator";
export class DebugDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayUnique()
  @ArrayMinSize(1)
  @ArrayMaxSize(40)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  breakpoints!: string[];
}
export class ContinueDto {
  @ApiProperty({ type: Boolean, required: false })
  @ValidateIf((_, v) => v !== undefined)
  @IsBoolean()
  step?: boolean;
  @ApiProperty({ type: String }) @IsString() @MaxLength(120) nodeKey!: string;
}
