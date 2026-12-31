"use client";

import { cn } from "@/utils/cn";
import { CheckIcon } from "./icons";

/** − 18학점 + */
export function Stepper({
  label,
  value,
  unit,
  min,
  max,
  step = 1,
  small = false,
  onChange,
}: {
  label: string;
  value: number;
  unit: string;
  min: number;
  max: number;
  step?: number;
  /** 한 줄에 이름과 함께 두는 작은 모양 */
  small?: boolean;
  onChange: (value: number) => void;
}) {
  const button = cn(
    "press flex flex-none items-center justify-center bg-white font-semibold disabled:text-line-strong",
    small
      ? "size-[36px] rounded-[10px] text-[18px]"
      : "size-[46px] rounded-[12px] text-[22px]",
  );
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "bg-surface flex items-center justify-between",
        small ? "w-[148px] rounded-[13px] p-[4px]" : "rounded-[14px] p-[6px]",
      )}
    >
      <button
        type="button"
        aria-label={`${label} 줄이기`}
        disabled={value <= min}
        onClick={() => onChange(Math.max(min, value - step))}
        className={button}
      >
        −
      </button>
      <span
        aria-live="polite"
        className={cn(
          "font-semibold tabular-nums",
          small ? "text-[13.5px]" : "text-[16px]",
        )}
      >
        <b
          className={cn(
            "font-extrabold tracking-[-0.02em]",
            small ? "text-[17px]" : "text-[26px]",
          )}
        >
          {value}
        </b>
        {unit}
      </span>
      <button
        type="button"
        aria-label={`${label} 늘리기`}
        disabled={value >= max}
        onClick={() => onChange(Math.min(max, value + step))}
        className={button}
      >
        +
      </button>
    </div>
  );
}

export function Switch({
  label,
  on,
  onChange,
}: {
  label: string;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className="border-surface-2 flex min-h-[56px] w-full items-center justify-between gap-[12px] border-t text-left text-[15px] font-bold first:border-t-0"
    >
      {label}
      <span
        aria-hidden="true"
        className={cn(
          "flex h-[28px] w-[48px] flex-none items-center rounded-full p-[3px] transition-colors duration-200",
          on ? "bg-primary" : "bg-line-strong",
        )}
      >
        <span
          className={cn(
            "size-[22px] rounded-full bg-white transition-transform duration-200",
            on && "translate-x-[20px]",
          )}
        />
      </span>
    </button>
  );
}

/** 체크 상자의 그림. 누르는 것은 감싼 단추가 맡는다 */
export function Box({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-[24px] flex-none items-center justify-center rounded-[8px] text-white transition-colors duration-200",
        on ? "bg-primary" : "border-line-strong border-2 bg-white",
      )}
    >
      {on && <CheckIcon size={15} />}
    </span>
  );
}

/** 하나만 고르는 동그라미의 그림 */
export function Radio({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "size-[20px] flex-none rounded-full bg-white transition-[border-width,border-color] duration-200",
        on ? "border-primary border-[6px]" : "border-line-strong border-2",
      )}
    />
  );
}

/** 나란히 놓인 것 가운데 하나를 고른다 (학년, 주간·야간) */
export function Segments<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="bg-surface flex gap-[4px] rounded-[14px] p-[4px]"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          onClick={() => onChange(option.value)}
          className={cn(
            "press h-[42px] flex-1 rounded-[11px] text-[14.5px] font-bold",
            option.value === value
              ? "text-primary-strong bg-white shadow-[0_1px_4px_rgb(23_25_28/0.1)]"
              : "text-muted",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
