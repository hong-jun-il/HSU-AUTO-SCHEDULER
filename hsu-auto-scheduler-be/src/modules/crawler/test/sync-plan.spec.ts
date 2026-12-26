import { CourseDto } from '../../../common/dto/course.dto';
import { planSync, StoredLecture, SyncRejected } from '../sync-plan';

const course = (code: string, more: object = {}): CourseDto =>
  ({
    code,
    name: `과목 ${code}`,
    credit: 3,
    requirement_type: 'MAJOR_ELECTIVE',
    grade: 2,
    grade_limit: null,
    section: 'A',
    delivery_method: 'FACE_TO_FACE',
    day_or_night: 'DAY',
    professors: '홍길동',
    online_hour: 0,
    plan_code: null,
    remark: null,
    offline_schedules: [
      { day: 'MON', start_time: 540, end_time: 630, place: '공학관202' },
    ],
    ...more,
  }) as CourseDto;

const stored = (code: string, more: object = {}): StoredLecture => ({
  ...course(code, more),
  id: `id-${code}`,
});

const many = (n: number) => Array.from({ length: n }, (_, i) => `C${i}`);
const plan = (before: StoredLecture[], after: CourseDto[], more: object = {}) =>
  planSync({
    stored: before,
    storedMajors: ['컴퓨터'],
    majors: [{ name: '컴퓨터', courses: after }],
    unread: [],
    ...more,
  });

describe('planSync', () => {
  it('같은 것을 다시 받으면 바꿀 것이 없다', () => {
    // DB는 온라인 시간을 "0.0" 문자열로 돌려준다
    const before = [stored('A', { online_hour: '0.0' }), stored('B')];
    expect(plan(before, [course('A'), course('B')])).toEqual({
      insert: [],
      update: [],
      remove: [],
    });
  });

  it('새 분반은 넣고, 바뀐 분반은 고치고, 사라진 분반은 뺀다', () => {
    const codes = many(20);
    const after = codes.slice(1).map((code) => course(code));
    after[0] = course('C1', { professors: '새 교수' });
    after[1] = course('C2', {
      offline_schedules: [
        { day: 'TUE', start_time: 540, end_time: 630, place: '공학관202' },
      ],
    });
    after.push(course('NEW'));

    const result = plan(
      codes.map((code) => stored(code)),
      after,
    );
    expect(result.insert.map((c) => c.code)).toEqual(['NEW']);
    expect(result.update.map((u) => [u.id, u.schedulesChanged])).toEqual([
      ['id-C1', false],
      ['id-C2', true],
    ]);
    expect(result.remove.map((l) => l.id)).toEqual(['id-C0']);
  });

  it('여러 전공에 함께 열린 분반은 하나로 센다', () => {
    const result = planSync({
      stored: [],
      storedMajors: [],
      majors: [
        { name: '컴퓨터', courses: [course('A')] },
        { name: '경영', courses: [course('A')] },
      ],
      unread: [],
    });
    expect(result.insert).toHaveLength(1);
  });

  it('읽지 못한 분반은 지우지 않는다', () => {
    const result = plan([stored('A'), stored('B')], [course('A')], {
      unread: [{ code: 'B', section: 'A' }],
    });
    expect(result.remove).toEqual([]);
  });

  it.each([
    ['받은 강의가 없으면', [] as CourseDto[], {}],
    ['분반이 10% 넘게 줄면', many(17).map((c) => course(c)), {}],
    [
      '강의가 있던 전공이 비면',
      many(20).map((c) => course(c)),
      { storedMajors: ['컴퓨터', '경영'] },
    ],
    [
      '시간이 한꺼번에 비면',
      many(20).map((c) => course(c, { offline_schedules: [] })),
      {},
    ],
    [
      '교수가 한꺼번에 비면',
      many(20).map((c) => course(c, { professors: ' ' })),
      {},
    ],
  ])('%s 거절한다', (_, after, more) => {
    const before = many(20).map((code) => stored(code));
    expect(() => plan(before, after, more)).toThrow(SyncRejected);
  });

  it('사람이 확인했으면(force) 많이 줄어도 받는다', () => {
    const before = many(20).map((code) => stored(code));
    const result = plan(before, [course('C0')], { force: true });
    expect(result.remove).toHaveLength(19);
  });
});
