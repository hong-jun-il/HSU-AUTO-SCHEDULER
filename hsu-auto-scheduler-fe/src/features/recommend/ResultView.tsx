"use client";

import { useMemo, useState } from "react";
import { Button, ConfirmDialog } from "@/components/kit/Dialog";
import { BackIcon } from "@/components/kit/icons";
import useIsDesktop from "@/hooks/common/useIsDesktop";
import { CPSATSolutionType } from "@/types/CPSATSolution.type";
import { PersonalScheduleType } from "@/types/schemas/personal_schedule.schema";
import { cn } from "@/utils/cn";
import { useCreditParts } from "../hooks";
import CreditParts from "../timetable/components/CreditParts";
import UntimedRow from "../timetable/components/UntimedRow";
import WeekGrid, { dotClass } from "../timetable/components/WeekGrid";
import {
  blocksOf,
  noTimeLabel,
  personalBlocks,
  Section,
  sessions,
  timeLine,
} from "../timetable/lectures";

/** 데스크톱에서 표 바깥에 있는 것들의 높이(px): 위아래 여백, 머리, 순위 줄, 카드의 여백, 요일 줄 */
const OUTSIDE = 256;

/**
 * 추천 결과: 순위대로 한 장씩 넘겨 보고, 마음에 드는 것을 시간표에 담는다.
 * 과목이 같고 분반만 다른 것은 순위를 따로 매기지 않고 그 안에서 넘긴다.
 */
