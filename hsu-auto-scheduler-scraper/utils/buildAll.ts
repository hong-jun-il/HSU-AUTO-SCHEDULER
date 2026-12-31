import { CourseDBType } from "../type/course.type";
import { HSUInfoExport } from "../type/HSUInfo/HSUInfoExport.type";
import { buildCourse } from "./buildCourse";

export type BuiltMajor = { code: string; name: string; courses: CourseDBType[] };
export type Unread = { code: string; section: string; reason: string };

/*
 * 받은 학기 전체를 백엔드로 보낼 모양으로 바꾼다.
 * 처음 보는 값이 있는 분반은 짐작하지 않고 unread로 뺀다. 백엔드는 그 분반의 이전 값을 그대로 둔다.
 */
export function buildAll(data: HSUInfoExport): { majors: BuiltMajor[]; unread: Unread[]; total: number } {
  const unread = new Map<string, Unread>();
  const seen = new Set<string>();
  const built = data.majors.map((major) => ({
    code: major.code,
    name: major.name,
    courses: major.courses.flatMap((row) => {
      const code = row.kwamokcode.trim();
      const section = row.bunban.trim();
      const key = `${code}/${section}`;
      seen.add(key);
      try {
        const { course, warnings } = buildCourse(row);
        if (warnings.length) throw new Error(warnings.join(", "));
        return [course];
      } catch (error) {
        unread.set(key, { code, section, reason: (error as Error).message });
        return [];
      }
    }),
  }));
  // 한 전공에서라도 읽지 못한 분반은 모든 전공에서 뺀다. 종정시 목록에는 강의가 없는 전공도 섞여 있다
  const majors = built
    .map((major) => ({ ...major, courses: major.courses.filter((c) => !unread.has(`${c.code}/${c.section}`)) }))
    .filter((major) => major.courses.length > 0);
  return { majors, unread: [...unread.values()], total: seen.size };
}
