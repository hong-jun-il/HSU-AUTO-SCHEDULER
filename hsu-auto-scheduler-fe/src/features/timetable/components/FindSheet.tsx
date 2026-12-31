"use client";

import { PointerEvent, ReactNode, useRef } from "react";
import { motion } from "framer-motion";

/** 시트가 멈추는 높이: 검색 칸과 필터만(LOW), 절반(half), 화면에 맞춘 가장 큰 높이(tallest) */
export const LOW = 126;
/** 이보다 낮게 끌어내리면 닫는다 */
const CLOSE_BELOW = 70;

/** 절반 높이. 작은 휴대폰에서는 시간표가 보이도록 덜 올라온다 */
export const half = () => Math.min(440, Math.round(window.innerHeight * 0.55));
const tallest = () => Math.max(half(), window.innerHeight - 96);

/**
 * 강의 찾기 (휴대폰): 시간표를 위에 둔 채 아래에서 올라오는 시트.
 * 손잡이를 끌어 높이를 바꾸고, 끝까지 내리면 닫힌다. 높이는 화면이 들고 있어 시간표가 남은 자리에 맞춰진다.
 */
export default function FindSheet({
  height,
  onHeight,
  onClose,
  children,
}: {
  height: number;
  onHeight: (height: number) => void;
  onClose: () => void;
  children: ReactNode;
}) {
  // 끄는 동안에는 화면을 다시 그리지 않고 시트의 높이만 바로 바꾼다. 손을 떼면 멈출 높이를 알린다
  const sheet = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    y: number;
    height: number;
    moved: boolean;
    now: number;
  } | null>(null);
  const dragged = useRef(false);

  const onDown = (event: PointerEvent<HTMLButtonElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { y: event.clientY, height, moved: false, now: height };
  };
  const onMove = (event: PointerEvent<HTMLButtonElement>) => {
    const from = drag.current;
    if (!from) return;
    const delta = from.y - event.clientY;
    if (Math.abs(delta) > 4) from.moved = true;
    if (!from.moved || !sheet.current) return;
    from.now = Math.min(tallest(), Math.max(40, from.height + delta));
    sheet.current.style.transition = "none";
    sheet.current.style.height = `${from.now}px`;
  };
  const onUp = () => {
    const from = drag.current;
    drag.current = null;
    if (!from) return;
    if (sheet.current) sheet.current.style.transition = "";
    dragged.current = from.moved;
    if (!from.moved) return;
    if (from.now < CLOSE_BELOW) {
      onClose();
      return;
    }
    const stop = [LOW, half(), tallest()].reduce((a, b) =>
      Math.abs(b - from.now) < Math.abs(a - from.now) ? b : a,
    );
    // 끌기 전과 같은 높이로 돌아오면 state가 바뀌지 않으므로 직접도 맞춘다
    if (sheet.current) sheet.current.style.height = `${stop}px`;
    onHeight(stop);
  };

  return (
    <motion.div
      ref={sheet}
      role="dialog"
      aria-label="강의 찾기"
      style={{ height }}
      className="border-line fixed inset-x-0 bottom-0 z-30 flex flex-col overflow-hidden rounded-t-[20px] border-t bg-white shadow-[0_-6px_24px_rgb(3_46_110/0.14)] transition-[height] duration-[250ms] ease-out motion-reduce:transition-none"
      initial={{ y: "100%" }}
      animate={{ y: 0 }}
      exit={{ y: "100%", transition: { duration: 0.15, ease: "easeOut" } }}
      transition={{ duration: 0.25, ease: "easeOut" }}
    >
      <button
        type="button"
        aria-label="강의 찾기 높이 바꾸기"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        // 끌지 않고 누르거나 키보드로 누르면 접었다 편다
        onClick={() => {
          if (!dragged.current) onHeight(height > LOW ? LOW : half());
          dragged.current = false;
        }}
        className="flex h-[28px] flex-none cursor-grab touch-none flex-col items-center select-none active:cursor-grabbing"
      >
        <span className="bg-line-strong mt-[8px] h-[5px] w-[40px] rounded-full" />
      </button>
      {children}
    </motion.div>
  );
}
