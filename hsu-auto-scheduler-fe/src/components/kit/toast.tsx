"use client";

import { create } from "zustand";

const useToastStore = create<{ text: string | null; id: number }>(() => ({
  text: null,
  id: 0,
}));
let timer: ReturnType<typeof setTimeout> | undefined;

/** 화면 아래에 잠깐 뜨는 알림 */
export function toast(text: string) {
  clearTimeout(timer);
  useToastStore.setState((state) => ({ text, id: state.id + 1 }));
  // 긴 글은 읽을 만큼 더 둔다
  const ms = Math.max(2600, text.length * 100);
  timer = setTimeout(() => useToastStore.setState({ text: null }), ms);
}

export function Toaster() {
  const { text, id } = useToastStore();
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-[96px] z-50 flex justify-center px-[20px] lg:bottom-[32px]"
    >
      {text && (
        <span
          key={id}
          className="bg-ink rounded-[14px] px-[18px] py-[13px] text-[14.5px] leading-[1.35] font-semibold break-keep text-white"
        >
          {text}
        </span>
      )}
    </div>
  );
}
