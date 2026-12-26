import { HttpService } from '@nestjs/axios';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isAxiosError } from 'axios';
import { firstValueFrom } from 'rxjs';
import { StudentEntity } from 'src/common/entities/08_student.entity';
import { Repository } from 'typeorm';
import { failure } from './failure';
import { LoginAttempts } from './login-attempts';
import { Session, SessionData, SessionStore } from './session-store';
import { ImportRecordDto } from './student.dto';
import { TimetableService } from './timetable.service';

/** 종정시에서 읽은 것 (계산 서버의 build_profile, build_record) */
type Imported = {
  profile: Pick<
    StudentEntity,
    'admission_year' | 'department' | 'grade' | 'term' | 'day_or_night'
  > & { name: string; tracks: string[] };
  record: unknown;
};

@Injectable()
export class StudentService {
  private readonly attempts = new LoginAttempts();

  constructor(
    private readonly http: HttpService,
    private readonly sessions: SessionStore,
    private readonly timetables: TimetableService,
    @InjectRepository(StudentEntity)
    private readonly students: Repository<StudentEntity>,
  ) {}

  /**
   * 종정시에서 이수내역을 읽고 로그인한 것으로 둔다. 학적은 DB에, 이름과 이수 과목은 Redis에 둔다.
   * 비밀번호는 종정시에 한 번 보내고 버린다.
   */
  async importRecord({ id, password }: ImportRecordDto) {
    if (this.attempts.blocked(id)) throw failure('TOO_MANY');
    // 저장할 곳이 멈춰 있으면 학생을 종정시에 헛되이 로그인시키지 않는다
    await this.sessions.ping();
    const { profile, record } = await this.read(id, password);

    const now = new Date();
    const [track1 = null, track2 = null] = profile.tracks;
    await this.students.upsert(
      {
        student_no: id,
        admission_year: profile.admission_year,
        department: profile.department,
        grade: profile.grade,
        term: profile.term,
        day_or_night: profile.day_or_night,
        track1,
        track2,
        consented_at: now,
        imported_at: now,
      },
      ['student_no'],
    );
    const student = await this.students.findOneByOrFail({ student_no: id });
    const data: SessionData = { name: profile.name, record };
    const token = await this.sessions.create(student.id, data);
    return {
      message: '이수내역 불러오기 성공',
      data: { token, ...(await this.view(student, data)) },
    };
  }

  async me({ studentId, data }: Session) {
    const student = await this.students.findOneBy({ id: studentId });
    if (!student) throw failure('LOGIN_REQUIRED');
    return { data: await this.view(student, data) };
  }

  async logout(session: Session) {
    await this.sessions.drop(session);
    return { message: '로그아웃 성공' };
  }

  /** 저장한 것을 모두 지운다. 시간표는 외래 키로 함께 지워진다. 되돌릴 수 없다 */
  async remove({ studentId }: Session) {
    await this.students.delete({ id: studentId });
    await this.sessions.dropStudent(studentId);
    return { message: '삭제 성공' };
  }

  private async view(student: StudentEntity, { name, record }: SessionData) {
    return {
      student: {
        id: student.id,
        student_no: student.student_no,
        name,
        admission_year: student.admission_year,
        department: student.department,
        grade: student.grade,
        term: student.term,
        day_or_night: student.day_or_night,
        tracks: [student.track1, student.track2].filter(Boolean),
      },
      record,
      timetables: await this.timetables.list(student.id),
    };
  }

  private async read(id: string, password: string): Promise<Imported> {
    try {
      const response = await firstValueFrom(
        this.http.post<Imported>(
          `${process.env.FAST_API_BASE_URL}/student/import`,
          { id, password },
          { timeout: 90_000 },
        ),
      );
      this.attempts.succeed(id);
      return response.data;
    } catch (error) {
      // axios 오류에는 보낸 비밀번호가 들어 있다. 그대로 던지면 로그에 남으므로 이유만 꺼내 새로 만든다
      const detail: unknown = isAxiosError<{ detail?: unknown }>(error)
        ? error.response?.data?.detail
        : null;
      if (detail === 'LOGIN_FAILED') {
        this.attempts.fail(id);
        throw failure('LOGIN_FAILED');
      }
      throw failure(detail === 'UNSUPPORTED' ? 'UNSUPPORTED' : 'PORTAL_ERROR');
    }
  }
}
