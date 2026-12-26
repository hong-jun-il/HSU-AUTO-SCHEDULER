import { WeekdayEnum } from "@/enums/weekday.enum";
import { CourseType } from "./schemas/course.schema";

// 선택된 강의와 과목·수업 시간이 같은 다른 분반
export type SameTimeSectionType = {
  id: string;
  section: string;
  professors: string;
};

export type CPSATSolutionType = {
  solution_index: string;
  // 과목 조합 순서 (1부터). 같은 번호끼리는 과목이 같고 분반 배치만 다르다
  combination_index: number;
  // 같은 과목 조합 안에서 분반 배치 순서 (1부터)
  alternative_index: number;
  // 같은 과목 조합에서 서버가 돌려준 분반 배치 개수
  alternative_count: number;
  total_credit: number;
  total_major_basic_credit: number;
  total_major_required_credit: number;
  total_major_elective_credit: number;
  total_course_gap: number;
  total_offline_course_count: number;
  total_online_course_count: number;
  no_class_days: WeekdayEnum[];
  selected_courses: CourseType[];
  // 분반 ID → 그 분반과 과목·수업 시간이 같은 다른 분반들
  same_time_sections: Record<string, SameTimeSectionType[]>;
};
