import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  ValidateNested,
} from 'class-validator';
import { CourseDto } from 'src/common/dto/course.dto';
import { MajorDto } from 'src/common/dto/major.dto';

export class SyncMajorDto extends MajorDto {
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => CourseDto)
  courses: CourseDto[];
}

/** 학교에는 있는데 값을 읽지 못한 분반. 지우지 않고 이전 값을 그대로 둔다 */
export class UnreadLectureDto {
  @IsString()
  @IsNotEmpty()
  code: string;

  @IsString()
  @IsNotEmpty()
  section: string;
}

export class SyncSemesterDto {
  @Matches(/^\d{4}-[1-4]$/, { message: '학기는 2026-2 모양이어야 합니다' })
  semester: string;

  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => SyncMajorDto)
  majors: SyncMajorDto[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UnreadLectureDto)
  unread: UnreadLectureDto[];

  /** 강의가 정말로 많이 줄어든 것을 사람이 확인했을 때만 켠다 */
  @IsOptional()
  @IsBoolean()
  force?: boolean;
}
