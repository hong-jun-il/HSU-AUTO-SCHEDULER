"use client";

import { queryOptions, useQueries, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo } from "react";
import { useShallow } from "zustand/shallow";
import { DEFAULT_SEMESTER } from "@/constants/semester.const";
import { useTimetableStore } from "@/store/timetable/timetableStore";
import { PersonalScheduleType } from "@/types/schemas/personal_schedule.schema";
import { api } from "./api";
import { profileFor, useStudentStore } from "./record/record";
import {
  CreditPart,
  creditsByType,
  findMajors,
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
  const tracks = useProfile(semester)?.tracks ?? NONE;
  const majors = useMajors(semester);
  const mine = useQueries({
    queries: findMajors(majors.data ?? NONE, tracks).map((major) =>
      lecturesQuery(semester, major.id),
    ),
    combine: ready,
  });
  const waiting = tracks.length > 0 && !majors.data;
  return useMemo(
    () => (waiting || !mine ? NONE : creditsByType(sections, mine)),
    [waiting, mine, sections],
  );
}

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
