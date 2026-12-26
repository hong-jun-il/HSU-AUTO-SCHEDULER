import { describe, expect, it } from "vitest";
import { Section } from "../timetable/lectures";
import { findEnrolled } from "./enrolled";

const section = (code: string, group: string, name = code) =>
  ({ id: `${code}${group}`, code, section: group, name }) as Section;
const enrolled = (...lectures: [string | null, string | null, string][]) => ({
  semester: "2026-2",
  lectures: lectures.map(([code, group, name]) => ({
    code,
    section: group,
    name,
  })),
});

describe("수강신청한 강의 찾기", () => {
  const lectures = [
    section("V1", "A"),
    section("V1", "B"),
    section("V2", "7"),
    section("G1", "Z", "과학기술과 인간사회(상상더학기)"),
  ];

  it("과목코드와 분반이 모두 같은 것을, 신청한 순서대로 찾는다", () => {
    const { sections, missing } = findEnrolled(
      enrolled(["V2", "7", "가"], ["V1", "B", "나"]),
      lectures,
    );
    expect(sections.map((item) => item.id)).toEqual(["V27", "V1B"]);
    expect(missing).toEqual([]);
  });

  it("목록에 없는 강의는 다른 분반으로 바꾸지 않고 이름을 알린다", () => {
    const { sections, missing } = findEnrolled(
      enrolled(["V1", "C", "없는 분반"], [null, null, "코드 없음"]),
      lectures,
    );
    expect(sections).toEqual([]);
    expect(missing).toEqual(["없는 분반", "코드 없음"]);
  });

  it("여름에 들은 상상더학기 강의는 시간표에 넣지 않는다", () => {
    expect(findEnrolled(enrolled(["G1", "Z", "여름"]), lectures)).toEqual({
      sections: [],
      missing: [],
    });
  });
});
