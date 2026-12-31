import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { SemesterEntity } from 'src/common/entities/01_semester.entity';
import { MajorEntity } from 'src/common/entities/02_major.entity';
import { SemesterMajorEntity } from 'src/common/entities/03_semester_major.entity';
import { CourseEntity } from 'src/common/entities/04_course.entity';
import { MajorCourseEntity } from 'src/common/entities/05_major_course.entity';
import { LectureEntity } from 'src/common/entities/06_lecture.entity';
import { OfflineScheduleEntity } from 'src/common/entities/07_offlineSchedule.entity';
import { CourseDto } from 'src/common/dto/course.dto';
import { DataSource, EntityManager, In, MoreThan, Not } from 'typeorm';
import { SyncMajorDto, SyncSemesterDto } from '../dto/sync-semester.dto';
import {
  planSync,
  StoredLecture,
  SyncRejected,
  uniqueSchedules,
} from '../sync-plan';

const CHUNK = 500;

function chunks<T>(items: T[]): T[][] {
  return Array.from({ length: Math.ceil(items.length / CHUNK) }, (_, i) =>
    items.slice(i * CHUNK, (i + 1) * CHUNK),
  );
}

const lectureValues = (course: CourseDto) => ({
  delivery_method: course.delivery_method,
  day_or_night: course.day_or_night,
  professors: course.professors,
  online_hour: course.online_hour,
  plan_code: course.plan_code ?? null,
  remark: course.remark ?? null,
});

/**
 * 한 학기의 강의를 학교 시간표와 똑같이 맞춘다. 새 분반은 넣고, 바뀐 분반은 고치고, 사라진 분반은 뺀다.
 * 전부 한 트랜잭션이라 도중에 실패하면 이전 상태가 그대로 남는다. 같은 것을 여러 번 보내도 결과가 같다.
 */
@Injectable()
export class SyncService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async sync(dto: SyncSemesterDto) {
    const { semester, majors, unread, force } = dto;
    const result = await this.dataSource.transaction(async (manager) => {
      const isNew = await this.lockSemester(manager, semester);
      const stored = await this.storedLectures(manager, semester);
      const links = await manager.find(SemesterMajorEntity, {
        where: { semester_id: semester },
        relations: { major: true },
      });

      let plan: ReturnType<typeof planSync>;
      try {
        plan = planSync({
          stored,
          storedMajors: links.map((link) => link.major.name),
          majors,
          unread,
          force,
        });
      } catch (error) {
        if (error instanceof SyncRejected) {
          throw new UnprocessableEntityException(error.message);
        }
        throw error;
      }

      const majorIds = await this.saveMajors(manager, semester, majors);
      const courseIds = await this.saveCourses(manager, semester, majors);
      await this.saveLinks(manager, dto, majorIds, courseIds);

      for (const part of chunks(plan.remove)) {
        // 수업 시간은 외래키의 ON DELETE CASCADE로 함께 지워진다
        await manager.delete(LectureEntity, { id: In(part.map((l) => l.id)) });
      }
      const schedules: { lecture_id: string; course: CourseDto }[] = [];
      for (const { id, course, schedulesChanged } of plan.update) {
        await manager.update(LectureEntity, { id }, lectureValues(course));
        if (!schedulesChanged) continue;
        await manager.delete(OfflineScheduleEntity, { lecture_id: id });
        schedules.push({ lecture_id: id, course });
      }
      for (const part of chunks(plan.insert)) {
        const { identifiers } = await manager.insert(
          LectureEntity,
          part.map((course) => ({
            ...lectureValues(course),
            semester_id: semester,
            course_id: courseIds.get(course.code),
            section: course.section,
          })),
        );
        part.forEach((course, i) =>
          schedules.push({ lecture_id: identifiers[i].id as string, course }),
        );
      }
      const rows = schedules.flatMap(({ lecture_id, course }) =>
        uniqueSchedules(course.offline_schedules).map(
          ({ day, start_time, end_time, place }) => ({
            lecture_id,
            day,
            start_time,
            end_time,
            place,
          }),
        ),
      );
      for (const part of chunks(rows)) {
        await manager.insert(OfflineScheduleEntity, part);
      }

      return {
        semester,
        isNew,
        total: stored.length + plan.insert.length - plan.remove.length,
        added: plan.insert.length,
        updated: plan.update.length,
        removed: plan.remove.length,
        unread: unread.length,
      };
    });

