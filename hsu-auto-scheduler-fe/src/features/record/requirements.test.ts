import { describe, expect, it } from "vitest";
import { RequirementLine, TakenCourse } from "./record";
import {
  certificationCount,
  generalProgress,
  leftOf,
  majorProgress,
  slotLabel,
} from "./requirements";

const taken = (name: string, code: string | null = null): TakenCourse => ({
  code,
  name,
  credit: 3,
  category: "전필",
  semester: "2026-1",
  grade: 3,
  term: 1,
  in_progress: false,
});

describe("졸업요건의 과목을 들었는지", () => {
  it("전공은 코드나 이름으로 찾는다", () => {
    const course = { code: "V1", name: "웹프레임워크 1" };
    expect(majorProgress(course, [taken("옛 이름", "V1")])).toBe("done");
    expect(majorProgress(course, [taken("웹프레임워크1", "V9")])).toBe("done");
    expect(majorProgress(course, [taken("웹프레임워크2", "V2")])).toBe("left");
    const now = { ...taken("웹프레임워크1", "V1"), in_progress: true };
    expect(majorProgress(course, [now])).toBe("now");
    // 코드가 없는 과목끼리 같은 과목으로 보지 않는다
    expect(majorProgress({ code: null, name: "가" }, [taken("나")])).toBe(
      "left",
    );
  });

  it("교양필수는 수준이 붙은 이름과 대신 인정되는 과목도 찾는다", () => {
    const english = { name: "영어커뮤니케이션 독해·작문", alternatives: [] };
    expect(
      generalProgress(english, [taken("영어커뮤니케이션 독해/작문 Ⅰ")]),
    ).toBe("done");
    expect(
      generalProgress(english, [taken("영어커뮤니케이션 청취/회화 Ⅰ")]),
    ).toBe("left");
    const coding = {
      name: "AI와 SW 기초",
      alternatives: ["문제해결을 위한 코딩 첫걸음"],
    };
    expect(
      generalProgress(coding, [taken("문제해결을 위한 코딩 첫 걸음")]),
    ).toBe("done");
  });
});

it("듣는 학년과 학기를 적는다", () => {
  const slot = (grade: number, term: number | null) => ({ grade, term });
  expect(slotLabel([slot(3, 1)])).toBe("3학년 1학기");
  expect(slotLabel([slot(1, 1), slot(1, 2)])).toBe("1학년 1·2학기");
  expect(slotLabel([slot(1, 2), slot(2, 1)])).toBe("1학년 2학기, 2학년 1학기");
  expect(slotLabel([slot(3, null)])).toBe("3학년");
});

it("남은 것은 정해진 과목부터, 없으면 학점으로 적는다", () => {
  const line = (more: Partial<RequirementLine>): RequirementLine => ({
    key: "track1",
    name: "웹공학트랙",
    earned: 21,
    in_progress: 3,
    required: 39,
    parts: [],
    ...more,
  });
  const part = (
    name: string,
    earned: number,
    required: number,
    met = false,
  ) => ({
    name,
    earned,
    required,
    met,
  });
  expect(
    leftOf(line({ parts: [part("기초", 0, 3), part("필수", 3, 15)] })),
  ).toBe("전기 3학점, 전필 12학점 남음");
  expect(leftOf(line({ parts: [part("필수", 15, 15, true)] }))).toBe(
    "15학점 남음",
  );
  expect(leftOf(line({ parts: [part("선택필수", 15, 15)] }))).toBe(
    "선택필수 영역 남음",
  );
  expect(leftOf(line({ earned: 39 }))).toBe("다 채웠어요");
});

it("졸업 인증은 몇 개를 채워야 하는지 말로 적는다", () => {
  expect(certificationCount(1, ["가", "나"])).toBe("1개 이상");
  expect(certificationCount(2, ["가", "나"])).toBe("모두");
  expect(certificationCount(null, ["가", "나"])).toBeNull();
});
