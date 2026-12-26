import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { DayOrNightEnum } from 'src/common/enums/day_or_night.enum';
import { WeekdayEnum } from 'src/common/enums/weekday.enum';

/** 채울 학점의 종류. 화면의 "전필 3학점" 같은 줄 하나다 */
export const FILL_KINDS = [
  'BASIC', // 전공기초
  'REQUIRED', // 전공필수
  'ELECTIVE', // 전공선택
  'MAJOR', // 그 트랙의 전공 아무거나
  'GENERAL_REQUIRED', // 정해진 교양필수 과목 (names)
  'GENERAL_SELECTIVE', // 선택필수교양
  'GENERAL', // 교양 아무거나
  'FREE', // 자유선택
] as const;
export type FillKind = (typeof FILL_KINDS)[number];

export class FillDto {
  @IsIn(FILL_KINDS)
  kind: FillKind;

  @IsNumber()
  @Min(0)
  @Max(200)
  credit: number;

  /** 트랙 이름 */
  @IsOptional()
  @IsString()
  track?: string;

  /** 선택필수교양에서, 안 들은 영역 때문에 추천으로 줄일 수 없는 학점 */
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(200)
  areas?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  names?: string[];
}

export class TakenCourseDto {
  @IsOptional()
  @IsString()
  code: string | null;

  @IsString()
  name: string;
}

export class BlockedTimeDto {
  @IsEnum(WeekdayEnum)
  day: WeekdayEnum;

  @IsInt()
  start_time: number;

  @IsInt()
  end_time: number;
}

export class RecommendDto {
  @IsString()
  semester_id: string;

  @IsInt()
  @Min(1)
  @Max(4)
  grade: number;

  @IsIn([DayOrNightEnum.DAY, DayOrNightEnum.NIGHT])
  day_or_night: DayOrNightEnum;

  @IsInt()
  @Min(1)
  @Max(30)
  max_credit: number;

  @IsInt()
  @Min(1)
  @Max(10)
  daily_lecture_limit: number;

  @IsBoolean()
  include_online: boolean;

  /** 입학 연도. 학번마다 편성표가 다르다 */
  @IsInt()
  @Min(1990)
  @Max(2100)
  admission_year: number;

  /** 내 트랙의 이름. 학점을 다 채운 트랙도 넣는다 */
  @IsArray()
  @ArrayMaxSize(4)
  @IsString({ each: true })
  tracks: string[];

  /** 채울 학점을 겹치지 않게 나눈 줄 */
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => FillDto)
  fills: FillDto[];

  /** 요건마다 부족한 학점. 줄과 달리 겹쳐 센다. 없으면 fills로 셈한다 */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => FillDto)
  shortages?: FillDto[];

  /** 시간표에 담아 둔 분반을 그대로 넣는다 */
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  must_lecture_ids: string[];

  /** 과목만 정하고 분반은 맡긴다 */
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  must_codes: string[];

  /** 이미 들은 과목. 이수내역을 불러오지 않았으면 보내지 않는다 */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => TakenCourseDto)
  taken?: TakenCourseDto[] | null;

  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => BlockedTimeDto)
  blocked: BlockedTimeDto[];
}
