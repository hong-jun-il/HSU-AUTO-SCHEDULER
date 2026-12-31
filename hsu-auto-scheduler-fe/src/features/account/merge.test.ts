import { describe, expect, it } from "vitest";
import { WeekdayEnum } from "@/enums/weekday.enum";
import { contentKey, planMerge, TimetableContent } from "./merge";

const content = (...lecture_ids: string[]): TimetableContent => ({
  lecture_ids,
  personal_schedules: [],
});
const saved = (semester_id: string, version: number, ...ids: string[]) => ({
  semester_id,
  version,
  ...content(...ids),
});
const ids = (items: { semester_id: string }[]) =>
  items.map((item) => item.semester_id);
const nothing = { versions: {}, unsaved: [] };

describe("처음 로그인한 브라우저", () => {
  const plan = planMerge({
    saved: [
      saved("2026-1", 3, "1"),
      saved("2026-2", 1, "2", "3"),
      saved("2025-2", 1, "4"),
    ],
    local: {
      "2026-1": content(),
      "2026-2": content("3", "2"),
      "2025-2": content("5"),
      "2025-1": content("6"),
      "2024-2": content(),
    },
    ...nothing,
    mine: false,
  });

  it("비어 있던 학기는 저장해 둔 것을 가져온다", () =>
    expect(ids(plan.pull)).toEqual(["2026-1"]));
  it("담은 순서만 다르면 같은 것이다", () =>
    expect(ids(plan.same)).toEqual(["2026-2"]));
  it("서로 다르면 묻는다", () => expect(ids(plan.ask)).toEqual(["2025-2"]));
  it("여기에만 있는 학기는 저장한다", () =>
    expect(plan.push).toEqual(["2025-1"]));
});

describe("쓰던 브라우저", () => {
  const plan = planMerge({
    saved: [
      saved("2026-1", 3, "1"),
      saved("2026-2", 5, "2"),
      saved("2025-2", 1, "4"),
    ],
    local: {
      "2026-1": content("1", "폐강된 분반"),
      "2026-2": content("9"),
      "2025-2": content(),
      "2025-1": content(),
    },
    versions: { "2026-1": 3, "2026-2": 4, "2025-2": 1 },
    unsaved: ["2025-2", "2025-1"],
    mine: true,
  });

  it("다른 기기에서 바뀐 학기만 가져온다", () =>
    expect(ids(plan.pull)).toEqual(["2026-2"]));
  it("저장하지 못한 것은 비운 것이라도 저장한다", () =>
    expect(plan.push).toEqual(["2025-2", "2025-1"]));
  it("묻지 않는다", () => expect(plan.ask).toEqual([]));
});

it("서버가 칸의 순서를 바꾸어 돌려주어도 같은 일정이다", () => {
  const time = { day: WeekdayEnum.MON, start_time: 540, end_time: 600 };
  const personal = (offline: object) => ({
    lecture_ids: [],
    personal_schedules: [
      {
        id: "p",
        personal_schedule_name: "알바",
        offline_schedules: [offline as never],
      },
    ],
  });
  expect(contentKey(personal({ id: "o", ...time, place: "" }))).toBe(
    contentKey(personal({ place: "", ...time, id: "o" })),
  );
});
