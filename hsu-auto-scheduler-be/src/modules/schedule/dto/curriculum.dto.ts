import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class CurriculumDto {
  @Type(() => Number)
  @IsInt()
  @Min(1990)
  @Max(2100)
  admissionYear: number;

  /** 하나만 보내면 배열이 아닌 글자로 온다 */
  @Transform(({ value }: { value: unknown }) =>
    Array.isArray(value) ? (value as unknown[]) : [value],
  )
  @IsArray()
  @ArrayMaxSize(4)
  @IsString({ each: true })
  tracks: string[];
}
