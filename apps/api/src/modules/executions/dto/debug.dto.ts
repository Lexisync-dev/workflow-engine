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
  @ArrayMinSize(0)
  @ArrayMaxSize(40)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  breakpoints!: string[];
  @ApiProperty({ required: false, type: String })
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @MaxLength(120)
  field?: string;
  @ApiProperty({ required: false, type: String })
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @MaxLength(256)
  equals?: string;
  @ApiProperty({ required: false, type: Boolean })
  @ValidateIf((_, v) => v !== undefined)
  @IsBoolean()
  onFailure?: boolean;
}
export class ContinueDto {
  @ApiProperty({ type: Boolean, required: false })
  @ValidateIf((_, v) => v !== undefined)
  @IsBoolean()
  step?: boolean;
  @ApiProperty({ required: false, type: Boolean })
  @ValidateIf((_, v) => v !== undefined)
  @IsBoolean()
  failure?: boolean;
  @ApiProperty({ type: String }) @IsString() @MaxLength(120) nodeKey!: string;
}
