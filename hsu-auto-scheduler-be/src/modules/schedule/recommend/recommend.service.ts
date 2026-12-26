import { HttpService } from '@nestjs/axios';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { firstValueFrom } from 'rxjs';
import { LectureEntity } from 'src/common/entities/06_lecture.entity';
import { Repository } from 'typeorm';
import { CourseViewDto } from '../dto/course-view.dto';
import { RecommendDto } from '../dto/recommend.dto';
import { NoResult, OpenLecture, pickCandidates } from './candidates';
import { CurriculumService } from './curriculum.service';

/** 교양을 여는 곳의 학과 코드는 L11로 시작한다. 사이버대는 U로 시작한다 */
const GENERAL_CODE = 'L11';

interface SolverResult {
  total_combination_count: number;
  solutions: unknown[];
}

type Lecture = OpenLecture & CourseViewDto;

const unique = <T>(items: T[]) => [...new Set(items)];

function toLecture(row: LectureEntity): Lecture {
  const links = row.course.major_course;
  return {
    id: row.id,
    course_id: row.course_id,
    code: row.course.code,
    name: row.course.name,
    credit: row.course.credit,
    requirement_types: unique(links.map((link) => link.requirement_type)),
    grades: unique(links.map((link) => link.grade)).sort((a, b) => a - b),
    grade_limits: unique(links.map((link) => link.grade_limit)).filter(
      (limit): limit is number => limit !== null,
    ),
    section: row.section,
    delivery_method: row.delivery_method,
    day_or_night: row.day_or_night,
    professors: row.professors,
    online_hour: row.online_hour,
    plan_code: row.plan_code,
    remark: row.remark,
    offline_schedules: row.offline_schedules,
    links: links.map((link) => ({
      major: link.major.name,
      general: link.major.code.startsWith(GENERAL_CODE),
      type: link.requirement_type,
      grade: link.grade,
      grade_limit: link.grade_limit,
    })),
  };
}

@Injectable()
export class RecommendService {
  constructor(
    @InjectRepository(LectureEntity)
    private readonly lectureRepo: Repository<LectureEntity>,
    private readonly http: HttpService,
    private readonly curriculum: CurriculumService,
  ) {}

  async recommend(request: RecommendDto) {
    const rows = await this.lectureRepo
      .createQueryBuilder('lecture')
      .innerJoinAndSelect('lecture.course', 'course')
      .leftJoinAndSelect(
        'course.major_course',
        'link',
        'link.semester_id = lecture.semester_id',
      )
      .leftJoinAndSelect('link.major', 'major')
      .leftJoinAndSelect('lecture.offline_schedules', 'schedule')
      .where('lecture.semester_id = :id', { id: request.semester_id })
      .orderBy('lecture.id', 'ASC')
      .getMany();
    const picked = pickCandidates(
      rows.map(toLecture),
      request,
      await this.curriculum.of(request.admission_year, request.tracks),
    );
    if (picked.reason) return this.empty(picked.reason, picked.names);

    const response = await firstValueFrom(
      this.http.post<SolverResult>(
        `${process.env.FAST_API_BASE_URL}/recommend`,
        {
          courses: picked.lectures,
          must_ids: request.must_lecture_ids,
          must_codes: unique(request.must_codes),
          lines: picked.lines,
          goals: picked.goals,
          places: picked.places,
          max_credit: request.max_credit,
          daily_lecture_limit: request.daily_lecture_limit,
        },
      ),
    );
    const { solutions, total_combination_count } = response.data;
    if (solutions.length === 0) {
      const must = request.must_lecture_ids.length + request.must_codes.length;
      return this.empty(must > 0 ? 'MUST_CONFLICT' : 'NO_COURSE');
    }
    return {
      message: '시간표 추천 성공',
      data: { solutions, total_combination_count, reason: null, names: [] },
    };
  }

  private empty(reason: NoResult, names: string[] = []) {
    return {
      message: '조건에 맞는 시간표가 없습니다',
      data: { solutions: [], total_combination_count: 0, reason, names },
    };
  }
}
