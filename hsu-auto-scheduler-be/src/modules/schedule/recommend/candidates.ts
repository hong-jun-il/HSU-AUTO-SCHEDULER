import { DayOrNightEnum } from 'src/common/enums/day_or_night.enum';
import { DeliveryMethodEnum } from 'src/common/enums/delivery_method.enum';
import { RequirementTypeEnum as Type } from 'src/common/enums/requirement_type.enum';
import { WeekdayEnum } from 'src/common/enums/weekday.enum';
import { FillDto, FillKind, RecommendDto } from '../dto/recommend.dto';

/** 과목이 어느 학과(트랙, 교양)의 어떤 구분으로 몇 학년에 열렸는지 */
export interface CourseLink {
  major_id: string;
  /** 교양을 여는 곳(교양필수, 선택필수교양, 일반교양, 일반선택)인지. 사이버대 과목은 아니다 */
  general: boolean;
  type: Type;
  grade: number;
  grade_limit: number | null;
}

export interface OpenLecture {
  id: string;
  code: string;
  name: string;
  section: string;
  credit: number;
  links: CourseLink[];
  delivery_method: DeliveryMethodEnum;
  day_or_night: DayOrNightEnum;
  remark: string | null;
  offline_schedules: {
    day: WeekdayEnum;
    start_time: number;
    end_time: number;
  }[];
}

/** 추천하지 못한 까닭. 화면이 이 값으로 안내 문구를 고른다 */
export type NoResult =
  | 'MUST_UNAVAILABLE' // 꼭 넣을 과목이 열리지 않거나 조건에 맞는 분반이 없다
  | 'MUST_OVER_CREDIT' // 꼭 넣을 과목만으로 최대 학점을 넘는다
  | 'MUST_CONFLICT' // 꼭 넣을 과목끼리 겹친다
  | 'NO_COURSE'; // 조건에 맞는 강의가 없다

export interface Candidates<T extends OpenLecture> {
  lectures: T[];
  lines: { credit: number; weight: number }[];
  eligible: Record<string, number[]>;
  reason: NoResult | null;
  /** 까닭이 되는 과목의 이름 */
  names: string[];
}

/** 먼저 채울 순서. 전기·전필은 열리는 학기가 정해져 있어 가장 먼저 채운다 */
const WEIGHT: Record<FillKind, number> = {
  BASIC: 5,
  REQUIRED: 5,
  ELECTIVE: 3,
  MAJOR: 3,
  GENERAL_REQUIRED: 2,
  GENERAL_SELECTIVE: 2,
  GENERAL: 2,
  FREE: 1,
};

const MAJOR_TYPES: Partial<Record<FillKind, Type[]>> = {
  BASIC: [Type.MAJOR_BASIC],
  REQUIRED: [Type.MAJOR_REQUIRED],
  ELECTIVE: [Type.MAJOR_ELECTIVE],
  MAJOR: [Type.MAJOR_BASIC, Type.MAJOR_REQUIRED, Type.MAJOR_ELECTIVE],
};
const GENERAL_TYPES: Partial<Record<FillKind, Type[]>> = {
  GENERAL_SELECTIVE: [Type.REQUIRED_GENERAL_ELECTIVE],
  GENERAL: [Type.REQUIRED_GENERAL_ELECTIVE, Type.GENERAL_ELECTIVE],
  FREE: [
    Type.REQUIRED_GENERAL_ELECTIVE,
    Type.GENERAL_ELECTIVE,
    Type.FREE_ELECTIVE,
  ],
};

/** 아무나 신청할 수 없는 강의의 비고. 직접 담을 수는 있지만 추천하지는 않는다 */
const RESTRICTED = /학과신청|군사학|수준별/;
/** 유학생 대상이거나 신입생 반이 정해져 있는 교양 */
const UNSUITED = /한국어|길라잡이/;

export const norm = (name: string) => name.replace(/[\s·ㆍ・/]/g, '');

const overlaps = (
  lecture: OpenLecture,
  blocked: RecommendDto['blocked'],
): boolean =>
  lecture.offline_schedules.some((time) =>
    blocked.some(
      (block) =>
        block.day === time.day &&
        time.start_time < block.end_time &&
        block.start_time < time.end_time,
    ),
  );

/** 그 학년이 들을 수 있는 과목인지. 들은 과목을 알면 놓친 아래 학년 과목도 넣는다 */
function gradeFits(link: CourseLink, request: RecommendDto): boolean {
  if (link.grade_limit !== null && link.grade_limit !== request.grade)
    return false;
  if (link.grade === 0 || link.grade === request.grade) return true;
  return Boolean(request.taken) && link.grade < request.grade;
}

