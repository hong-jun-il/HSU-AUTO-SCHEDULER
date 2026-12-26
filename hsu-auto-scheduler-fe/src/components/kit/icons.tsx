import type { ReactNode } from "react";

type Props = { size?: number; className?: string };

/** 선 아이콘의 공통 틀. 색은 글자 색을 따르고, 크기가 달라도 선은 늘 2px로 보인다. */
function Line({
  size = 20,
  className,
  children,
}: Props & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {children}
    </svg>
  );
}

const icon = (d: string) =>
  function Icon(props: Props) {
    return (
      <Line {...props}>
        <path d={d} vectorEffect="non-scaling-stroke" />
      </Line>
    );
  };

export const CloseIcon = icon("M5.5 5.5l13 13M18.5 5.5l-13 13");
export const BackIcon = icon("M15 5l-7 7 7 7");
export const DownIcon = icon("M6 9.5l6 6 6-6");
export const CheckIcon = icon("M5 12.5l4.5 4.5L19 7.5");
export const PlusIcon = icon("M12 5v14M5 12h14");
export const TrashIcon = icon(
  "M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.9 12.5h9.2L17.5 7M10 11v5M14 11v5",
);
