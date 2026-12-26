"use client";

import { AnimatePresence, motion } from "framer-motion";
import type { CSSProperties } from "react";
import { WeekdayKorMap } from "@/enums/weekday.enum";
import { cn } from "@/utils/cn";
import { Block, WEEKDAYS } from "../lectures";

/** 색이 이름에 드러나야 Tailwind가 찾으므로 풀어 쓴다 */
const TONES = [
  { fill: "bg-tt1 text-tt1-ink", dot: "bg-tt1-ink" },
  { fill: "bg-tt2 text-tt2-ink", dot: "bg-tt2-ink" },
  { fill: "bg-tt3 text-tt3-ink", dot: "bg-tt3-ink" },
  { fill: "bg-tt4 text-tt4-ink", dot: "bg-tt4-ink" },
  { fill: "bg-tt5 text-tt5-ink", dot: "bg-tt5-ink" },
];
export const toneClass = (tone: Block["tone"]) =>
  tone === "personal"
    ? "bg-track-soft text-body"
    : TONES[tone % TONES.length].fill;
export const dotClass = (tone: number) => TONES[tone % TONES.length].dot;

/** 가장 이른 시작과 가장 늦은 끝으로 표에 그릴 시간을 정한다. 기본은 9시~18시다 */
const hourRange = (blocks: Block[]) => ({
  from: Math.min(9, ...blocks.map((block) => Math.floor(block.start / 60))),
  to: Math.max(18, ...blocks.map((block) => Math.ceil(block.end / 60))),
});

function BlockText({ block, compact }: { block: Block; compact: boolean }) {
  return (
    <>
      <span
        className={cn(
          "leading-[1.25] font-bold break-all lg:text-[13px] lg:font-extrabold lg:tracking-[-0.02em] lg:[overflow-wrap:anywhere] lg:break-keep",
          compact ? "text-[10.5px]" : "text-[11.5px]",
        )}
      >
        {block.title}
      </span>
      {!compact && block.sub && (
        <span className="text-[10.5px] opacity-90 lg:text-[12px] lg:font-medium">
          {block.sub}
        </span>
      )}
    </>
  );
}

/**
 * 한 주의 시간표. 평일 9시~18시를 기본으로 두고, 더 이르거나 늦은 수업, 주말 수업이 있을 때만 늘린다.
 * previews는 강의 찾기에서 고르고 있는 분반이다. 흰 바탕에 점선 테두리로 구별한다.
 * 칸의 자리는 표 높이의 비율(%)로 잡아서, 높이가 바뀌면 줄과 칸이 함께 움직인다.
 */
export default function WeekGrid({
  blocks,
  previews = [],
  rowH,
  fit,
  compact = false,
}: {
  blocks: Block[];
  previews?: Block[];
  /** 한 시간의 높이(px) */
  rowH: number;
  /** 표가 들어갈 자리의 높이(CSS 길이). 그 자리에 맞추되 rowH보다 커지지는 않는다 */
  fit?: string;
  /** 표가 낮을 때: 글자를 줄이고 강의실을 뺀다 */
  compact?: boolean;
}) {
  const all = [...blocks, ...previews];
  const { from, to } = hourRange(all);
  const dayCount = Math.max(5, ...all.map((block) => block.day + 1));
  const hours = Array.from({ length: to - from }, (_, i) => from + i);
  const days = WEEKDAYS.slice(0, dayCount);
  const full = hours.length * rowH;
  const least = hours.length * (compact ? 22 : 40);
  const height = fit ? `clamp(${least}px, ${fit}, ${full}px)` : `${full}px`;
  const minutes = hours.length * 60;
  const place = (block: Block) => ({
    top: `${((block.start - from * 60) / minutes) * 100}%`,
    height: `calc(${((block.end - block.start) / minutes) * 100}% - 2px)`,
  });
  const glide =
    "transition-[height] duration-300 ease-out motion-reduce:transition-none";
  const grid =
    "grid grid-cols-[28px_var(--days)] gap-x-[3px] lg:grid-cols-[34px_var(--days)] lg:gap-x-0";

  return (
    <div
      className="flex flex-col"
      style={
        { "--days": `repeat(${dayCount}, minmax(0, 1fr))` } as CSSProperties
      }
    >
      <div className={grid}>
        <span />
        {days.map((day) => (
          <span
            key={day}
            className="text-muted lg:text-ink lg:border-line pb-[6px] text-center text-[13px] font-bold lg:border-b lg:pt-[2px] lg:pb-[12px] lg:text-[14.5px] lg:font-extrabold"
          >
            {WeekdayKorMap[day]}
          </span>
        ))}
      </div>
      <div className={grid}>
        <div
          aria-hidden="true"
          className={cn("flex flex-col", glide)}
          style={{ height }}
        >
          {hours.map((hour) => (
            <span
              key={hour}
              className="text-hint lg:text-muted min-h-0 flex-1 pr-[4px] text-right text-[11px] tabular-nums lg:pt-[4px] lg:pr-[10px] lg:text-[12.5px] lg:font-semibold"
            >
              {hour > 12 ? hour - 12 : hour}
            </span>
          ))}
        </div>
        {days.map((day, index) => (
          <div
            key={day}
            className={cn(
              "bg-tt-col lg:border-surface-2 relative rounded-[10px] lg:rounded-none lg:bg-transparent",
              index > 0 && "lg:border-l",
              glide,
            )}
            style={{
              height,
              backgroundImage:
                "linear-gradient(to bottom, transparent calc(100% - 1px), var(--color-track-soft) calc(100% - 1px))",
              backgroundSize: `100% ${100 / hours.length}%`,
            }}
          >
            <AnimatePresence initial={false}>
              {blocks
                .filter((block) => block.day === index)
                .map((block) => (
                  <motion.button
                    key={block.key}
                    type="button"
                    tabIndex={block.onClick ? undefined : -1}
                    onClick={block.onClick}
                    style={place(block)}
                    initial={{ opacity: 0, scale: 0.92 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, transition: { duration: 0.12 } }}
                    transition={{ duration: 0.18, ease: "easeOut" }}
                    className={cn(
                      "absolute inset-x-[2px] flex flex-col gap-[2px] overflow-hidden rounded-[8px] px-[5px] py-[4px] text-left lg:inset-x-[3px] lg:rounded-[10px] lg:px-[11px] lg:py-[8px]",
                      toneClass(block.tone),
                      block.onClick
                        ? "hover:brightness-[0.96]"
                        : "pointer-events-none",
                    )}
                  >
                    <BlockText block={block} compact={compact} />
                  </motion.button>
                ))}
              {previews
                .filter((block) => block.day === index)
                .map((block) => (
                  <motion.div
                    key={block.key}
                    style={place(block)}
                    initial={{ opacity: 0, scale: 0.92 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, transition: { duration: 0.12 } }}
                    transition={{ duration: 0.18, ease: "easeOut" }}
                    className="border-primary text-primary-strong absolute inset-x-[2px] z-[1] flex flex-col gap-[2px] overflow-hidden rounded-[8px] border-[1.5px] border-dashed bg-white px-[3.5px] py-[2.5px] lg:inset-x-[3px] lg:rounded-[10px] lg:border-2 lg:px-[9px] lg:py-[6px]"
                  >
                    <span className="sr-only">미리보기</span>
                    <BlockText block={block} compact={compact} />
                  </motion.div>
                ))}
            </AnimatePresence>
          </div>
        ))}
      </div>
    </div>
  );
}
