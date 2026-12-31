import { DayOrNightEnum } from 'src/common/enums/day_or_night.enum';
import { DeliveryMethodEnum } from 'src/common/enums/delivery_method.enum';
import { RequirementTypeEnum as Type } from 'src/common/enums/requirement_type.enum';
import { WeekdayEnum } from 'src/common/enums/weekday.enum';
import { FillDto, FillKind, RecommendDto } from '../dto/recommend.dto';

/** 강의시간표에서 과목이 어느 학과(트랙, 교양)의 어떤 구분으로 몇 학년에 열렸는지 */
export interface CourseLink {
  major: string;
  /** 교양을 여는 곳(교양필수, 선택필수교양, 일반교양, 일반선택)인지. 사이버대 과목은 아니다 */
  general: boolean;
  type: Type;
  grade: number;
  grade_limit: number | null;
}

/** 편성표의 과목 하나 (계산 서버의 /student/curriculum) */
export interface CurriculumCourse {
  code: string | null;
  name: string;
  type: Type;
  /** 0은 학년이 정해지지 않은 과목 */
  grade: number;
}
/** 트랙 이름마다의 편성표 */
export type Curriculum = Record<string, CurriculumCourse[]>;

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
    place: string;
  }[];
}

/** 추천하지 못한 까닭. 화면이 이 값으로 안내 문구를 고른다 */
export type NoResult =
  | 'MUST_UNAVAILABLE' // 꼭 넣을 과목이 열리지 않거나 조건에 맞는 분반이 없다
  | 'MUST_OVER_CREDIT' // 꼭 넣을 과목만으로 최대 학점을 넘는다
  | 'MUST_CONFLICT' // 꼭 넣을 과목끼리 겹친다
  | 'NO_COURSE'; // 조건에 맞는 강의가 없다

/** 과목을 넣을 수 있는 자리 (트랙 하나 또는 교양): 채울 수 있는 줄과 요건의 번호 */
export interface Place {
  lines: number[];
  goals: number[];
}

export interface Candidates<T extends OpenLecture> {
  lectures: T[];
  /** counted가 false면 채워도 졸업까지 남은 학점이 주는 것으로 치지 않는다 */
  lines: { credit: number; counted: boolean }[];
  /** required는 정해진 과목으로만 채우는 요건이다. 가장 먼저 채운다 */
  goals: { credit: number; major: boolean; required: boolean }[];
  places: Record<string, Place[]>;
  reason: NoResult | null;
  /** 까닭이 되는 과목의 이름 */
  names: string[];
}

const MAJORS = [Type.MAJOR_BASIC, Type.MAJOR_REQUIRED, Type.MAJOR_ELECTIVE];
const GENERALS = [
  Type.GENERAL_REQUIRED,
  Type.REQUIRED_GENERAL_ELECTIVE,
  Type.GENERAL_ELECTIVE,
];
/** 줄(요건)마다 채울 수 있는 이수구분. 자유선택은 무엇으로든 채운다 */
const ACCEPTS: Record<FillKind, Type[] | null> = {
  BASIC: [Type.MAJOR_BASIC],
  REQUIRED: [Type.MAJOR_REQUIRED],
  ELECTIVE: [Type.MAJOR_ELECTIVE],
  MAJOR: MAJORS,
  GENERAL_REQUIRED: [Type.GENERAL_REQUIRED],
  GENERAL_SELECTIVE: [Type.REQUIRED_GENERAL_ELECTIVE],
  GENERAL: GENERALS,
  FREE: null,
};
const OF_TRACK: FillKind[] = ['BASIC', 'REQUIRED', 'ELECTIVE', 'MAJOR'];
/** 다른 과목으로 대신할 수 없는 요건 */
const FIXED: FillKind[] = ['BASIC', 'REQUIRED', 'GENERAL_REQUIRED'];

/** 아무나 신청할 수 없는 강의의 비고. 직접 담을 수는 있지만 추천하지는 않는다 */
const RESTRICTED = /학과신청|군사학|수준별/;
/** 유학생 대상이거나 신입생 반이 정해져 있는 교양 */
const UNSUITED = /한국어|길라잡이/;