function fits(lecture: OpenLecture, fill: FillDto, request: RecommendDto) {
  const links = lecture.links.filter((link) => gradeFits(link, request));
  const majors = MAJOR_TYPES[fill.kind];
  if (majors)
    return links.some(
      (link) => link.major_id === fill.major_id && majors.includes(link.type),
    );

  const general = links.filter((link) => link.general);
  if (fill.kind === 'GENERAL_REQUIRED') {
    const names = (fill.names ?? []).map(norm);
    return (
      general.some((link) => link.type === Type.GENERAL_REQUIRED) &&
      names.includes(norm(lecture.name))
    );
  }
  // 이름이 영어뿐인 교양은 영어로 하는 강의다
  const korean = /[가-힣]/.test(lecture.name.replace(/\([^)]*\)/g, ''));
  if (
    korean &&
    !UNSUITED.test(lecture.name) &&
    general.some((link) => GENERAL_TYPES[fill.kind]?.includes(link.type))
  )
    return true;
  // 기준을 넘긴 트랙 전공도 자유선택이 된다
  return (
    fill.kind === 'FREE' &&
    links.some(
      (link) =>
        MAJOR_TYPES.MAJOR?.includes(link.type) &&
        request.fills.some((other) => other.major_id === link.major_id),
    )
  );
}

/**
 * 여름방학에 듣는 상상더학기 분반인지. 2학기 목록에 섞여 온다.
 * 과목 이름은 과목코드마다 하나만 저장해서 같은 과목의 정규 분반에도 "(상상더학기)"가 붙는다.
 * 정규 과목에도 Z분반이 있으므로 이름과 분반을 함께 본다.
 */
const inSummer = (lecture: OpenLecture): boolean =>
  lecture.section === 'Z' && lecture.name.includes('상상더학기');

/** 자동으로 골라도 되는 분반인지 */
function open(lecture: OpenLecture, request: RecommendDto): boolean {
  const online = lecture.delivery_method === DeliveryMethodEnum.ONLINE;
  return (
    !inSummer(lecture) &&
    [DayOrNightEnum.BOTH, request.day_or_night].includes(
      lecture.day_or_night,
    ) &&
    (online ? request.include_online : lecture.offline_schedules.length > 0) &&
    !overlaps(lecture, request.blocked)
  );
}

/** 한 학기의 강의에서 추천에 쓸 분반을 고르고, 과목마다 어느 줄을 채울 수 있는지 적는다. */
export function pickCandidates<T extends OpenLecture>(
  lectures: T[],
  request: RecommendDto,
): Candidates<T> {
  const fills = request.fills.filter((fill) => fill.credit > 0);
  const lines = fills.map((fill) => ({
    credit: Math.ceil(fill.credit),
    weight: WEIGHT[fill.kind],
  }));
  const none = (reason: NoResult, names: string[] = []): Candidates<T> => ({
    lectures: [],
    lines,
    eligible: {},
    reason,
    names,
  });

  const mustIds = new Set(request.must_lecture_ids);
  const fixed = lectures.filter((lecture) => mustIds.has(lecture.id));
  const fixedCodes = new Set(fixed.map((lecture) => lecture.code));
  const mustCodes = new Set(
    request.must_codes.filter((code) => !fixedCodes.has(code)),
  );
  if (fixed.length < mustIds.size) return none('MUST_UNAVAILABLE');

  const wanted = lectures.filter(
    (lecture) => mustCodes.has(lecture.code) && open(lecture, request),
  );
  const missing = [...mustCodes].filter(
    (code) => !wanted.some((lecture) => lecture.code === code),
  );
  if (missing.length > 0)
    return none(
      'MUST_UNAVAILABLE',
      missing.map(
        (code) =>
          lectures.find((lecture) => lecture.code === code)?.name ?? code,
      ),
    );

  const credits = new Map(
    [...fixed, ...wanted].map((lecture) => [lecture.code, lecture.credit]),
  );
  const mustCredit = [...credits.values()].reduce((a, b) => a + b, 0);
  if (mustCredit > request.max_credit) return none('MUST_OVER_CREDIT');

  const takenCodes = new Set(request.taken?.map((course) => course.code));
  const takenNames = new Set(request.taken?.map((course) => norm(course.name)));
  const taken = (lecture: OpenLecture) =>
    takenCodes.has(lecture.code) || takenNames.has(norm(lecture.name));
  const must = new Set([...fixedCodes, ...mustCodes]);
  const automatic = lectures.filter(
    (lecture) =>
      !must.has(lecture.code) &&
      lecture.credit > 0 &&
      lecture.credit <= request.max_credit - mustCredit &&
      !taken(lecture) &&
      !RESTRICTED.test(lecture.remark ?? '') &&
      !lecture.name.includes('(IPP)') &&
      open(lecture, request),
  );

  const eligible: Record<string, number[]> = {};
  for (const lecture of [...fixed, ...wanted, ...automatic]) {
    // 들은 과목을 꼭 넣으면 재수강이다. 새로 느는 학점이 없어 어느 줄도 채우지 않는다
    if (lecture.code in eligible || taken(lecture)) continue;
    const numbers = fills.flatMap((fill, i) =>
      fits(lecture, fill, request) ? [i] : [],
    );
    if (numbers.length > 0) eligible[lecture.code] = numbers;
  }
  const picked = [
    ...fixed,
    ...wanted,
    ...automatic.filter((lecture) => lecture.code in eligible),
  ];
  if (picked.length === 0) return none('NO_COURSE');
  return { lectures: picked, lines, eligible, reason: null, names: [] };
}
