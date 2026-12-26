"use client";

import { PointerEvent, useRef } from "react";
import { WeekdayKorMap } from "@/enums/weekday.enum";
import { cn } from "@/utils/cn";
import { WEEKDAYS } from "../timetable/lectures";
import { cellKey, HOURS } from "./options";

const DAYS = WEEKDAYS.slice(0, 5);
const GRID =
  "grid grid-cols-[22px_repeat(5,minmax(0,1fr))] gap-[4px] lg:grid-cols-[26px_repeat(5,minmax(0,1fr))]";

/** 빼고 싶은 요일·시간을 고르는 표. 칸을 누르거나 끌어서 고르고, 요일을 누르면 그 요일을 통째로 뺀다. */
export default function BlockedGrid({
  value,
  onChange,
}: {
  value: string[];
  /** 앞의 값을 받아 다음 값을 만든다. 빠르게 끌면 화면이 다시 그려지기 전에 여러 칸이 바뀌기 때문이다 */
  onChange: (update: (previous: string[]) => string[]) => void;
}) {
  // 끌기 시작한 칸이 꺼져 있었으면 켜고, 켜져 있었으면 끈다
  const drag = useRef<boolean | null>(null);
  const picked = new Set(value);

  const set = (key: string, on: boolean) =>
    onChange((previous) =>
      previous.includes(key) === on
        ? previous
        : on
          ? [...previous, key]
          : previous.filter((item) => item !== key),
    );
  const keyAt = (event: PointerEvent) =>
    document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>("[data-cell]")
      ?.getAttribute("data-cell") ?? null;
  const down = (event: PointerEvent) => {
    const key = keyAt(event);
    if (!key) return;
    drag.current = !picked.has(key);
    set(key, drag.current);
  };
  const move = (event: PointerEvent) => {
    const key = drag.current === null ? null : keyAt(event);
    if (key && drag.current !== null) set(key, drag.current);
  };
  const up = () => {
    drag.current = null;
  };
  const toggleDay = (day: number) => {
    const keys = HOURS.map((hour) => cellKey(day, hour));
    onChange((previous) =>
      keys.every((key) => previous.includes(key))
        ? previous.filter((item) => !keys.includes(item))
        : [...new Set([...previous, ...keys])],
    );
  };

  return (
    <div className="flex flex-col gap-[4px]">
      <div className={GRID}>
        <span />
        {DAYS.map((name, day) => {
          const all = HOURS.every((hour) => picked.has(cellKey(day, hour)));
          return (
            <span key={name} className="flex justify-center pb-[4px]">
              <button
                type="button"
                aria-pressed={all}
                aria-label={`${WeekdayKorMap[name]}요일 전체 빼기`}
                onClick={() => toggleDay(day)}
                className={cn(
                  "press size-[40px] rounded-full border-[1.5px] text-[14.5px] font-extrabold",
                  all
                    ? "border-muted bg-muted text-white"
                    : "border-primary text-primary-strong bg-white",
                )}
              >
                {WeekdayKorMap[name]}
              </button>
            </span>
          );
        })}
      </div>
      <div
        role="group"
        aria-label="빼고 싶은 시간"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerLeave={up}
        onPointerCancel={up}
        className={cn(GRID, "touch-none select-none")}
      >
        {HOURS.map((hour) => (
          <div key={hour} className="contents">
            <span className="text-hint text-[12px] leading-[34px] font-semibold tabular-nums lg:leading-[41px]">
              {hour > 12 ? hour - 12 : hour}
            </span>
            {DAYS.map((name, day) => {
              const key = cellKey(day, hour);
              const on = picked.has(key);
              return (
                <button
                  key={key}
                  type="button"
                  data-cell={key}
                  aria-pressed={on}
                  aria-label={`${WeekdayKorMap[name]}요일 ${hour}시`}
                  // 누르기와 끌기는 위의 포인터 이벤트가 맡는다. 키보드로 고를 때만 여기서 바꾼다
                  onKeyDown={(event) => {
                    if (event.key === " " || event.key === "Enter") {
                      event.preventDefault();
                      set(key, !on);
                    }
                  }}
                  className={cn(
                    "h-[34px] rounded-[6px] transition-colors duration-150 lg:h-[41px]",
                    on ? "bg-pick-off" : "bg-pick",
                  )}
                />
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
