import { DayOrNightEnum } from "@/enums/day_or_night.enum";
import { DeliveryMethodEnum } from "@/enums/delivery_method.enum";
import {
  RequirementTypeEnum,
  RequirementTypeKorMap,
} from "@/enums/requirement_type.enum";
import { WeekdayEnum, WeekdayKorMap, WeekdayOrder } from "@/enums/weekday.enum";
import { MajorType } from "@/types/major.type";
import { CourseType } from "@/types/schemas/course.schema";
import { OfflineScheduleType } from "@/types/schemas/offline_schedule.schema";
import { PersonalScheduleType } from "@/types/schemas/personal_schedule.schema";

/** 분반 하나. 서버가 주는 강의 한 줄이 분반 하나다 */
export type Section = CourseType;

/** 과목 하나와 그 분반들 */
export type Course = {
  code: string;
  name: string;
  credit: number;
  types: RequirementTypeEnum[];
  grades: number[];
  sections: Section[];
};

export type Time = Pick<
  OfflineScheduleType,
  "day" | "start_time" | "end_time" | "place"
>;

/** 겹치는지 볼 때 쓰는, 이미 자리를 차지한 것 */
export type Busy = { id: string; code?: string; name: string; times: Time[] };

/** 띄어쓰기와 가운뎃점을 빼고 견준다. 종정시와 시간표가 같은 이름을 다르게 띄운다 */
export const normalize = (name: string) =>
  name.replace(/[\s·ㆍ・]/g, "").toLowerCase();

/** 트랙 이름으로 이 학기의 트랙을 찾는다 */
export function findMajors(majors: MajorType[], tracks: string[]): MajorType[] {
  const byName = new Map(majors.map((item) => [normalize(item.name), item]));
  return tracks.flatMap((track) => byName.get(normalize(track)) ?? []);
}

export function clock(minutes: number): string {
  const minute = String(minutes % 60).padStart(2, "0");
  return `${Math.floor(minutes / 60)}:${minute}`;
}

/** 매주 있는 수업이 아니라, 100% 온라인 강의가 모여서 시험만 보는 시간인지. 장소 대신 이렇게 적혀 온다 */
export const isExam = (time: Pick<Time, "place">) => time.place === "시험시간";

/** "목 10:30~12:00", 시험 시간이면 "시험 목 10:30~12:00" */
export const timeLine = (time: Time) =>
  `${isExam(time) ? "시험 " : ""}${WeekdayKorMap[time.day]} ${clock(time.start_time)}~${clock(time.end_time)}`;

/** 요일 순서로 놓고, 같은 날 이어지는 수업은 하나로 붙인다 */
export function sessions(times: Time[]): Time[] {
  const sorted = [...times].sort(
    (a, b) =>
      WeekdayOrder[a.day] - WeekdayOrder[b.day] || a.start_time - b.start_time,
  );
  const out: Time[] = [];
  for (const time of sorted) {
    const last = out.at(-1);
    if (
      last?.day === time.day &&
      time.start_time <= last.end_time &&
      isExam(last) === isExam(time)
    )
      out[out.length - 1] = {
        ...last,
        end_time: Math.max(last.end_time, time.end_time),
      };
    else out.push(time);
  }
  return out;
}

/**
 * 여름방학에 듣는 상상더학기 분반인지. 같은 과목의 정규 분반에도 "(상상더학기)"라는 이름이 붙고
 * 정규 과목에도 Z분반이 있어서, 이름과 분반을 함께 본다.
 */
export const inSummer = (section: Section): boolean =>
  section.section === "Z" && section.name.includes("상상더학기");

/** 매주 있는 수업 시간이 없어 시간표에 칸으로 그릴 수 없는 분반인지 */
export const isUntimed = (section: Section) =>
  section.offline_schedules.every(isExam);

/** 시간이 없는 분반을 부르는 말 */
export const noTimeLabel = (section: Section) =>
  section.delivery_method === DeliveryMethodEnum.ONLINE
    ? "온라인"
    : "시간 없음";

/** 분반의 시간을 한 줄씩 적은 것. 시험 시간만 있으면 "온라인 · 시험 수 10:30~12:00" */
export function timeLines(section: Section): string[] {
  const lines = sessions(section.offline_schedules).map(timeLine);
  return isUntimed(section)
    ? [[noTimeLabel(section), ...lines].join(" · ")]
    : lines;
}

