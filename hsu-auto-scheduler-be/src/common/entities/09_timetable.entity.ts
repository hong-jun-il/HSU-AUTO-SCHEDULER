import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { WeekdayEnum } from '../enums/weekday.enum';
import { LectureEntity } from './06_lecture.entity';
import { StudentEntity } from './08_student.entity';

/** 학생이 직접 넣은 일정 하나 */
export type PersonalSchedule = {
  id: string;
  personal_schedule_name: string;
  offline_schedules: {
    id: string;
    day: WeekdayEnum;
    start_time: number;
    end_time: number;
    place: string;
  }[];
};

/** 학생의 한 학기 시간표 */
@Entity('timetable')
@Unique('uk_timetable', ['student_id', 'semester_id'])
export class TimetableEntity {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true })
  id: string;

  @Column({ type: 'bigint', unsigned: true })
  student_id: string;

  @Column({ type: 'varchar', length: 20 })
  semester_id: string;

  @Column({ type: 'json' })
  personal_schedules: PersonalSchedule[];

  /** 저장할 때마다 1씩 는다. 다른 기기에서 바뀌었는지 아는 데 쓴다 */
  @Column({ type: 'int', unsigned: true })
  version: number;

  @ManyToOne(() => StudentEntity, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'student_id',
    foreignKeyConstraintName: 'fk_timetable_student_id',
  })
  student: StudentEntity;

  @OneToMany(() => TimetableLectureEntity, (row) => row.timetable)
  lectures: TimetableLectureEntity[];
}

/** 시간표에 담은 분반. 학교가 분반을 없애면 함께 지워진다 */
@Entity('timetable_lecture')
export class TimetableLectureEntity {
  @PrimaryColumn({ type: 'bigint', unsigned: true })
  timetable_id: string;

  @PrimaryColumn({ type: 'bigint', unsigned: true })
  lecture_id: string;

  @ManyToOne(() => TimetableEntity, (timetable) => timetable.lectures, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({
    name: 'timetable_id',
    foreignKeyConstraintName: 'fk_timetable_lecture_timetable_id',
  })
  timetable: TimetableEntity;

  @ManyToOne(() => LectureEntity, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'lecture_id',
    foreignKeyConstraintName: 'fk_timetable_lecture_lecture_id',
  })
  lecture: LectureEntity;
}