export const norm = (name: string) => name.replace(/[\s·ㆍ・/]/g, '');

/** 100% 온라인 강의가 모여서 시험만 보는 시간. 학교 자료에 장소 대신 이렇게 적혀 온다 */
const EXAM_PLACE = '시험시간';

/** 매주 있는 수업이 빼고 싶은 시간과 겹치는지. 시험 시간은 매주 있는 것이 아니라 보지 않는다 */
const overlaps = (
  lecture: OpenLecture,
  blocked: RecommendDto['blocked'],
): boolean =>
  lecture.offline_schedules.some(
    (time) =>
      time.place !== EXAM_PLACE &&
      blocked.some(
        (block) =>
          block.day === time.day &&
          time.start_time < block.end_time &&
          block.start_time < time.end_time,
      ),
  );

/** 그 학년이 들을 수 있는 과목인지. 들은 과목을 알면 놓친 아래 학년 과목도 넣는다 */
const gradeFits = (grade: number, request: RecommendDto): boolean =>
  grade === 0 ||
  grade === request.grade ||
  (Boolean(request.taken) && grade < request.grade);

/** 과목이 들어가는 곳 하나: 내 트랙의 전공이거나, 교양이거나, 어느 것도 아니다 (type이 null) */
interface Slot {
  track: string | null;
  type: Type | null;
  grade: number;
}

/** 편성표에서 과목코드나 이름으로 찾는 표. 두 번 올라 있으면 앞의 것을 쓴다 */
function indexOf(courses: CurriculumCourse[]): Map<string, CurriculumCourse> {
  const out = new Map<string, CurriculumCourse>();
  for (const course of courses)
    for (const key of [course.code, norm(course.name)])
      if (key && !out.has(key)) out.set(key, course);
  return out;
}

/**
 * 과목이 내 졸업요건의 어디에 들어가는지. 내 트랙마다 편성표를 먼저 보고, 없으면 강의시간표의 구분을 본다.
 * 편성표에 있는 과목이 강의시간표에는 다른 트랙의 이름으로만 열리기도 한다.
 */
function slotsOf(
  lecture: OpenLecture,
  tracks: { name: string; courses: Map<string, CurriculumCourse> }[],
): Slot[] {
  const majors = tracks.flatMap<Slot>(({ name, courses }) => {
    const hit =
      courses.get(lecture.code) ??
      courses.get(norm(lecture.name)) ??
      lecture.links.find(
        (link) => norm(link.major) === norm(name) && MAJORS.includes(link.type),
      );
    return hit ? [{ track: name, type: hit.type, grade: hit.grade }] : [];
  });
  // 전공기초는 전공기초인 트랙에만 넣는다 (졸업요건 판정과 같게)
  const basic = majors.filter((slot) => slot.type === Type.MAJOR_BASIC);
  if (majors.length > 0) return basic.length > 0 ? basic : majors;
  for (const type of GENERALS) {
    const link = lecture.links.find(
      (item) => item.general && item.type === type,
    );
    if (link) return [{ track: null, type, grade: link.grade }];
  }
  return [{ track: null, type: null, grade: 0 }];
}

/** 알아서 넣어도 되는 과목인지. 꼭 넣을 과목은 보지 않는다 */
function suits(lecture: OpenLecture, slots: Slot[], request: RecommendDto) {
  if (
    lecture.links.some(
      (link) => link.grade_limit !== null && link.grade_limit !== request.grade,
    ) ||
    !slots.some((slot) => gradeFits(slot.grade, request))
  )
    return false;
  const { track, type } = slots[0];
  if (track !== null) return true;
  // 일반선택과 남의 전공은 알아서 넣지 않는다
  if (type === null) return false;
  if (type === Type.GENERAL_REQUIRED)
    return request.fills.some((fill) =>
      fill.names?.some((name) => norm(name) === norm(lecture.name)),
    );
  // 이름이 영어뿐인 교양은 영어로 하는 강의다
  return (
    /[가-힣]/.test(lecture.name.replace(/\([^)]*\)/g, '')) &&
    !UNSUITED.test(lecture.name)
  );
}

