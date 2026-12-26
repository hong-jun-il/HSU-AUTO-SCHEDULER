import { describe, expect, it } from "vitest";
import { TakenCourse } from "./record";
import { byYear } from "./years";

const course = (
  semester: string,
  grade: number,
  term: number,
  rest: Partial<TakenCourse> = {},
): TakenCourse => ({
  code: null,
  name: "과목",
  credit: 3,
  category: "전선",
  semester,
  grade,
  term,
  in_progress: false,
  ...rest,
});

const shape = (courses: TakenCourse[]) =>
  byYear(courses).map((year) => [
    year.grade,
    ...year.terms.map((term) => [term.term, term.credit, term.now]),
  ]);

describe("학년과 학기로 묶기", () => {
  it("순서 없이 와도 1학년 1학기부터 놓는다", () => {
    expect(
      shape([
        course("2025-1", 2, 1, { in_progress: true }),
        course("2024-1", 1, 1),
        course("2024-2", 1, 2),
        course("2024-1", 1, 1, { credit: 2 }),
      ]),
    ).toEqual([
      [1, [1, 5, false], [2, 3, false]],
      [2, [1, 3, true]],
    ]);
  });

  it("휴학해서 해가 비어도 학년은 이어진다", () => {
    expect(
      shape([course("2023-2", 1, 2), course("2026-1", 2, 1)]).map(
        ([grade]) => grade,
      ),
    ).toEqual([1, 2]);
  });

  it("편입생은 다닌 학년만 있다", () => {
    expect(shape([course("2026-2", 3, 2), course("2026-1", 3, 1)])).toEqual([
      [3, [1, 3, false], [2, 3, false]],
    ]);
  });

  it("들은 과목이 없으면 비어 있다", () => {
    expect(byYear([])).toEqual([]);
  });
});
