"use client";

import { queryOptions, useQueries, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo } from "react";
import { useShallow } from "zustand/shallow";
import { DEFAULT_SEMESTER } from "@/constants/semester.const";
import { useTimetableStore } from "@/store/timetable/timetableStore";
import { PersonalScheduleType } from "@/types/schemas/personal_schedule.schema";
import { api } from "./api";
import { admissionYearOf, profileFor, useStudentStore } from "./record/record";
import {
  CreditPart,
  creditsByType,
  findMajors,
  MyTrack,
  Section,
} from "./timetable/lectures";

const HOUR = 60 * 60 * 1000;

export const useSemesters = () =>
  useQuery({
    queryKey: ["semesters"],
    queryFn: api.semesters,
    staleTime: HOUR,
  });

/** 보고 있는 학기. 주소에 없으면 가장 최근 학기다. 아직 모르면 null */
export function useSemester(): string | null {
  const chosen = useSearchParams().get("semester");
  const { data, isPending } = useSemesters();
  if (chosen) return chosen;
  if (isPending) return null;
  return data?.[0]?.id ?? DEFAULT_SEMESTER;
}

/** 학기를 골라 두었으면 화면을 옮겨도 주소에 남긴다 */
export function useHref() {
  const chosen = useSearchParams().get("semester");
  return useCallback(
    (path: string) =>
      chosen ? `${path}?semester=${encodeURIComponent(chosen)}` : path,
    [chosen],
  );
}

export const useMajors = (semester: string) =>
  useQuery({
    queryKey: ["majors", semester, "list"],
    queryFn: () => api.majors(semester),
    staleTime: HOUR,
  });

export const useRequirements = (admissionYear: number, tracks: string[]) =>
  useQuery({
    queryKey: ["requirements", admissionYear, tracks],
    queryFn: () => api.requirements(admissionYear, tracks),
    staleTime: HOUR,
  });

const NO_PICKS: Record<string, number> = {};

/** 분반마다 담은 사람 수. 받지 못해도 강의를 고를 수 있게 빈 것을 준다 */
export const usePickCounts = (semester: string) =>
  useQuery({
    queryKey: ["pickCounts", semester],
    queryFn: () => api.pickCounts(semester),
    staleTime: HOUR / 60,
  }).data ?? NO_PICKS;

export const lecturesQuery = (semester: string, majorId: string | null) =>
  queryOptions({
    queryKey: ["lectures", semester, majorId],
    queryFn: () => api.lectures(semester, majorId),
    staleTime: HOUR / 6,
  });

export const useLectures = (semester: string, majorId: string | null) =>
  useQuery(lecturesQuery(semester, majorId));

export const useProfile = (semester: string) =>
  useStudentStore(useShallow((state) => profileFor(state, semester)));

const NONE: never[] = [];

/** 이수구분마다의 학점. 내 트랙의 이수구분을 아직 모르면 비어 있다 */
export function useCreditParts(
  semester: string,
  sections: Section[],
): CreditPart[] {
  const profile = useProfile(semester);
  const record = useStudentStore((state) => state.record);
  const tracks = profile?.tracks ?? NONE;
  const admissionYear = admissionYearOf(record, profile?.grade ?? 1, semester);
  const majors = useMajors(semester);
  const curriculum = useQuery({
    queryKey: ["curriculum", admissionYear, tracks],
    queryFn: () => api.curriculum(admissionYear, tracks),
    staleTime: HOUR,
    enabled: tracks.length > 0,
  });
  const lectures = useQueries({
    queries: tracks.map((track) => {
      const [major] = findMajors(majors.data ?? NONE, [track]);
      return major ? lecturesQuery(semester, major.id) : noLectures(track);
    }),
    combine: ready,
  });
  // 편성표를 받지 못하면 강의시간표의 이수구분으로 센다
  const waiting =
    tracks.length > 0 && (!majors.data || curriculum.isPending || !lectures);
  return useMemo(() => {
    if (waiting) return NONE;
    const mine = tracks.map<MyTrack>((track, i) => ({
      curriculum: curriculum.data?.[track] ?? NONE,
      lectures: lectures?.[i] ?? NONE,
    }));
    // 편성표도 이 학기의 강의도 없는 트랙은 모르는 트랙이다
    return creditsByType(
      sections,
      mine.filter((my) => my.curriculum.length + my.lectures.length > 0),
    );
  }, [waiting, tracks, curriculum.data, lectures, sections]);
}

/** 이 학기에 열리지 않은 트랙의 강의 */
const noLectures = (track: string) =>
  queryOptions({
    queryKey: ["lectures", "none", track],
    queryFn: (): Section[] => [],
    staleTime: HOUR,
  });

/** 모두 받았으면 그 목록들, 아니면 null */
const ready = (results: { data?: Section[] }[]): Section[][] | null =>
  results.every((result) => result.data)
    ? results.map((result) => result.data!)
    : null;

/** 한 학기의 담은 분반을 통째로 바꾼다 */
export const saveSections = (semester: string, next: Section[]) =>
  useTimetableStore.setState((state) => ({
    selectedCourses: { ...state.selectedCourses, [semester]: next },
  }));

/** 한 학기의 내 시간표: 담은 분반과 내 일정 */
export function useMyTimetable(semester: string) {
  const sections: Section[] = useTimetableStore(
    (state) => state.selectedCourses[semester] ?? NONE,
  );
  const personals: PersonalScheduleType[] = useTimetableStore(
    (state) => state.personalSchedules[semester] ?? NONE,
  );
  const setSections = useCallback(
    (next: Section[]) => saveSections(semester, next),
    [semester],
  );
  const setPersonals = useCallback(
    (next: PersonalScheduleType[]) =>
      useTimetableStore.setState((state) => ({
        personalSchedules: { ...state.personalSchedules, [semester]: next },
      })),
    [semester],
  );
  return { sections, personals, setSections, setPersonals };
}

/** 담아 둔 분반의 시간·강의실이 학교 시간표에서 바뀌었으면 새 값으로 고친다 */
export function useFreshSections(semester: string) {
  const { data } = useLectures(semester, null);
  const { sections, setSections } = useMyTimetable(semester);
  useEffect(() => {
    if (!data) return;
    const latest = new Map(data.map((section) => [section.id, section]));
    // 이수구분과 학년은 담을 때 고른 트랙의 값이라 그대로 둔다
    const next = sections.map((section) => ({
      ...section,
      ...latest.get(section.id),
      requirement_types: section.requirement_types,
      grades: section.grades,
    }));
    if (JSON.stringify(next) !== JSON.stringify(sections)) setSections(next);
  }, [data, sections, setSections]);
}
