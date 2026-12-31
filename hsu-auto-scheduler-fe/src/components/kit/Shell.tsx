"use client";

import { ReactNode } from "react";
import { useSemester } from "@/features/hooks";
import Spinner from "./Spinner";

/** 화면의 바탕. 학기를 알아낸 뒤에 안쪽을 그린다 */
export default function Shell({
  children,
}: {
  children: (semester: string) => ReactNode;
}) {
  const semester = useSemester();
  return (
    <div className="app text-ink lg:bg-surface h-dvh overflow-y-auto bg-white leading-[1.2] tracking-[-0.01em]">
      <div className="mx-auto h-full max-w-[1520px] lg:px-[28px] lg:pt-[24px] lg:pb-[28px]">
        {semester ? (
          children(semester)
        ) : (
          <div className="flex h-full items-center justify-center">
            <Spinner size={48} />
          </div>
        )}
      </div>
    </div>
  );
}