    return {
      message: `${semester}: 분반 ${result.total}개 (추가 ${result.added}, 변경 ${result.updated}, 삭제 ${result.removed})`,
      data: result,
    };
  }

  /** 학기를 만들거나 찾아 잠근다. 두 번 겹쳐 돌아도 한 번씩 차례로 처리된다 */
  private async lockSemester(manager: EntityManager, id: string) {
    const [year, term] = id.split('-').map(Number);
    const found = await manager.existsBy(SemesterEntity, { id });
    if (!found) await manager.insert(SemesterEntity, { id, year, term });
    await manager.findOneOrFail(SemesterEntity, {
      where: { id },
      lock: { mode: 'pessimistic_write' },
    });
    return !found;
  }

  private async storedLectures(
    manager: EntityManager,
    semester: string,
  ): Promise<StoredLecture[]> {
    const lectures = await manager.find(LectureEntity, {
      where: { semester_id: semester },
      relations: { course: true, offline_schedules: true },
    });
    return lectures.map((l) => ({ ...l, code: l.course.code }));
  }

  /** 전공과, 이 학기에 강의가 있는 전공의 목록을 맞춘다. 전공 이름은 더 최근 학기의 것을 남긴다 */
  private async saveMajors(
    manager: EntityManager,
    semester: string,
    majors: SyncMajorDto[],
  ): Promise<Map<string, string>> {
    const newer = await manager.find(SemesterMajorEntity, {
      where: { semester_id: MoreThan(semester) },
      relations: { major: true },
    });
    const keep = new Set(newer.map((link) => link.major.code));
    const values = majors
      .filter(({ code }) => !keep.has(code))
      .map(({ code, name }) => ({ code, name }));
    if (values.length > 0) await manager.upsert(MajorEntity, values, ['code']);
    const saved = await manager.findBy(MajorEntity, {
      code: In(majors.map((m) => m.code)),
    });
    const ids = saved.map((m) => m.id);
    await manager.upsert(
      SemesterMajorEntity,
      ids.map((major_id) => ({ semester_id: semester, major_id })),
      ['semester_id', 'major_id'],
    );
    await manager.delete(SemesterMajorEntity, {
      semester_id: semester,
      major_id: Not(In(ids)),
    });
    return new Map(saved.map((m) => [m.code, m.id]));
  }

  /**
   * 과목 이름·학점을 맞춘다. 이 값은 학기마다 따로 있지 않아서,
   * 지난 학기를 나중에 넣어도 더 최근 학기에 열린 과목의 것은 그대로 둔다.
   */
  private async saveCourses(
    manager: EntityManager,
    semester: string,
    majors: SyncMajorDto[],
  ): Promise<Map<string, string>> {
    // 상상더학기(여름) 분반만 이름이 다르다. 그 분반(Z)이 늘 마지막에 와서 "(상상더학기)"가 붙은 이름이
    // 남는다. 추천이 이 이름으로 여름 분반을 가려낸다 (candidates.ts의 inSummer)
    const byCode = new Map(
      majors.flatMap((m) => m.courses).map((course) => [course.code, course]),
    );
    const newer = await manager
      .createQueryBuilder(CourseEntity, 'course')
      .innerJoin('course.lectures', 'lecture')
      .where('lecture.semester_id > :semester', { semester })
      .select('DISTINCT course.code', 'code')
      .getRawMany<{ code: string }>();
    const keep = new Set(newer.map(({ code }) => code));
    const courseIds = new Map<string, string>();
    for (const part of chunks([...byCode.values()])) {
      const values = part
        .filter(({ code }) => !keep.has(code))
        .map(({ code, name, credit }) => ({ code, name, credit }));
      if (values.length > 0)
        await manager.upsert(CourseEntity, values, ['code']);
      const saved = await manager.findBy(CourseEntity, {
        code: In(part.map((c) => c.code)),
      });
      saved.forEach((c) => courseIds.set(c.code, c.id));
    }
    return courseIds;
  }

  /** 이 학기에 어느 전공이 어떤 과목을 여는지, 이수구분·학년과 함께 맞춘다 */
  private async saveLinks(
    manager: EntityManager,
    { semester, majors, unread }: SyncSemesterDto,
    majorIds: Map<string, string>,
    courseIds: Map<string, string>,
  ) {
    // 분반마다 한 줄씩 오므로 전공·과목으로 한 번 모은다
    const links = new Map(
      majors.flatMap((major) =>
        major.courses.map((course) => {
          const major_id = majorIds.get(major.code);
          const course_id = courseIds.get(course.code);
          return [
            `${major_id}/${course_id}`,
            {
              semester_id: semester,
              major_id,
              course_id,
              requirement_type: course.requirement_type,
              grade: course.grade,
              grade_limit: course.grade_limit ?? null,
            },
          ];
        }),
      ),
    );
    for (const part of chunks([...links.values()])) {
      await manager.upsert(MajorCourseEntity, part, [
        'semester_id',
        'major_id',
        'course_id',
      ]);
    }
    // 없어진 짝은 뺀다. 읽지 못해 이전 분반을 남긴 과목은 짝도 남긴다
    const kept = new Set(unread.map(({ code }) => code));
    const stored = await manager.find(MajorCourseEntity, {
      where: { semester_id: semester },
      relations: { course: true },
    });
    const gone = stored.filter(
      (link) =>
        !links.has(`${link.major_id}/${link.course_id}`) &&
        !kept.has(link.course.code),
    );
    for (const part of chunks(gone)) {
      await manager.delete(MajorCourseEntity, {
        id: In(part.map((l) => l.id)),
      });
    }
  }
}
