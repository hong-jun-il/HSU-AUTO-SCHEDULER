import { create } from "zustand";
import { persist } from "zustand/middleware";
import { WeekdayEnum } from "@/enums/weekday.enum";
import { MajorType } from "@/types/major.type";
import { PersonalScheduleType } from "@/types/schemas/personal_schedule.schema";
import type { RecommendRequest } from "../api";
import {
  FillKind,
  planFor,
  Profile,
  StudentRecord,
  takenBefore,
} from "../record/record";
import { normalize, WEEKDAYS } from "../timetable/lectures";

/** 추천 조건. 이 브라우저에 남겨 두어 다음에 다시 고르지 않게 한다 */
export type Options = {
  /** 고르지 않았으면 null. 이수내역의 신청 가능 학점이나 18학점을 쓴다 */
  maxCredit: number | null;
  daily: number;
  online: boolean;
  /** 졸업요건에 부족한 과목으로 채울지. 이수내역을 불러왔을 때만 쓴다 */
  fromRecord: boolean;
  /** 직접 정한 채울 학점 (manualLines의 key마다) */
  credits: Record<string, number>;
  /** 빼고 싶은 칸 ("0-9" = 월요일 9시) */
  blocked: string[];
};

export const DEFAULTS: Options = {
  maxCredit: null,
  daily: 3,
  online: true,
  fromRecord: true,
  credits: {},
  blocked: [],
};

export const useOptions = create<
  Options & {
    set: (next: Partial<Options>) => void;
    setBlocked: (update: (previous: string[]) => string[]) => void;
    reset: () => void;
    /** 추천받아 담은 분반들 (학기마다). 다시 추천받을 때 꼭 넣을 과목으로 보지 않는다 */
    applied: Record<string, string[]>;
    setApplied: (semester: string, ids: string[]) => void;
  }
>()(
  persist(
    (set) => ({
      ...DEFAULTS,
      applied: {},
      set: (next) => set(next),
      setBlocked: (update) =>
        set((state) => ({ blocked: update(state.blocked) })),
      reset: () => set(DEFAULTS),
      setApplied: (semester, ids) =>
        set((state) => ({ applied: { ...state.applied, [semester]: ids } })),
    }),
    { name: "Scheduler-Recommend", version: 1 },
  ),
);

export const maxCreditOf = (
  options: Options,
  record: StudentRecord | null,
  semester: string,
) => options.maxCredit ?? (record ? planFor(record, semester).max_credit : 18);

/** 직접 정하는 "채울 학점"의 한 줄 */
export type ManualLine = {
  key: string;
  name: string;
  color: "track1" | "track2" | "general";
  kind: FillKind;
  track?: string;
  initial: number;
};

/** 트랙과 학년에 맞는 줄들. 전공기초는 1학년에만 있다 */
export function manualLines(profile: Profile): ManualLine[] {
  const [first, second] = profile.tracks;
  const freshman = profile.grade === 1;
  const line = (
    order: 1 | 2,
    track: string,
    kind: FillKind,
    label: string,
    initial: number,
  ): ManualLine => ({
    key: `${order}-${kind}`,
    name: `${track} ${label}`,
    color: `track${order}`,
    kind,
    track,
    initial,
  });
  return [
    ...(first
      ? [
          ...(freshman ? [line(1, first, "BASIC", "전기", 3)] : []),
          line(1, first, "REQUIRED", "전필", freshman ? 0 : 3),
          line(1, first, "ELECTIVE", "전선", freshman ? 0 : 6),
        ]
      : []),
    ...(second
      ? [
          ...(freshman ? [line(2, second, "BASIC", "전기", 3)] : []),
          line(2, second, "REQUIRED", "전필", freshman ? 0 : 3),
          line(2, second, "ELECTIVE", "전선", freshman ? 0 : 3),
        ]
      : []),
    {
      key: "GENERAL",
      name: "교양",
      color: "general",
      kind: "GENERAL",
      initial: freshman ? 12 : second ? 3 : 9,
    },
  ];
}

/** 9시부터 밤 10시까지 한 시간씩 */
export const HOURS = Array.from({ length: 13 }, (_, i) => 9 + i);
export const cellKey = (day: number, hour: number) => `${day}-${hour}`;

/** 고른 칸을 요일마다 이어진 시간으로 합친다 */
export function blockedTimes(cells: string[]): RecommendRequest["blocked"] {
  const hours = cells
    .map((cell) => cell.split("-").map(Number))
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const out: { day: WeekdayEnum; start_time: number; end_time: number }[] = [];
  for (const [day, hour] of hours) {
    const last = out.at(-1);
    if (last?.day === WEEKDAYS[day] && last.end_time === hour * 60)
      last.end_time += 60;
    else
      out.push({
        day: WEEKDAYS[day],
        start_time: hour * 60,
        end_time: (hour + 1) * 60,
      });
  }
  return out;
}

/** 화면의 조건을 서버가 받는 모양으로 바꾼다 */
export function buildRequest({
  semester,
  options,
  profile,
  record,
  majors,
  personals,
  mustIds,
  mustCodes,
}: {
  semester: string;
  options: Options;
  profile: Profile;
  record: StudentRecord | null;
  majors: MajorType[];
  personals: PersonalScheduleType[];
  mustIds: string[];
  mustCodes: string[];
}): RecommendRequest {
  const ids = new Map(majors.map((item) => [normalize(item.name), item.id]));
  const idOf = (track?: string) =>
    track === undefined ? undefined : ids.get(normalize(track));
  const wanted =
    record && options.fromRecord
      ? planFor(record, semester).fills.map((fill) => ({
          kind: fill.kind,
          credit: fill.credit,
          names: fill.names,
          track: fill.major,
        }))
      : manualLines(profile).map((line) => ({
          kind: line.kind,
          credit: options.credits[line.key] ?? line.initial,
          names: undefined,
          track: line.track,
        }));

  return {
    semester_id: semester,
    grade: profile.grade,
    day_or_night: profile.day_or_night,
    max_credit: maxCreditOf(options, record, semester),
    daily_lecture_limit: options.daily,
    include_online: options.online,
    fills: wanted
      .map(({ track, ...fill }) => ({ ...fill, major_id: idOf(track), track }))
      // 이 학기에 열리지 않은 트랙의 줄은 채울 수 없다
      .filter((fill) => fill.credit > 0 && (!fill.track || fill.major_id))
      .map(({ kind, credit, names, major_id }) => ({
        kind,
        credit,
        ...(major_id && { major_id }),
        ...(names && { names }),
      })),
    must_lecture_ids: mustIds,
    must_codes: mustCodes,
    taken: record
      ? takenBefore(record, semester).map(({ code, name }) => ({ code, name }))
      : null,
    blocked: [
      ...blockedTimes(options.blocked),
      ...personals.flatMap((personal) =>
        personal.offline_schedules.map(({ day, start_time, end_time }) => ({
          day,
          start_time,
          end_time,
        })),
      ),
    ],
  };
}
