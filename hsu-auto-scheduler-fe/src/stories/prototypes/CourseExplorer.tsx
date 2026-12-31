"use client";

/**
 * 과목 탐색 — 검색 + 과목 리스트. (controlled)
 * - 카드 본문 클릭 = 시간표에 담기 / 다시 클릭 = 빼기
 * - 카드 호버 = 시간표에 미리보기
 * - 과목코드·구분·학년제한·계획서는 토글 없이 카드에 인라인 표시
 */

import clsx from "clsx";
import { useMemo, useState } from "react";
import { COURSES, DAY_KOR, type Course } from "./courses.data";

const TYPE_STYLE: Record<Course["type"], string> = {
  전필: "bg-hsu text-white",
  전선: "bg-light-hsu text-hsu border border-border-hsu",
  전기: "bg-course-finder-filter-bg text-hsu-black-300",
  교양: "bg-course-finder-filter-bg text-hsu-black-300",
};

type Props = {
  added: string[];
  onToggle: (name: string) => void;
  onHover: (name: string | null) => void;
};

export default function CourseExplorer({ added, onToggle, onHover }: Props) {
  const [q, setQ] = useState("");

  const list = useMemo(
    () => COURSES.filter((c) => !q || c.name.includes(q) || c.prof.includes(q)),
    [q],
  );

  return (
    <div className="flex h-full flex-col">
      {/* 검색 */}
      <div className="border-border-hsu-100 border-b p-5">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="과목명·교수명 검색"
          className="bg-light-hsu border-border-hsu focus:border-hsu h-16 w-full rounded-lg border-2 px-4 text-xs outline-none transition-colors"
        />
        <div className="text-hsu-black-300 mt-3 flex items-center justify-between text-xxs">
          <span>검색 결과 {list.length}과목</span>
          <span>
            담은 과목 <b className="text-hsu">{added.length}</b>개 · {added.length * 3}학점
          </span>
        </div>
      </div>

      {/* 리스트 */}
      <div className="scrollbar-hidden flex-1 space-y-3 overflow-y-auto p-4">
        {list.map((c) => {
          const isAdded = added.includes(c.name);
          return (
            <div
              key={c.name}
              onClick={() => onToggle(c.name)}
              onMouseEnter={() => onHover(c.name)}
              onMouseLeave={() => onHover(null)}
              className={clsx(
                "cursor-pointer overflow-hidden rounded-xl border transition-colors",
                isAdded
                  ? "border-hsu bg-light-hsu"
                  : "border-border-hsu-100 hover:bg-hsu/20 bg-white",
              )}
            >
              <div className="p-4">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span
                    className={clsx(
                      "inline-block rounded px-1.5 py-0.5 text-[9px] font-bold",
                      TYPE_STYLE[c.type],
                    )}
                  >
                    {c.type}
                  </span>
                  {isAdded && (
                    <span className="bg-hsu rounded-full px-2 py-0.5 text-[9px] font-bold text-white">
                      담김 ✓
                    </span>
                  )}
                </div>
                <div className="text-hsu-black-500 truncate text-sm font-bold">
                  {c.name}
                </div>
                <div className="text-hsu-black-300 mt-0.5 text-xxs">
                  {c.prof} · {DAY_KOR[c.day]} {c.s}:00~{c.e}:00 · {c.room}
                </div>
                <div className="text-hsu-black-300 mt-0.5 text-xxs">
                  {c.code} · {c.credit}학점
                  {c.delivery !== "대면" && ` · ${c.delivery}`}
                  {c.gradeLimit && (
                    <span className="text-red-600"> · 학년제한 {c.gradeLimit}</span>
                  )}
                </div>
              </div>
              {c.hasPlan && (
                <div className="border-border-hsu-100 flex justify-end border-t px-4 py-2">
                  <button
                    type="button"
                    onClick={(e) => e.stopPropagation()}
                    className="border-hsu text-hsu hover:bg-hsu rounded-md border px-3 py-1 text-[10px] font-bold transition-colors hover:text-white"
                  >
                    강의계획서
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
