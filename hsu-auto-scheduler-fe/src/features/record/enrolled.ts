import { inSummer, Section } from "../timetable/lectures";
import { Enrolled } from "./record";

/**
 * 수강신청서의 강의를 그 학기 강의 목록에서 과목코드와 분반으로 찾는다.
 * missing은 목록에 없어 시간표에 넣지 못하는 강의의 이름이다.
 */
export function findEnrolled(
  enrolled: Enrolled,
  lectures: Section[],
): { sections: Section[]; missing: string[] } {
  const byKey = new Map(
    lectures.map((section) => [`${section.code}/${section.section}`, section]),
  );
  const sections: Section[] = [];
  const missing: string[] = [];
  for (const { code, section, name } of enrolled.lectures) {
    const found = byKey.get(`${code}/${section}`);
    if (!found) missing.push(name);
    // 여름방학에 들은 강의는 학기 중의 시간표에 없다
    else if (!inSummer(found)) sections.push(found);
  }
  return { sections, missing };
}
