"use client";

import { useMemo, useState } from "react";
import { Dialog, DialogTitle } from "@/components/kit/Dialog";
import { CloseIcon, PlusIcon } from "@/components/kit/icons";
import { useLectures } from "../hooks";
import {
  Course,
  courseMeta,
  groupCourses,
  inSummer,
  normalize,
} from "../timetable/lectures";

const SHOWN = 40;

/** 꼭 넣을 과목을 이름으로 찾아 고른다. 분반은 추천이 정한다. */
export default function AddCourseDialog({
  semester,
  major,
  exclude,
  onAdd,
  onClose,
}: {
  semester: string;
  /** 검색하기 전에 보여줄 트랙 */
  major: string | null;
  /** 이미 목록에 있는 과목 코드 */
  exclude: string[];
  onAdd: (course: Course) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const word = normalize(text);
  const mine = useLectures(semester, major);
  const all = useLectures(semester, null);
  const lectures = word ? all : mine;
  const courses = useMemo(
    () =>
      groupCourses(
        (lectures.data ?? []).filter((section) => !inSummer(section)),
        !word,
      ),
    [lectures.data, word],
  );
  const shown = courses
    .filter(
      (course) =>
        !exclude.includes(course.code) &&
        (normalize(course.name).includes(word) ||
          course.code.toLowerCase().includes(word)),
    )
    .slice(0, SHOWN);

  return (
    <Dialog
      label="과목 추가"
      onClose={onClose}
      wide
      className="h-[min(620px,calc(100dvh-48px))]"
    >
      <div className="flex flex-none items-center justify-between pl-[8px]">
        <DialogTitle>과목 추가</DialogTitle>
        <button
          type="button"
          aria-label="닫기"
          onClick={onClose}
          className="text-muted hover:bg-surface -my-[8px] flex size-[40px] items-center justify-center rounded-full"
        >
          <CloseIcon size={20} />
        </button>
      </div>
      <input
        type="search"
        aria-label="과목 검색"
        placeholder="과목명, 과목코드"
        value={text}
        onChange={(event) => setText(event.target.value)}
        className="bg-surface placeholder:text-hint mx-[8px] mt-[14px] mb-[8px] h-[46px] flex-none rounded-[12px] px-[14px] text-[16px]"
      />
      <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[12px]">
        {shown.map((course) => (
          <li
            key={course.code}
            className="border-surface-2 border-t first:border-t-0"
          >
            <button
              type="button"
              onClick={() => onAdd(course)}
              className="hover:bg-surface flex min-h-[58px] w-full items-center gap-[10px] rounded-[12px] px-[8px] py-[8px] text-left"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-[4px]">
                <span className="text-[15px] leading-[1.25] font-bold break-keep">
                  {course.name}
                </span>
                <span className="text-muted text-[13px]">
                  {courseMeta(course)}
                </span>
              </span>
              <PlusIcon size={18} className="text-primary-strong flex-none" />
            </button>
          </li>
        ))}
        {shown.length === 0 && (
          <li className="text-muted py-[64px] text-center text-[15px]">
            {lectures.isPending
              ? "강의를 불러오고 있어요"
              : lectures.error
                ? lectures.error.message
                : "찾는 과목이 없어요"}
          </li>
        )}
      </ul>
    </Dialog>
  );
}
