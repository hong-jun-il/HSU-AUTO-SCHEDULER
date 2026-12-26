import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { LectureEntity } from 'src/common/entities/06_lecture.entity';
import { SemesterEntity } from 'src/common/entities/01_semester.entity';
import {
  TimetableEntity,
  TimetableLectureEntity,
} from 'src/common/entities/09_timetable.entity';
import { DataSource, In } from 'typeorm';
import { failure } from './failure';
import { SaveTimetableDto } from './student.dto';

export type SavedTimetable = {
  semester_id: string;
  version: number;
  lecture_ids: string[];
  personal_schedules: TimetableEntity['personal_schedules'];
};

/** 학생의 학기별 시간표 */
@Injectable()
export class TimetableService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async list(studentId: string): Promise<SavedTimetable[]> {
    const rows = await this.dataSource.manager.find(TimetableEntity, {
      where: { student_id: studentId },
      relations: { lectures: true },
      order: { semester_id: 'DESC' },
    });
    return rows.map((row) => ({
      semester_id: row.semester_id,
      version: row.version,
      lecture_ids: row.lectures.map((lecture) => lecture.lecture_id),
      personal_schedules: row.personal_schedules,
    }));
  }

  /** 한 학기를 통째로 바꾼다. 그 학기에 없는 분반은 빼고 넣는다 */
  save(studentId: string, semesterId: string, dto: SaveTimetableDto) {
    return this.dataSource.transaction(async (manager) => {
      if (!(await manager.existsBy(SemesterEntity, { id: semesterId }))) {
        throw failure('UNKNOWN_SEMESTER');
      }
      // 두 기기가 함께 저장해도 이 줄이 잠겨 하나씩 차례로 처리된다
      await manager.query(
        `INSERT INTO timetable (student_id, semester_id, personal_schedules)
         VALUES (?, ?, ?) AS next
         ON DUPLICATE KEY UPDATE
           personal_schedules = next.personal_schedules,
           version = timetable.version + 1`,
        [studentId, semesterId, JSON.stringify(personals(dto))],
      );
      const { id, version } = await manager.findOneByOrFail(TimetableEntity, {
        student_id: studentId,
        semester_id: semesterId,
      });
      await manager.delete(TimetableLectureEntity, { timetable_id: id });
      const lectures = await manager.find(LectureEntity, {
        select: { id: true },
        where: { id: In(dto.lecture_ids), semester_id: semesterId },
      });
      if (lectures.length > 0) {
        await manager.insert(
          TimetableLectureEntity,
          lectures.map((lecture) => ({
            timetable_id: id,
            lecture_id: lecture.id,
          })),
        );
      }
      return { version };
    });
  }
}

/** 받은 값에서 저장할 칸만 옮긴다 */
const personals = (dto: SaveTimetableDto) =>
  dto.personal_schedules.map((personal) => ({
    id: personal.id,
    personal_schedule_name: personal.personal_schedule_name,
    offline_schedules: personal.offline_schedules.map(
      ({ id, day, start_time, end_time, place }) => ({
        id,
        day,
        start_time,
        end_time,
        place,
      }),
    ),
  }));
