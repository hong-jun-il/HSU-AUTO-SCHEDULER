import { CourseDto } from 'src/common/dto/course.dto';
import { OfflineScheduleDto } from 'src/common/dto/offline_schedule.dto';

/** DB에 있는 분반 하나 */
export type StoredLecture = {
  id: string;
  code: string;
  section: string;
  delivery_method: string;
  day_or_night: string;
  professors: string;
  online_hour: number;
  plan_code: string | null;
  remark: string | null;
  offline_schedules: OfflineScheduleDto[];
};

export type SyncPlan = {
  insert: CourseDto[];
  update: { id: string; course: CourseDto; schedulesChanged: boolean }[];
  remove: StoredLecture[];
};

type Input = {
  stored: StoredLecture[];
  storedMajors: string[];
  majors: { name: string; courses: CourseDto[] }[];
  unread: { code: string; section: string }[];
  force?: boolean;
};

/** 받은 강의를 그대로 넣으면 안 될 것 같을 때. 이전 데이터를 그대로 둔다 */
export class SyncRejected extends Error {}

/** 분반이 이만큼 넘게 줄면 잘못 받은 것으로 본다 */
const MAX_DROP = 0.1;
/** 시간이나 교수가 있던 분반이 이만큼 넘게 비면 잘못 받은 것으로 본다 */
const MAX_BLANKED = 0.01;

const keyOf = (l: { code: string; section: string }) =>
  `${l.code}/${l.section}`;
const hasTime = (l: Pick<CourseDto, 'offline_schedules' | 'online_hour'>) =>
  l.offline_schedules.length > 0 || Number(l.online_hour) > 0;

/** 같은 요일·시작 시각은 하나만 저장할 수 있다 (uk_offline_schedule). 먼저 온 것을 쓴다 */
export function uniqueSchedules(
  schedules: OfflineScheduleDto[],
): OfflineScheduleDto[] {
  const seen = new Set<string>();
  return schedules.filter(({ day, start_time }) => {
    const key = `${day}/${start_time}`;
    return !seen.has(key) && seen.add(key);
  });
}

const schedulesKey = (schedules: OfflineScheduleDto[]) =>
  uniqueSchedules(schedules)
    .map((s) => [s.day, s.start_time, s.end_time, s.place].join('/'))
    .sort()
    .join('|');

const valuesKey = (l: Omit<StoredLecture, 'id' | 'code'> | CourseDto) =>
  JSON.stringify([
    l.delivery_method,
    l.day_or_night,
    l.professors,
    Number(l.online_hour),
    l.plan_code ?? null,
    l.remark ?? null,
  ]);

/**
 * 받은 강의와 DB의 강의를 견줘 넣을 것, 고칠 것, 뺄 것을 정한다. DB에는 가지 않는다.
 * 받은 양이 지난번보다 이상하게 적으면 SyncRejected를 던진다. force면 이 검사를 건너뛴다.
 */
export function planSync({
  stored,
  storedMajors,
  majors,
  unread,
  force = false,
}: Input): SyncPlan {
  // 한 분반이 여러 전공에 함께 열린다. 분반의 값은 전공마다 같으므로 처음 온 것을 쓴다
  const received = new Map<string, CourseDto>();
  for (const { courses } of majors) {
    for (const course of courses) {
      if (!received.has(keyOf(course))) received.set(keyOf(course), course);
    }
  }
  if (received.size === 0) throw new SyncRejected('받은 강의가 없습니다');

  const keep = new Set(unread.map(keyOf));
  const plan: SyncPlan = { insert: [], update: [], remove: [] };
  const storedByKey = new Map(stored.map((l) => [keyOf(l), l]));

  for (const [key, course] of received) {
    const old = storedByKey.get(key);
    if (!old) {
      plan.insert.push(course);
      continue;
    }
    const schedulesChanged =
      schedulesKey(old.offline_schedules) !==
      schedulesKey(course.offline_schedules);
    if (schedulesChanged || valuesKey(old) !== valuesKey(course)) {
      plan.update.push({ id: old.id, course, schedulesChanged });
    }
  }
  plan.remove = stored.filter(
    (l) => !received.has(keyOf(l)) && !keep.has(keyOf(l)),
  );

  if (!force) check({ stored, storedMajors, majors, received, keep });
  return plan;
}

function check({
  stored,
  storedMajors,
  majors,
  received,
  keep,
}: Pick<Input, 'stored' | 'storedMajors' | 'majors'> & {
  received: Map<string, CourseDto>;
  keep: Set<string>;
}) {
  const names = new Set(majors.map((m) => m.name));
  const gone = storedMajors.filter((name) => !names.has(name));
  if (gone.length > 0) {
    throw new SyncRejected(
      `강의가 있던 전공 ${gone.length}개가 비었습니다: ${gone.slice(0, 10).join(', ')}`,
    );
  }

  const total = new Set([...received.keys(), ...keep]).size;
  if (total < stored.length * (1 - MAX_DROP)) {
    throw new SyncRejected(
      `분반이 ${stored.length}개에서 ${total}개로 줄었습니다`,
    );
  }

  const pairs = stored.flatMap((old) => {
    const now = received.get(keyOf(old));
    return now ? [{ old, now }] : [];
  });
  const blanks = [
    { what: '시간이', filled: hasTime },
    {
      what: '교수가',
      filled: (l: { professors: string }) => Boolean(l.professors.trim()),
    },
  ];
  for (const { what, filled } of blanks) {
    const had = pairs.filter(({ old }) => filled(old));
    const lost = had.filter(({ now }) => !filled(now));
    if (lost.length > had.length * MAX_BLANKED) {
      throw new SyncRejected(
        `${what} 있던 분반 ${had.length}개 중 ${lost.length}개가 비었습니다`,
      );
    }
  }
}
