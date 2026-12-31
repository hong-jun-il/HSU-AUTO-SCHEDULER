"use client";

import useGetCourses from "@/hooks/queries/useGetCourses";
import { useMemo, useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import CourseFiltersContainer from "./course/filters/CourseFiltersContainer";
import {
  CourseFilterType,
  CPSATFilterType,
} from "@/types/schemas/filter.schema";
import CourseListContainer from "./course/list/CourseListContainer";

type Props = {
  // 시트가 다 열려 강의 행을 그려도 되는지
  isListReady: boolean;
};

export default function CourseTab({ isListReady }: Props) {
  const [search, setSearch] = useState<string>("");

  const { control: courseFilterControl } = useFormContext<CourseFilterType>();
  const { control: CPSATFilterControl } = useFormContext<CPSATFilterType>();

  const [
    semester_id,
    major_id,
    grade,
    day_or_night,
    no_class_days,
    has_lunch_break,
    personal_schedules,
    selected_courses,
  ] = useWatch({
    control: courseFilterControl,
    name: [
      "semester_id",
      "major_id",
      "grade",
      "day_or_night",
      "no_class_days",
      "has_lunch_break",
      "personal_schedules",
      "selected_courses",
    ],
  });

  const maxCredit = useWatch({
    control: CPSATFilterControl,
    name: "max_credit",
  });

  const filters: CourseFilterType = useMemo(() => {
    return {
      semester_id,
      major_id: major_id || null,
      search: search || null,
      grade: grade || null,
      day_or_night: day_or_night || null,
      no_class_days,
      has_lunch_break,
      personal_schedules,
      selected_courses,
    };
  }, [
    semester_id,
    major_id,
    search,
    grade,
    day_or_night,
    no_class_days,
    has_lunch_break,
    personal_schedules,
    selected_courses,
  ]);

  const { data: courses, isLoading } = useGetCourses(filters);

  const hasEnoughData = useMemo(() => {
    if (!courses) return false;

    let sum = 0;
    for (const course of courses) {
      sum += course.credit;
      if (sum >= maxCredit) return true;
    }

    return false;
  }, [courses, maxCredit]);

  return (
    <div className="h-full w-full space-y-8">
      <CourseFiltersContainer
        hasEnoughData={hasEnoughData}
        search={search}
        setSearch={setSearch}
      />
      <CourseListContainer
        isLoading={isLoading}
        courses={courses}
        isListReady={isListReady}
      />
    </div>
  );
}
