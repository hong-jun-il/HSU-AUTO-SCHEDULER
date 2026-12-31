import { RequirementLine, TakenCourse } from "./record";

/** 언제 듣는지. term은 아직 열린 적이 없어 모르면 null이다 */
type Slot = { grade: number; term: number | null };
export type RequiredCourse = {
  code: string | null;
  name: string;
  /** 1·2학기에 다 열리면 둘이다 */
  slots: Slot[];
};
/** 이수했는지: 이수, 듣는 중, 미이수 */
export type Progress = "done" | "now" | "left";

/** 그 학번과 트랙의 졸업요건. 내가 얼마나 채웠는지는 이수내역(graduation)에 있다 */
export type Requirements = {
  /** 비교과 포인트 */
  points: number;
  min_gpa: number;
  /** 16학번 이전은 기준을 몰라 null이다 */
  general: {
    /** 선택필수교양에서 채워야 하는 영역의 수 */
    areas: number;
    area_names: string[];
    /** 교양필수. alternatives는 대신 인정되는 과목이다 */
    courses: { name: string; alternatives: string[] }[];
  } | null;
  tracks: Record<
    string,
    {
      basic: RequiredCourse[];
      required: RequiredCourse[];
      certification: {
        /** 몇 개 이상 채워야 하는지. 학교 자료에 적혀 있지 않으면 null */
        min: number | null;
        options: string[];
        /** 위와 따로 꼭 채워야 하는 것 */
        also?: string[];
        source: string;
      } | null;
    }
  >;
};

const plain = (name: string) => name.replace(/[\s·ㆍ・/]/g, "").toLowerCase();

const progressOf = (hits: TakenCourse[]): Progress =>
  hits.some((course) => !course.in_progress)
    ? "done"
    : hits.length > 0
      ? "now"
      : "left";

/** 전공을 이수했는지. 코드가 바뀐 과목은 이름으로 찾는다 */
export const majorProgress = (
  { code, name }: Pick<RequiredCourse, "code" | "name">,
  taken: TakenCourse[],
): Progress =>
  progressOf(
    taken.filter(
      (course) =>
        (code !== null && course.code === code) ||
        plain(course.name) === plain(name),
    ),
  );

/** 교양필수를 이수했는지. "영어커뮤니케이션 독해/작문 Ⅰ"처럼 뒤에 수준이 붙은 과목도 같은 과목이다 */
export const generalProgress = (
  { name, alternatives }: { name: string; alternatives: string[] },
  taken: TakenCourse[],
): Progress =>
  progressOf(
    taken.filter((course) =>
      [name, ...alternatives].some((item) =>
        plain(course.name).startsWith(plain(item)),
      ),
    ),
  );

/** 듣는 때: "3학년 1학기", 두 학기에 다 열리면 "1학년 1·2학기" */
export const slotLabel = (slots: Slot[]): string =>
  [...new Set(slots.map((slot) => slot.grade))]
    .map((grade) => {
      const terms = slots.flatMap((slot) =>
        slot.grade === grade && slot.term ? [slot.term] : [],
      );
      return terms.length > 0
        ? `${grade}학년 ${terms.join("·")}학기`
        : `${grade}학년`;
    })
    .join(", ");

/** 이수내역의 이름을 과목 옆에 적는 이수구분으로 */
const LABELS: Record<string, string> = { 기초: "전기", 필수: "전필" };
export const labelOf = (name: string) => LABELS[name] ?? name;

/** 그 줄에 남은 것 한마디: "전필 12학점 남음" */
export const leftOf = (line: RequirementLine): string => {
  // 학점은 찼는데 채우지 못했으면 영역이 모자란 것이다
  const parts = line.parts
    .filter((part) => !part.met)
    .map((part) =>
      part.required > part.earned
        ? `${labelOf(part.name)} ${part.required - part.earned}학점`
        : `${labelOf(part.name)} 영역`,
    );
  if (parts.length > 0) return `${parts.join(", ")} 남음`;
  const credit = line.required - line.earned - line.in_progress;
  return credit > 0 ? `${credit}학점 남음` : "다 채웠어요";
};

/** "1개 이상", 모두 채워야 하면 "모두". 몇 개인지 모르면 null */
export const certificationCount = (
  min: number | null,
  options: string[],
): string | null =>
  min === null ? null : min >= options.length ? "모두" : `${min}개 이상`;