const overlaps = (a: Time, b: Time) =>
  a.day === b.day && a.start_time < b.end_time && b.start_time < a.end_time;

/** 이 시간들과 처음으로 겹치는 것 */
export const clashOf = (times: Time[], busy: Busy[]): Busy | undefined =>
  busy.find((item) =>
    item.times.some((a) => times.some((b) => overlaps(a, b))),
  );

/** 시간표에 담은 강의와 내 일정이 차지한 자리 */
export const busyOf = (
  sections: Section[],
  personals: PersonalScheduleType[],
): Busy[] => [
  ...sections.map((section) => ({
    id: section.id,
    code: section.code,
    name: section.name,
    times: section.offline_schedules,
  })),
  ...personals.map((personal) => ({
    id: personal.id,
    name: personal.personal_schedule_name,
    times: personal.offline_schedules,
  })),
];

/** 내 과정과 주야가 다른 분반이면 그 분반의 과정. 담을 수는 있지만 신청할 때 조건이 있다. 내 과정을 모르면 null */
export function crossOf(
  section: Section,
  mine: DayOrNightEnum | undefined,
): "주간" | "야간" | null {
  if (!mine || section.day_or_night === DayOrNightEnum.BOTH) return null;
  if (section.day_or_night === mine) return null;
  return section.day_or_night === DayOrNightEnum.NIGHT ? "야간" : "주간";
}

const TYPE_ORDER = Object.values(RequirementTypeEnum);
const rankOf = (type: RequirementTypeEnum) =>
  // 전공기초는 1학년 과목이라 전필보다 앞에 둔다
  type === RequirementTypeEnum.MAJOR_BASIC ? -1 : TYPE_ORDER.indexOf(type);

/** 분반의 순서: A, B, C … 다음에 숫자, 야간 분반(N, O …)은 원래 글자 순서대로 */
const bySection = (a: Section, b: Section) =>
  Number(/\d/.test(a.section)) - Number(/\d/.test(b.section)) ||
  a.section.localeCompare(b.section);

/** 분반들을 과목으로 묶는다. sorted면 이수구분, 이름 순서로 놓고, 아니면 이름 순서로만 놓는다 */
export function groupCourses(sections: Section[], byType: boolean): Course[] {
  const courses = new Map<string, Course>();
  for (const section of sections) {
    const course = courses.get(section.code);
    if (course) course.sections.push(section);
    else
      courses.set(section.code, {
        code: section.code,
        name: section.name,
        credit: section.credit,
        types: [...section.requirement_types].sort(
          (a, b) => rankOf(a) - rankOf(b),
        ),
        grades: section.grades,
        sections: [section],
      });
  }
  const list = [...courses.values()];
  list.forEach((course) => course.sections.sort(bySection));
  return list.sort(
    (a, b) =>
      (byType ? rankOf(a.types[0]) - rankOf(b.types[0]) : 0) ||
      a.name.localeCompare(b.name, "ko"),
  );
}

/**
 * 고른 요일 가운데 하루라도 수업이 있는 분반만 남긴다. 남는 분반이 없는 과목은 뺀다.
 * 시험 시간은 매주 있는 수업이 아니라서 세지 않는다.
 */
export function onDays(courses: Course[], days: WeekdayEnum[]): Course[] {
  if (days.length === 0) return courses;
  return courses.flatMap((course) => {
    const sections = course.sections.filter((section) =>
      section.offline_schedules.some(
        (time) => !isExam(time) && days.includes(time.day),
      ),
    );
    return sections.length > 0 ? { ...course, sections } : [];
  });
}

/** "전선 · 3학점 · V020009" */
export const courseMeta = (course: Course) =>
  [
    course.types.map((type) => RequirementTypeKorMap[type]).join("·"),
    `${course.credit}학점`,
    course.code,
  ].join(" · ");

/** 시간표에 그리는 칸 하나 */
export type Block = {
  key: string;
  day: number;
  start: number;
  end: number;
  title: string;
  sub?: string;
  /** 색 번호. 내 일정은 회색이다 */
  tone: number | "personal";
  onClick?: () => void;
};

