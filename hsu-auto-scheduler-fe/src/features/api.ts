import { CPSATSolutionType } from "@/types/CPSATSolution.type";
import { MajorType } from "@/types/major.type";
import { CourseType } from "@/types/schemas/course.schema";
import { SemesterType } from "@/types/semester.type";
import { WeekdayEnum } from "@/enums/weekday.enum";
import type { Student } from "./account/account";
import type { SavedTimetable, TimetableContent } from "./account/merge";
import { Curriculum } from "./timetable/lectures";
import { FillKind, StudentRecord } from "./record/record";
import { Requirements } from "./record/requirements";

type RequestFill = {
  kind: FillKind;
  credit: number;
  track?: string;
  names?: string[];
  areas?: number;
};

export type RecommendRequest = {
  semester_id: string;
  grade: number;
  day_or_night: string;
  max_credit: number;
  daily_lecture_limit: number;
  include_online: boolean;
  admission_year: number;
  tracks: string[];
  fills: RequestFill[];
  shortages?: RequestFill[];
  must_lecture_ids: string[];
  must_codes: string[];
  taken: { code: string | null; name: string }[] | null;
  blocked: { day: WeekdayEnum; start_time: number; end_time: number }[];
};

export type RecommendResult = {
  total_combination_count: number;
  solutions: CPSATSolutionType[];
  reason:
    | "MUST_UNAVAILABLE"
    | "MUST_OVER_CREDIT"
    | "MUST_CONFLICT"
    | "NO_COURSE"
    | null;
  names: string[];
};

/** 저장해 둔 내 것 */
export type Me = {
  student: Student;
  record: StudentRecord;
  timetables: SavedTimetable[];
};
export type ImportResult = Me & { token: string };

/** 서버가 알려 준 까닭이 들어 있는 오류. 서버에 닿지 못했으면 status가 0이다 */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
  }
}

async function call<T>(
  path: string,
  body?: unknown,
  {
    signal,
    token,
    method = body === undefined ? "GET" : "POST",
  }: {
    signal?: AbortSignal;
    token?: string;
    method?: "GET" | "POST" | "PUT" | "DELETE";
  } = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${process.env.NEXT_PUBLIC_BASE_URL}${path}`, {
      method,
      signal,
      headers: {
        ...(body !== undefined && { "Content-Type": "application/json" }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
      // 저장하는 중에 창을 닫아도 끝까지 보낸다
      keepalive: method === "PUT",
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError("서버에 연결하지 못했어요.", 0);
  }
  const json = await response.json().catch(() => null);
  if (!response.ok)
    throw new ApiError(
      response.status === 429 && !json?.error
        ? "요청이 많아요. 잠시 뒤에 해 주세요."
        : json?.error
          ? json.message
          : "불러오지 못했어요. 잠시 뒤에 해 주세요.",
      response.status,
      json?.error,
    );
  return json.data as T;
}

export const api = {
  semesters: () => call<SemesterType[]>("/schedule/get-semesters"),
  majors: (semester: string) =>
    call<MajorType[]>(
      `/schedule/get-majors?semesterId=${encodeURIComponent(semester)}`,
    ),
  /** 그 학번이 따르는, 트랙마다의 편성표 */
  curriculum: (admissionYear: number, tracks: string[]) =>
    call<Curriculum>(
      `/schedule/get-curriculum?${new URLSearchParams([
        ["admissionYear", String(admissionYear)],
        ...tracks.map((track) => ["tracks", track]),
      ])}`,
    ),
  /** 그 학번과 트랙들의 졸업요건 */
  requirements: (admissionYear: number, tracks: string[]) =>
    call<Requirements>(
      `/schedule/get-requirements?${new URLSearchParams([
        ["admissionYear", String(admissionYear)],
        ...tracks.map((track) => ["tracks", track]),
      ])}`,
    ),
  /** 분반 번호마다 시간표에 담은 사람 수. 아무도 담지 않은 분반은 없다 */
  pickCounts: (semester: string) =>
    call<Record<string, number>>(
      `/schedule/get-pick-counts?semesterId=${encodeURIComponent(semester)}`,
    ),
  /** 한 학기의 분반 전부. majorId를 주면 그 트랙에 열린 것만, 그 트랙에서의 이수구분과 학년으로 준다 */
  lectures: async (semester: string, majorId: string | null) => {
    const { courses } = await call<{ courses: CourseType[] }>(
      "/schedule/get-courses",
      {
        filters: {
          semester_id: semester,
          major_id: majorId,
          search: null,
          grade: null,
          day_or_night: null,
          no_class_days: [],
          personal_schedules: [],
          selected_courses: [],
          has_lunch_break: false,
        },
      },
    );
    return courses;
  },
  recommend: (request: RecommendRequest, signal: AbortSignal) =>
    call<RecommendResult>("/schedule/recommend", request, { signal }),
  importRecord: (id: string, password: string) =>
    call<ImportResult>("/student/import", { id, password, agreed: true }),
  me: (token: string) => call<Me>("/student/me", undefined, { token }),
  logout: (token: string) =>
    call<null>("/student/logout", undefined, { token, method: "POST" }),
  removeMe: (token: string) =>
    call<null>("/student/me", undefined, { token, method: "DELETE" }),
  saveTimetable: (token: string, semester: string, content: TimetableContent) =>
    call<{ version: number }>(
      `/student/timetables/${encodeURIComponent(semester)}`,
      content,
      { token, method: "PUT" },
    ),
};
