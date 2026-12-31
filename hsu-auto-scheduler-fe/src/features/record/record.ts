import { DayOrNightEnum } from "@/enums/day_or_night.enum";
import { create } from "zustand";
import { persist } from "zustand/middleware";

/** 졸업까지 채울 학점 한 줄 (서버의 FillKind와 같다) */
export type FillKind =
  | "BASIC"
  | "REQUIRED"
  | "ELECTIVE"
  | "MAJOR"
  | "GENERAL_REQUIRED"
  | "GENERAL_SELECTIVE"
  | "GENERAL"
  | "FREE";

export type Fill = {
  kind: FillKind;
  credit: number;
  /** 트랙 이름 */
  major?: string;
  names?: string[];
  /** 선택필수교양에서, 안 들은 영역 때문에 추천으로 줄일 수 없는 학점 */
  areas?: number;
};

/** 한 학기를 짤 때 쓰는 값 */
export type TermPlan = {
  grade: number;
  term: number;
  max_credit: number;
  fills: Fill[];
  /** 요건마다 부족한 학점. fills와 달리 겹쳐 센다. 예전에 불러온 이수내역에는 없다 */
  shortages?: Fill[];
};

export type RequirementLine = {
  key: "track1" | "track2" | "general" | "free";
  name: string;
  earned: number;
  in_progress: number;
  required: number;
  parts: { name: string; earned: number; required: number; met: boolean }[];
};

export type TakenCourse = {
  code: string | null;
  name: string;
  credit: number;
  category: string;
  semester: string;
  grade: number;
  term: number;
  in_progress: boolean;
};

/** 수강신청서에 적힌 이번 학기 강의 */
export type Enrolled = {
  semester: string;
  lectures: { code: string | null; section: string | null; name: string }[];
};

/** 종정시에서 불러온 이수내역. 이름과 학번은 따로 온다 (account.ts). 성적은 오지 않는다 */
export type StudentRecord = {
  /** 예전에 불러온 이수내역에는 없다 */
  admission_year?: number;
  day_or_night: DayOrNightEnum.DAY | DayOrNightEnum.NIGHT;
  tracks: string[];
  /** 지금 다니는 학기 (예: 2026-2) */
  semester: string;
  graduation: {
    earned: number;
    in_progress: number;
    required: number;
    remaining: number;
    lines: RequirementLine[];
  };
  courses: TakenCourse[];
  /** 신청한 강의가 없으면 null. 이 값이 생기기 전에 불러온 이수내역에는 없다 */
  enrolled?: Enrolled | null;
  /** 지금 학기를 다시 짤 때와 다음 학기를 짤 때 */
  current: TermPlan;
  next: TermPlan;
};

/** 학년, 주야, 트랙. 이수내역을 불러오지 않은 사람이 직접 고른다 */
export type Profile = {
  grade: number;
  day_or_night: DayOrNightEnum.DAY | DayOrNightEnum.NIGHT;
  tracks: string[];
};

type StudentStore = {
  record: StudentRecord | null;
  profile: Profile | null;
  setRecord: (record: StudentRecord) => void;
  clearRecord: () => void;
  setProfile: (profile: Profile) => void;
};

/** 이 브라우저에 둔다. 로그인해 있는 동안은 서버의 것으로 새로 고친다 (account/sync.ts) */
export const useStudentStore = create<StudentStore>()(
  persist(
    (set) => ({
      record: null,
      profile: null,
      setRecord: (record) => set({ record }),
      clearRecord: () => set({ record: null }),
      setProfile: (profile) => set({ profile }),
    }),
    { name: "Scheduler-Student", version: 1 },
  ),
);

/** 짜려는 학기가 다니는 학기보다 뒤면 다음 학기의 값을 쓴다 */
export const isNext = (record: StudentRecord, semester: string) =>
  semester > record.semester;

export const planFor = (record: StudentRecord, semester: string): TermPlan =>
  isNext(record, semester) ? record.next : record.current;

/** 그 학기를 짤 때 이미 들은 것으로 볼 과목. 지금 학기를 다시 짤 때는 지금 듣는 과목을 뺀다 */
export const takenBefore = (record: StudentRecord, semester: string) =>
  isNext(record, semester)
    ? record.courses
    : record.courses.filter((course) => course.semester !== record.semester);

/**
 * 편성표를 고르는 데 쓰는 입학 연도. 이수내역이 없으면 쉬지 않고 다녔다고 보고 학년으로 셈한다.
 */
export const admissionYearOf = (
  record: StudentRecord | null,
  grade: number,
  semester: string,
) => record?.admission_year ?? Number(semester.split("-")[0]) - grade + 1;

const NO_TRACKS: string[] = [];

/** 화면에 쓸 학년·주야·트랙. 이수내역이 있으면 그것을, 트랙이 아직 없으면 직접 고른 트랙을 쓴다 */
export function profileFor(
  { record, profile }: Pick<StudentStore, "record" | "profile">,
  semester: string,
): Profile | null {
  if (!record) return profile;
  return {
    grade: planFor(record, semester).grade,
    day_or_night: record.day_or_night,
    tracks:
      record.tracks.length > 0 ? record.tracks : (profile?.tracks ?? NO_TRACKS),
  };
}

export const profileLabel = (profile: Profile) =>
  [
    `${profile.grade}학년`,
    ...(profile.day_or_night === DayOrNightEnum.NIGHT ? ["야간"] : []),
    ...profile.tracks,
  ].join(" · ");