/** 매주 있는 수업만 그린다. 시험 시간은 UntimedRow에 적는다 */
export const blocksOf = (
  section: Section,
  tone: number,
  onClick?: () => void,
): Block[] =>
  sessions(section.offline_schedules.filter((time) => !isExam(time))).map(
    (time) => ({
      key: `${section.id}-${time.day}-${time.start_time}`,
      day: WeekdayOrder[time.day] - 1,
      start: time.start_time,
      end: time.end_time,
      title: `${section.name} ${section.section}`,
      sub: time.place,
      tone,
      onClick,
    }),
  );

export const personalBlocks = (
  personal: PersonalScheduleType,
  onClick?: () => void,
): Block[] =>
  personal.offline_schedules.map((time) => ({
    key: `${personal.id}-${time.day}-${time.start_time}`,
    day: WeekdayOrder[time.day] - 1,
    start: time.start_time,
    end: time.end_time,
    title: personal.personal_schedule_name,
    sub: time.place,
    tone: "personal",
    onClick,
  }));

export const WEEKDAYS = Object.values(WeekdayEnum);

export const creditsOf = (sections: Section[]) =>
  sections.reduce((sum, section) => sum + section.credit, 0);

const TRACK_TYPES = [
  RequirementTypeEnum.MAJOR_BASIC,
  RequirementTypeEnum.MAJOR_REQUIRED,
  RequirementTypeEnum.MAJOR_ELECTIVE,
];

export type CreditPart = { label: string; credit: number };

/** 트랙 이름마다의 편성표 */
export type Curriculum = Record<
  string,
  { code: string | null; name: string; type: RequirementTypeEnum }[]
>;

/** 내 트랙 하나: 그 트랙의 편성표와, 이 학기에 그 트랙의 이름으로 열린 강의 */
export type MyTrack = { curriculum: Curriculum[string]; lectures: Section[] };

/** 그 트랙에서 이 과목의 이수구분을 찾는 함수. 편성표에 있으면 그것을, 없으면 강의시간표의 것을 쓴다 */
function typesIn({ curriculum, lectures }: MyTrack) {
  const planned = new Map<string, RequirementTypeEnum>();
  // 두 번 올라 있으면 앞의 것을 쓴다
  for (const { code, name, type } of [...curriculum].reverse())
    for (const key of [code, normalize(name)]) if (key) planned.set(key, type);
  const opened = new Map(
    lectures.map(({ code, requirement_types }) => [code, requirement_types]),
  );
  return ({ code, name }: Section): RequirementTypeEnum[] => {
    const type = planned.get(code) ?? planned.get(normalize(name));
    return type ? [type] : (opened.get(code) ?? []);
  };
}

/**
 * 이수구분마다의 학점. 같은 과목도 트랙마다 전필이거나 전선이라 내 트랙의 것으로 센다.
 * 두 트랙에 모두 있으면 전기, 전필, 전선 순서로 앞의 것 하나로만 센다.
 * 내 트랙을 모르면 과목에 적힌 대로 "전필·전선"이라 한다.
 */
export function creditsByType(
  sections: Section[],
  tracks: MyTrack[],
): CreditPart[] {
  const mine = tracks.map(typesIn);
  const parts = new Map<string, CreditPart & { rank: number }>();
  for (const section of sections) {
    const own = mine.flatMap((typesOf) => typesOf(section));
    const types = [...(own.length > 0 ? own : section.requirement_types)].sort(
      (a, b) => rankOf(a) - rankOf(b),
    );
    // 내 트랙에 없는 전공은 내 전필·전선이 아니다
    const known =
      own.length > 0 || mine.length === 0
        ? types
        : types.filter((type) => !TRACK_TYPES.includes(type));
    const label =
      known.length === 0
        ? "타 트랙"
        : mine.length > 0
          ? RequirementTypeKorMap[known[0]]
          : known.map((type) => RequirementTypeKorMap[type]).join("·");
    const part = parts.get(label);
    if (part) part.credit += section.credit;
    else
      parts.set(label, {
        label,
        credit: section.credit,
        rank: known.length > 0 ? rankOf(known[0]) : TYPE_ORDER.length,
      });
  }
  return [...parts.values()]
    .filter((part) => part.credit > 0)
    .sort((a, b) => a.rank - b.rank)
    .map(({ label, credit }) => ({ label, credit }));
}

/** "2026-2" → "2026년 2학기" */
export function semesterName(semester: string): string {
  const [year, term] = semester.split("-");
  return `${year}년 ${term}학기`;
}
