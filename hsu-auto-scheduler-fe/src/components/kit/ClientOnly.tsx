"use client";

import { ReactNode, useSyncExternalStore } from "react";

const never = () => () => {};

/** 시간표와 이수내역은 브라우저에 있어 서버에서 그리면 첫 화면이 어긋난다. 브라우저에서만 그린다. */
export default function ClientOnly({ children }: { children: ReactNode }) {
  const ready = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  return ready ? children : null;
}
