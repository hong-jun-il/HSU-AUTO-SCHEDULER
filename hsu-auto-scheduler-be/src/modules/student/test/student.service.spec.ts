import { HttpService } from '@nestjs/axios';
import { HttpException } from '@nestjs/common';
import { AxiosError, AxiosHeaders, AxiosResponse } from 'axios';
import { of, throwError } from 'rxjs';
import { BLOCK_MS, LoginAttempts, MAX_FAILURES } from '../login-attempts';
import { StudentService } from '../student.service';
import { TimetableService } from '../timetable.service';
import { StudentEntity } from 'src/common/entities/08_student.entity';
import { Repository } from 'typeorm';
import { fakeRedis } from './fake-redis';

const body = { id: '2100000', password: 'pw-1234', agreed: true };
const imported = {
  profile: {
    name: '김가상',
    admission_year: 2021,
    department: 'IT공과대학',
    grade: 2,
    term: 1,
    day_or_night: 'DAY',
    tracks: ['웹공학트랙'],
  },
  record: { courses: [{ name: '웹프로그래밍' }] },
};

function refused(status: number, detail: string) {
  const config = { headers: new AxiosHeaders(), data: JSON.stringify(body) };
  const response = {
    status,
    statusText: '',
    headers: {},
    config,
    data: { detail },
  } as AxiosResponse;
  return new AxiosError('failed', undefined, config, null, response);
}

/** 학생 표를 메모리에 둔 서비스 */
function setup(post: jest.Mock) {
  const redis = fakeRedis();
  const rows: StudentEntity[] = [];
  const students = {
    upsert: jest.fn((row: StudentEntity) => {
      const found = rows.find((r) => r.student_no === row.student_no);
      if (found) Object.assign(found, row);
      else rows.push({ ...row, id: String(rows.length + 1) });
      return Promise.resolve();
    }),
    findOneByOrFail: (where: { student_no: string }) =>
      Promise.resolve(rows.find((r) => r.student_no === where.student_no)),
    findOneBy: ({ id }: { id: string }) =>
      Promise.resolve(rows.find((r) => r.id === id) ?? null),
    delete: ({ id }: { id: string }) => {
      rows.splice(0, rows.length, ...rows.filter((r) => r.id !== id));
      return Promise.resolve();
    },
  } as unknown as Repository<StudentEntity>;
  const target = new StudentService(
    { post } as unknown as HttpService,
    redis.store,
    { list: () => Promise.resolve([]) } as unknown as TimetableService,
    students,
  );
  return { target, rows, ...redis };
}
const service = (post: jest.Mock) => setup(post).target;
const reads = () => jest.fn(() => of({ data: imported }));

const caught = async (promise: Promise<unknown>): Promise<HttpException> => {
  try {
    await promise;
  } catch (error) {
    return error as HttpException;
  }
  throw new Error('실패해야 한다');
};

describe('StudentService', () => {
  it('읽은 이수내역과 학생을 돌려주고, 받은 토큰으로 다시 볼 수 있다', async () => {
    const { target, store } = setup(reads());
    const { data } = await target.importRecord(body);
    expect(data).toMatchObject({
      student: { student_no: body.id, name: '김가상', tracks: ['웹공학트랙'] },
      record: imported.record,
      timetables: [],
    });
    const { token, ...view } = data;
    const session = await store.find(token);
    expect((await target.me(session!)).data).toEqual(view);
  });

  it('이름과 이수 과목은 DB에 넣지 않고, 비밀번호는 어디에도 넣지 않는다', async () => {
    const { target, rows, values } = setup(reads());
    await target.importRecord(body);
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toMatch(/김가상|웹프로그래밍/);
    expect(JSON.stringify([rows, [...values]])).not.toContain(body.password);
  });

  it('다시 불러오면 같은 학생의 값을 고친다', async () => {
    const { target, rows } = setup(reads());
    await target.importRecord(body);
    await target.importRecord(body);
    expect(rows).toHaveLength(1);
  });

  it('저장할 수 없으면 종정시에 로그인하지 않는다', async () => {
    const post = reads();
    const { target, state } = setup(post);
    state.down = true;
    expect((await caught(target.importRecord(body))).getStatus()).toBe(503);
    expect(post).not.toHaveBeenCalled();
  });

  it('지운 학생의 토큰은 쓸 수 없다', async () => {
    const { target, rows, store } = setup(reads());
    const { token } = (await target.importRecord(body)).data;
    const session = (await store.find(token))!;
    await target.remove(session);
    expect(rows).toHaveLength(0);
    expect(await store.find(token)).toBeNull();
    expect((await caught(target.me(session))).getStatus()).toBe(401);
  });

  it.each([
    [401, 'LOGIN_FAILED', 401],
    [422, 'UNSUPPORTED', 422],
    [502, 'PORTAL_ERROR', 502],
  ])('%s %s는 %s로 알린다', async (status, detail, expected) => {
    const post = jest.fn(() => throwError(() => refused(status, detail)));
    const error = await caught(service(post).importRecord(body));
    expect(error.getStatus()).toBe(expected);
    expect(error.getResponse()).toMatchObject({ code: detail });
  });

  it('오류에 비밀번호를 남기지 않는다', async () => {
    const post = jest.fn(() => throwError(() => refused(502, 'X')));
    const error = await caught(service(post).importRecord(body));
    const text = JSON.stringify(error) + String(error.stack);
    expect(text).not.toContain(body.password);
    expect(error.cause).toBeUndefined();
  });

  it('여러 번 틀리면 종정시에 보내지 않고 막는다', async () => {
    const post = jest.fn(() => throwError(() => refused(401, 'LOGIN_FAILED')));
    const target = service(post);
    for (let i = 0; i < MAX_FAILURES; i++)
      await caught(target.importRecord(body));
    const error = await caught(target.importRecord(body));
    expect(error.getStatus()).toBe(429);
    expect(post).toHaveBeenCalledTimes(MAX_FAILURES);
  });
});

describe('LoginAttempts', () => {
  it('시간이 지나거나 로그인에 성공하면 풀린다', () => {
    const attempts = new LoginAttempts();
    for (let i = 0; i < MAX_FAILURES; i++) attempts.fail('1', 0);
    expect(attempts.blocked('1', 1)).toBe(true);
    expect(attempts.blocked('2', 1)).toBe(false);
    expect(attempts.blocked('1', BLOCK_MS)).toBe(false);
    for (let i = 0; i < MAX_FAILURES; i++) attempts.fail('1', 0);
    attempts.succeed('1');
    expect(attempts.blocked('1', 1)).toBe(false);
  });
});
