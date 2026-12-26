import { describe, expect, it } from "vitest";
import { DayOrNightEnum } from "@/enums/day_or_night.enum";
import { StudentRecord } from "../record/record";
import { blockedTimes, buildRequest, DEFAULTS, manualLines } from "./options";

const profile = {
  grade: 2,
  day_or_night: DayOrNightEnum.DAY,
  tracks: ["웹공학트랙", "빅데이터트랙"],
} as const;
const record: StudentRecord = {
  admission_year: 2024,
  day_or_night: DayOrNightEnum.DAY,
  tracks: [...profile.tracks],
  semester: "2026-1",
  graduation: {
    earned: 0,
    in_progress: 0,
    required: 130,
    remaining: 130,
    lines: [],
  },
  courses: [
    {
      code: "A",
      name: "들은 과목",
      credit: 3,
      category: "전선",
      semester: "2025-2",
      grade: 1,
      term: 2,
      in_progress: false,
    },
    {
      code: "B",
      name: "듣는 과목",
      credit: 3,
      category: "전선",
      semester: "2026-1",
      grade: 2,
      term: 1,
      in_progress: true,
    },
  ],
  current: {
    grade: 2,
    term: 1,
    max_credit: 18,
    fills: [{ kind: "REQUIRED", credit: 6, major: "웹공학트랙" }],
  },
  next: {
    grade: 2,
    term: 2,
    max_credit: 21,
    fills: [
      { kind: "REQUIRED", credit: 3, major: "빅데이터트랙" },
      { kind: "GENERAL_REQUIRED", credit: 2, names: ["삶과 꿈"] },
    ],
    shortages: [{ kind: "MAJOR", credit: 3, major: "빅데이터트랙" }],
  },
};
const base = {
  options: DEFAULTS,
  profile: { ...profile, tracks: [...profile.tracks] },
  personals: [],
  mustIds: [],
  mustCodes: [],
};

describe("추천 요청", () => {
  it("이수내역이 없으면 직접 정한 학점을 보내고, 들은 과목은 비운다", () => {
    const request = buildRequest({
      ...base,
      semester: "2026-2",
      record: null,
      options: { ...DEFAULTS, credits: { "1-REQUIRED": 0 } },
    });
    expect(request.taken).toBeNull();
    expect(request.max_credit).toBe(18);
    expect(request.fills).toEqual([
      { kind: "ELECTIVE", credit: 6, track: "웹공학트랙" },
      { kind: "REQUIRED", credit: 3, track: "빅데이터트랙" },
      { kind: "ELECTIVE", credit: 3, track: "빅데이터트랙" },
      { kind: "GENERAL", credit: 3 },
    ]);
    expect(request.shortages).toBeUndefined();
    // 2026년에 2학년이면 25학번의 편성표를 따른다고 본다
    expect(request.admission_year).toBe(2025);
  });

  it("다음 학기를 짤 때는 듣고 있는 과목도 들은 것으로 본다", () => {
    const request = buildRequest({ ...base, semester: "2026-2", record });
    expect(request.taken?.map((course) => course.code)).toEqual(["A", "B"]);
    expect(request.max_credit).toBe(21);
    expect(request.fills).toEqual([
      { kind: "REQUIRED", credit: 3, track: "빅데이터트랙" },
      { kind: "GENERAL_REQUIRED", credit: 2, names: ["삶과 꿈"] },
    ]);
    expect(request.shortages).toEqual([
      { kind: "MAJOR", credit: 3, track: "빅데이터트랙" },
    ]);
    expect(request.admission_year).toBe(2024);
  });

  it("지금 학기를 다시 짤 때는 듣고 있는 과목을 다시 고를 수 있다", () => {
    const request = buildRequest({ ...base, semester: "2026-1", record });
    expect(request.taken?.map((course) => course.code)).toEqual(["A"]);
    expect(request.fills).toEqual([
      { kind: "REQUIRED", credit: 6, track: "웹공학트랙" },
    ]);
  });

  it("고른 칸을 이어진 시간으로 합친다", () => {
    expect(blockedTimes(["0-10", "4-9", "0-9", "0-12"])).toEqual([
      { day: "MON", start_time: 540, end_time: 660 },
      { day: "MON", start_time: 720, end_time: 780 },
      { day: "FRI", start_time: 540, end_time: 600 },
    ]);
  });

  it("전공기초는 1학년에게만 묻는다", () => {
    const kinds = (grade: number) =>
      manualLines({ ...base.profile, grade }).map((line) => line.kind);
    expect(kinds(1)).toContain("BASIC");
    expect(kinds(2)).not.toContain("BASIC");
  });
});