/** 요건마다 부족한 학점을 받지 않았으면 채울 줄로 셈한다: 트랙의 줄을 더하면 그 트랙의 부족한 학점이다 */
function shortagesOf(fills: FillDto[], tracks: string[]): FillDto[] {
  const sum = (kinds: FillKind[] | null, track?: string) =>
    fills
      .filter(
        (fill) =>
          (!kinds || kinds.includes(fill.kind)) &&
          (!track || fill.track === track),
      )
      .reduce((total, fill) => total + fill.credit, 0);
  const generals: FillKind[] = [
    'GENERAL_REQUIRED',
    'GENERAL_SELECTIVE',
    'GENERAL',
  ];
  return [
    ...tracks.flatMap<FillDto>((track) => [
      { kind: 'BASIC', credit: sum(['BASIC'], track), track },
      { kind: 'REQUIRED', credit: sum(['REQUIRED'], track), track },
      { kind: 'MAJOR', credit: sum(OF_TRACK, track), track },
    ]),
    { kind: 'GENERAL_REQUIRED', credit: sum(['GENERAL_REQUIRED']) },
    { kind: 'GENERAL_SELECTIVE', credit: sum(['GENERAL_SELECTIVE']) },
    { kind: 'GENERAL', credit: sum(generals) },
    { kind: 'FREE', credit: sum(null) },
  ];
}

/** 이 자리의 과목이 채울 수 있는 줄(요건)의 번호 */
const numbersOf = (slot: Slot, items: FillDto[]): number[] =>
  items.flatMap((item, number) => {
    const accepts = ACCEPTS[item.kind];
    const fits =
      !accepts ||
      (slot.type !== null &&
        accepts.includes(slot.type) &&
        (!OF_TRACK.includes(item.kind) ||
          norm(item.track ?? '') === norm(slot.track ?? '')));
    return fits ? [number] : [];
  });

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

/** 한 학기의 강의에서 추천에 쓸 분반을 고르고, 과목마다 어느 줄과 요건을 채울 수 있는지 적는다. */
export function pickCandidates<T extends OpenLecture>(
  lectures: T[],
  request: RecommendDto,
  curriculum: Curriculum,
): Candidates<T> {
  // 안 들은 영역의 몫은 선택필수교양으로 채울 수는 있지만, 어느 영역인지 몰라 줄었다고 치지 않는다
  const fills = request.fills
    .flatMap(({ areas = 0, ...fill }) => [
      { ...fill, credit: fill.credit - areas, counted: true },
      { ...fill, credit: areas, counted: false },
    ])
    .filter((fill) => fill.credit > 0);
  const lines = fills.map(({ credit, counted }) => ({
    credit: Math.ceil(credit),
    counted,
  }));
  const shortages = (
    request.shortages ?? shortagesOf(request.fills, request.tracks)
  ).filter((shortage) => shortage.credit > 0);
  const goals = shortages.map(({ kind, credit }) => ({
    credit: Math.ceil(credit),
    major: OF_TRACK.includes(kind),
    required: FIXED.includes(kind),
  }));
  const none = (reason: NoResult, names: string[] = []): Candidates<T> => ({
    lectures: [],
    lines,
    goals,
    places: {},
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

  const tracks = request.tracks.map((name) => ({
    name,
    courses: indexOf(curriculum[name] ?? []),
  }));
  const places: Record<string, Place[]> = {};
  for (const lecture of [...fixed, ...wanted, ...automatic]) {
    // 들은 과목을 꼭 넣으면 재수강이다. 새로 느는 학점이 없어 어느 줄도 채우지 않는다
    if (lecture.code in places || taken(lecture)) continue;
    const slots = slotsOf(lecture, tracks);
    if (!must.has(lecture.code) && !suits(lecture, slots, request)) continue;
    const fitting = slots
      .map((slot) => ({
        lines: numbersOf(slot, fills),
        goals: numbersOf(slot, shortages),
      }))
      .filter((place) => place.lines.length > 0);
    if (fitting.length > 0) places[lecture.code] = fitting;
  }
  const picked = [
    ...fixed,
    ...wanted,
    ...automatic.filter((lecture) => lecture.code in places),
  ];
  if (picked.length === 0) return none('NO_COURSE');
  return { lectures: picked, lines, goals, places, reason: null, names: [] };
}
