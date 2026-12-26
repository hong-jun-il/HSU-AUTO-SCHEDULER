import { useSyncExternalStore } from "react";

const query = "(min-width: 1024px)";

const subscribe = (onChange: () => void) => {
  const media = window.matchMedia(query);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
};

/** 시간표와 강의 찾기를 나란히 둘 만큼 넓은 화면인지 (Tailwind의 lg와 같다) */
export default function useIsDesktop() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => true,
  );
}
