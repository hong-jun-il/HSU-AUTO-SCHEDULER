import { Column, Entity, PrimaryGeneratedColumn, Unique } from 'typeorm';
import { DayOrNightEnum } from '../enums/day_or_night.enum';

/** 이수내역을 불러온 학생. 이름과 이수 과목은 여기 없고 SessionStore(Redis)에 7일만 있다. */
@Entity('student')
@Unique('uk_student_no', ['student_no'])
export class StudentEntity {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true })
  id: string;

  @Column({ type: 'varchar', length: 10 })
  student_no: string;

  @Column({ type: 'int' })
  admission_year: number;

  @Column({ type: 'varchar', length: 100 })
  department: string;

  @Column({ type: 'tinyint' })
  grade: number;

  @Column({ type: 'tinyint' })
  term: number;

  @Column({
    type: 'enum',
    enum: [DayOrNightEnum.DAY, DayOrNightEnum.NIGHT],
  })
  day_or_night: DayOrNightEnum.DAY | DayOrNightEnum.NIGHT;

  @Column({ type: 'varchar', length: 100, nullable: true })
  track1: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  track2: string | null;

  /** 수집·이용에 마지막으로 동의한 때 */
  @Column({ type: 'datetime' })
  consented_at: Date;

  @Column({ type: 'datetime' })
  imported_at: Date;
}
