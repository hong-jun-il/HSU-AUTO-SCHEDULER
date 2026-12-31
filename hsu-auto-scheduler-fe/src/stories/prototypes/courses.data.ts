// 프로토타입 공용 과목 데이터 — 시간표 좌표 + 리스트 메타 + 상세
export type Course = {
  name: string;
  type: "전필" | "전선" | "전기" | "교양";
  credit: number;
  day: number; // 0=월 .. 4=금
  s: number; // 시작 시(hour)
  e: number; // 끝 시
  color: number; // course-block-N
  room: string;
  prof: string;
  // 상세 펼침용
  code: string; // 과목코드
  delivery: "대면" | "BL" | "온라인100%"; // 과목구분
  grades: string; // 학년 (전학년/2학년…)
  gradeLimit: string | null; // 학년제한
  hasPlan: boolean; // 강의계획서 존재
};

export const DAY_KOR = ["월", "화", "수", "목", "금"] as const;

export const COURSES: Course[] = [
  { name: "운영체제", type: "전필", credit: 3, day: 0, s: 10, e: 12, color: 1, room: "우촌관 401", prof: "홍길동", code: "IEC3024", delivery: "대면", grades: "3학년", gradeLimit: null, hasPlan: true },
  { name: "자료구조", type: "전필", credit: 3, day: 1, s: 13, e: 15, color: 10, room: "상상관 207", prof: "김영민", code: "IEC2015", delivery: "대면", grades: "2학년", gradeLimit: null, hasPlan: true },
  { name: "알고리즘", type: "전선", credit: 3, day: 2, s: 10, e: 12, color: 6, room: "미래관 302", prof: "최수빈", code: "IEC3018", delivery: "대면", grades: "3학년", gradeLimit: null, hasPlan: true },
  { name: "데이터베이스", type: "전선", credit: 3, day: 3, s: 15, e: 17, color: 3, room: "우촌관 505", prof: "박지훈", code: "IEC3025", delivery: "BL", grades: "3학년", gradeLimit: null, hasPlan: true },
  { name: "컴퓨터네트워크", type: "전선", credit: 3, day: 4, s: 9, e: 11, color: 9, room: "상상관 110", prof: "정하늘", code: "IEC3301", delivery: "대면", grades: "3학년", gradeLimit: null, hasPlan: true },
  { name: "웹프로그래밍", type: "전선", credit: 3, day: 0, s: 15, e: 17, color: 4, room: "미래관 201", prof: "이서연", code: "IEC2208", delivery: "대면", grades: "2학년", gradeLimit: null, hasPlan: true },
  { name: "캡스톤디자인", type: "전필", credit: 3, day: 2, s: 14, e: 17, color: 13, room: "상상관 401", prof: "김영민", code: "IEC4001", delivery: "대면", grades: "4학년", gradeLimit: "4학년", hasPlan: true },
  { name: "리눅스시스템", type: "전선", credit: 3, day: 1, s: 10, e: 12, color: 7, room: "미래관 108", prof: "강도윤", code: "IEC3109", delivery: "온라인100%", grades: "전학년", gradeLimit: null, hasPlan: false },
  { name: "확률과통계", type: "전기", credit: 3, day: 3, s: 10, e: 12, color: 11, room: "우촌관 210", prof: "윤채원", code: "GEC2003", delivery: "대면", grades: "전학년", gradeLimit: null, hasPlan: true },
];

// 처음에 시간표에 담겨 있는 과목(= 현재 시간표)
export const INITIAL_ADDED = [
  "운영체제",
  "자료구조",
  "알고리즘",
  "데이터베이스",
  "컴퓨터네트워크",
];

// Tailwind v4 는 동적 클래스를 스캔 못 하므로 리터럴로 둔다
export const BLOCK_BG: Record<number, string> = {
  1: "bg-course-block-1",
  3: "bg-course-block-3",
  4: "bg-course-block-4",
  6: "bg-course-block-6",
  7: "bg-course-block-7",
  9: "bg-course-block-9",
  10: "bg-course-block-10",
  11: "bg-course-block-11",
  13: "bg-course-block-13",
};

// 개인 일정 블록 색 (일정별로 하나씩 순환) — 과목 파스텔과 구분
export const PERSONAL_BG = [
  "bg-personal-schedule-block-5",
  "bg-personal-schedule-block-9",
  "bg-personal-schedule-block-1",
  "bg-personal-schedule-block-13",
];
