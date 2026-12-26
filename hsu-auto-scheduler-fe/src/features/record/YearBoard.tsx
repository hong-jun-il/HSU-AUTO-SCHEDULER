"use client";

import { useState } from "react";
import { DownIcon } from "@/components/kit/icons";
import useIsDesktop from "@/hooks/common/useIsDesktop";
import { cn } from "@/utils/cn";
import { TakenCourse } from "./record";
import { Term, Year } from "./years";

/**
 * 학년마다 한 칸, 그 안에 1학기부터 위아래로 놓는다.
 * 휴대폰에서는 학기를 접어 두고 가장 최근 학기만 펼친다.
 */
export default function YearBoard({ years }: { years: Year[] }) {
  const desktop = useIsDesktop();
  const [open, setOpen] = useState<ReadonlySet<string>>(
    () =>
      new Set(
        years
          .at(-1)
          ?.terms.slice(-1)
          .map((term) => term.semester),
      ),
  );
  const toggle = (semester: string) => {
    const next = new Set(open);
    if (!next.delete(semester)) next.add(semester);
    setOpen(next);
  };
  // 한 학년뿐이면 칸이 너무 넓어서 학기를 옆으로 놓는다
  const alone = years.length === 1;
  const rows = 1 + Math.max(0, ...years.map((year) => year.terms.length));

  return (
    <div className="max-lg:bg-surface grid flex-none gap-[8px] max-lg:pt-[8px] lg:grid-cols-[repeat(auto-fit,minmax(290px,1fr))] lg:gap-[16px]">
      {years.map((year) => (
        <section
          key={year.grade}
          aria-label={`${year.grade}학년`}
          // 옆 칸과 1학기, 2학기의 줄을 맞춘다
          style={desktop && !alone ? { gridRow: `span ${rows}` } : undefined}
          className={cn(
            "min-w-0 bg-white px-[20px] pt-[18px] pb-[6px] lg:rounded-[20px] lg:px-[22px] lg:pt-[20px] lg:pb-[12px]",
            alone
              ? "lg:grid lg:grid-cols-2 lg:gap-x-[44px]"
              : "lg:grid lg:grid-rows-subgrid lg:gap-y-0",
          )}
        >
          <h2
            className={cn(
              "text-primary-strong pb-[10px] text-[18px] font-extrabold tracking-[-0.03em] lg:pb-0 lg:text-[20px]",
              alone && "lg:col-span-full",
            )}
          >
            {year.grade}학년
          </h2>
          {year.terms.map((term) =>
            desktop ? (
              <div key={term.semester} className="pt-[18px] not-last:pb-[4px]">
                <h3 className="flex items-baseline justify-between pb-[8px] text-[15px] font-extrabold">
                  {term.term}학기
                  <Summary term={term} />
                </h3>
                <Courses courses={term.courses} />
              </div>
            ) : (
              <div key={term.semester} className="border-surface-2 border-t">
                <h3>
                  <button
                    type="button"
                    aria-expanded={open.has(term.semester)}
                    onClick={() => toggle(term.semester)}
                    className="flex min-h-[52px] w-full items-center gap-[10px] text-left text-[15.5px] font-bold"
                  >
                    <span className="flex-1">{term.term}학기</span>
                    <Summary term={term} />
                    <DownIcon
                      size={18}
                      className={cn(
                        "text-muted flex-none transition-transform duration-200",
                        open.has(term.semester) && "rotate-180",
                      )}
                    />
                  </button>
                </h3>
                {open.has(term.semester) && (
                  <div className="pb-[8px]">
                    <Courses courses={term.courses} />
                  </div>
                )}
              </div>
            ),
          )}
        </section>
      ))}
    </div>
  );
}

const Summary = ({ term }: { term: Term }) => (
  <span className="text-muted flex-none text-[13.5px] font-semibold tabular-nums">
    {term.now && (
      <>
        <b className="text-primary-strong font-bold">듣는 중</b> ·{" "}
      </>
    )}
    {term.credit}학점
  </span>
);

const Courses = ({ courses }: { courses: TakenCourse[] }) => (
  <ul>
    {courses.map((course, i) => (
      <li
        key={`${course.code}-${course.name}-${i}`}
        className="border-surface-2 flex min-h-[46px] items-center gap-[10px] border-t py-[6px] lg:min-h-[40px]"
      >
        <span className="min-w-0 flex-1 text-[14.5px] leading-[1.3] font-bold break-keep">
          {course.name}
        </span>
        <span className="text-muted flex-none text-[13px] font-medium tabular-nums">
          {course.category}
          {/* 다시 들어 학점이 다른 학기에 잡힌 과목은 0학점으로 온다 */}
          {course.credit > 0 && ` · ${course.credit}학점`}
        </span>
      </li>
    ))}
  </ul>
);