export default function ResultView({
  semester,
  solutions,
  personals,
  current,
  onTake,
}: {
  semester: string;
  solutions: CPSATSolutionType[];
  personals: PersonalScheduleType[];
  /** 지금 시간표에 담겨 있는 분반 */
  current: Section[];
  onTake: (sections: Section[]) => void;
}) {
  const desktop = useIsDesktop();
  const [rank, setRank] = useState(0);
  const [turn, setTurn] = useState(0);
  const [asking, setAsking] = useState(false);

  const ranks = useMemo(() => {
    const groups = new Map<number, CPSATSolutionType[]>();
    for (const solution of solutions)
      groups.set(solution.combination_index, [
        ...(groups.get(solution.combination_index) ?? []),
        solution,
      ]);
    return [...groups.values()];
  }, [solutions]);
  const options = ranks[rank];
  const shown = options[turn];
  const sections = shown.selected_courses;
  const parts = useCreditParts(semester, sections);

  const untimed = sections.filter(
    (section) => section.offline_schedules.length === 0,
  ).length;

  const move = (by: number) => {
    setRank((rank + by + ranks.length) % ranks.length);
    setTurn(0);
  };
  // 담아 둔 강의가 추천 시간표에서 빠질 때만 묻는다
  const lost = current.filter(
    (section) => !sections.some((item) => item.id === section.id),
  ).length;
  const take = () => (lost > 0 ? setAsking(true) : onTake(sections));

  return (
    <>
      <div className="flex-1 bg-white px-[16px] pb-[24px] lg:flex-none lg:rounded-[20px] lg:py-[20px] lg:pr-[24px] lg:pl-[14px]">
        <div className="flex flex-wrap items-center justify-between gap-x-[8px] gap-y-[4px] pt-[4px] pb-[12px] lg:pt-0 lg:pb-[16px] lg:pl-[8px]">
          <Pager
            label="시간표"
            now={
              <>
                <b className="text-[24px] font-extrabold tracking-[-0.03em] lg:text-[28px]">
                  {rank + 1}위
                </b>
                <span className="text-hint text-[15px] font-semibold lg:text-[16px]">
                  / {ranks.length}
                </span>
              </>
            }
            many={ranks.length > 1}
            onMove={move}
          />
          {options.length > 1 && (
            <Pager
              small
              label="같은 과목, 다른 분반"
              now={
                <span className="text-body text-[13.5px] font-bold">
                  다른 분반 {turn + 1}/{options.length}
                </span>
              }
              many
              onMove={(by) =>
                setTurn((turn + by + options.length) % options.length)
              }
            />
          )}
        </div>
        {/* 휴대폰에서는 과목 목록이 표 아래에 있어, 학점은 표 위에 둔다 */}
        <p className="text-muted flex flex-wrap items-baseline gap-x-[12px] gap-y-[2px] pb-[10px] text-[14px] font-medium tabular-nums lg:hidden">
          <b className="text-ink text-[15px] font-bold">
            {shown.total_credit}학점
          </b>
          <CreditParts parts={parts} />
        </p>
        <div className="flex flex-col gap-[20px] lg:grid lg:grid-cols-[minmax(0,1fr)_290px] lg:gap-[28px]">
          <div className="min-w-0">
            <WeekGrid
              blocks={[
                ...sections.flatMap((section, i) => blocksOf(section, i)),
                ...personals.flatMap((personal) => personalBlocks(personal)),
              ]}
              rowH={desktop ? 71 : 50}
              fit={
                desktop
                  ? `calc(100dvh - ${OUTSIDE + untimed * 52}px)`
                  : undefined
              }
            />
            {sections.map((section, i) =>
              section.offline_schedules.length === 0 ? (
                <UntimedRow key={section.id} section={section} tone={i} />
              ) : null,
            )}
          </div>
          <div className="flex flex-col">
            <div className="hidden pb-[14px] tabular-nums lg:block">
              <b className="text-[17px] font-extrabold tracking-[-0.02em]">
                {shown.total_credit}학점
              </b>
              <p className="text-muted mt-[4px] flex flex-wrap gap-x-[12px] gap-y-[2px] text-[14px] font-medium">
                <CreditParts parts={parts} />
              </p>
            </div>
            <ul>
              {sections.map((section, i) => {
                const same = shown.same_time_sections[section.id] ?? [];
                const times = sessions(section.offline_schedules);
                return (
                  <li
                    key={section.id}
                    className="border-surface-2 flex items-start gap-[12px] border-t py-[12px]"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "mt-[4px] size-[12px] flex-none rounded-[4px]",
                        dotClass(i),
                      )}
                    />
                    <span className="flex min-w-0 flex-1 flex-col gap-[4px]">
                      <span className="text-[15px] leading-[1.3] font-bold break-keep">
                        {section.name} {section.section}
                      </span>
                      <span className="text-muted flex flex-col gap-[3px] text-[13px] font-medium tabular-nums">
                        {times.length > 0
                          ? times.map((time) => (
                              <span key={`${time.day}-${time.start_time}`}>
                                {timeLine(time)}
                              </span>
                            ))
                          : noTimeLabel(section)}
                        {same.length > 0 && (
                          <span className="text-hint">
                            같은 시간{" "}
                            {same.map((item) => item.section).join(", ")}
                          </span>
                        )}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
            <div className="mt-auto hidden pt-[12px] lg:grid">
              <Button onClick={take}>이 시간표 담기</Button>
            </div>
          </div>
        </div>
      </div>
      <div className="border-surface-2 sticky bottom-0 z-10 border-t bg-white px-[16px] pt-[10px] pb-[max(16px,env(safe-area-inset-bottom))] lg:hidden">
        <Button size="lg" className="w-full" onClick={take}>
          이 시간표 담기
        </Button>
      </div>
      {asking && (
        <ConfirmDialog
          title="지금 시간표를 바꿀까요?"
          body={`담아 둔 강의 ${lost}개가 빠져요.`}
          confirmLabel="바꾸기"
          onConfirm={() => onTake(sections)}
          onClose={() => setAsking(false)}
        />
      )}
    </>
  );
}

function Pager({
  label,
  now,
  many,
  small = false,
  onMove,
}: {
  label: string;
  now: React.ReactNode;
  /** 넘길 것이 둘 이상인지 */
  many: boolean;
  small?: boolean;
  onMove: (by: number) => void;
}) {
  const arrow = cn(
    "press flex flex-none items-center justify-center disabled:opacity-40",
    small
      ? "bg-surface size-[36px] rounded-[11px]"
      : "size-[44px] rounded-[14px] lg:size-[48px]",
  );
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "flex items-center",
        small ? "gap-[6px] lg:gap-[8px]" : "gap-[8px] lg:gap-[14px]",
      )}
    >
      <button
        type="button"
        aria-label={`이전 ${label}`}
        disabled={!many}
        onClick={() => onMove(-1)}
        className={cn(arrow, "bg-surface")}
      >
        <BackIcon size={small ? 16 : 22} />
      </button>
      <span
        aria-live="polite"
        className="flex items-baseline gap-[6px] whitespace-nowrap tabular-nums"
      >
        {now}
      </span>
      <button
        type="button"
        aria-label={`다음 ${label}`}
        disabled={!many}
        onClick={() => onMove(1)}
        className={cn(arrow, !small && "bg-primary-soft text-primary-strong")}
      >
        <BackIcon size={small ? 16 : 22} className="rotate-180" />
      </button>
    </div>
  );
}
