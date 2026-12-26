import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  Equals,
  IsArray,
  IsEnum,
  IsInt,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { WeekdayEnum } from 'src/common/enums/weekday.enum';

export class ImportRecordDto {
  @Matches(/^\d{5,10}$/, { message: '학번을 확인해 주세요.' })
  id: string;

  @IsString()
  @Length(1, 100, { message: '비밀번호를 입력해 주세요.' })
  password: string;

  @Equals(true, { message: '수집·이용에 동의해 주세요.' })
  agreed: boolean;
}

export class PersonalTimeDto {
  @IsString()
  @Length(1, 40)
  id: string;

  @IsEnum(WeekdayEnum)
  day: WeekdayEnum;

  @IsInt()
  @Min(0)
  @Max(1440)
  start_time: number;

  @IsInt()
  @Min(0)
  @Max(1440)
  end_time: number;

  @IsString()
  @MaxLength(200)
  place: string;
}

export class PersonalScheduleDto {
  @IsString()
  @Length(1, 40)
  id: string;

  @IsString()
  @Length(1, 200)
  personal_schedule_name: string;

  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => PersonalTimeDto)
  offline_schedules: PersonalTimeDto[];
}

export class SaveTimetableDto {
  @IsArray()
  @ArrayMaxSize(60)
  @Matches(/^\d{1,20}$/, { each: true })
  lecture_ids: string[];

  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => PersonalScheduleDto)
  personal_schedules: PersonalScheduleDto[];
}
