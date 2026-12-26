import { TakenCourse } from "./record";

export type Term = {
  semester: string;
  term: number;
  credit: number;
  /** 지금 듣는 학기 */
  now: boolean;
  courses: TakenCourse[];
};

export type Year = { grade: number; terms: Term[] };

/** 들은 과목을 학년과 학기로 묶는다. 1학년 1학기부터이고, 다닌 학년만 있다 (편입생은 3학년부터일 수 있다) */
export function byYear(courses: TakenCourse[]): Year[] {
  const terms = new Map<string, TakenCourse[]>();
  for (const course of courses)
    terms.set(course.semester, [...(terms.get(course.semester) ?? []), course]);

  const years = new Map<number, Term[]>();
  for (const semester of [...terms.keys()].sort()) {
    const list = terms.get(semester)!;
    const { grade, term } = list[0];
    years.set(grade, [
      ...(years.get(grade) ?? []),
      {
        semester,
        term,
        credit: list.reduce((sum, course) => sum + course.credit, 0),
        now: list.some((course) => course.in_progress),
        courses: list,
      },
    ]);
  }
  return [...years].map(([grade, list]) => ({ grade, terms: list }));
}
