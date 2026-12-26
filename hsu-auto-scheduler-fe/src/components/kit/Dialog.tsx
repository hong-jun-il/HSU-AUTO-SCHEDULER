"use client";

import { ReactNode, useEffect, useRef } from "react";
import { cn } from "@/utils/cn";

/**
 * 화면 가운데에 뜨는 창. 브라우저의 dialog를 쓰므로 초점이 창 안에 머물고, Esc로 닫히며, 뒤의 화면은 눌리지 않는다.
 * 띄우는 쪽에서 {열림 && <Dialog />}로 그린다.
 */
export function Dialog({
  label,
  onClose,
  wide = false,
  className,
  children,
}: {
  /** 화면 낭독기가 읽는 창의 이름 */
  label: string;
  onClose: () => void;
  /** 목록이 들어가는 창 */
  wide?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    return () => element?.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // 창 바깥(어두운 곳)을 누르면 닫는다. 창 안에서 눌러 바깥에서 뗀 것은 세지 않는다
      onPointerDown={(event) =>
        event.target === event.currentTarget && onClose()
      }
      className="dialog app"
    >
      <div
        className={cn(
          "text-ink flex max-h-[calc(100dvh-48px)] flex-col overflow-y-auto overscroll-contain rounded-[20px] bg-white text-[15px] leading-[1.2]",
          wide
            ? "w-[min(440px,calc(100vw-32px))] p-[16px] pt-[24px]"
            : "w-[min(400px,calc(100vw-40px))] p-[24px]",
          className,
        )}
      >
        {children}
      </div>
    </dialog>
  );
}

export function DialogTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="text-[19px] leading-[1.35] font-extrabold tracking-[-0.02em] break-keep">
      {children}
    </h2>
  );
}

/** 한 번 묻는 창 */
export function ConfirmDialog({
  title,
  body,
  confirmLabel,
  cancelLabel = "취소",
  danger = false,
  onConfirm,
  onClose,
}: {
  title: string;
  body?: string;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog label={title} onClose={onClose}>
      <DialogTitle>{title}</DialogTitle>
      {body && (
        <p className="text-body pt-[8px] text-[15px] leading-[1.5] break-keep">
          {body}
        </p>
      )}
      <div className="flex gap-[8px] pt-[22px]">
        <Button tone="quiet" className="flex-1" onClick={onClose}>
          {cancelLabel}
        </Button>
        <Button
          tone={danger ? "danger" : "primary"}
          className="flex-1"
          onClick={onConfirm}
        >
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}

const TONES = {
  primary: "bg-primary text-white disabled:bg-line-strong",
  quiet: "bg-surface text-ink",
  /** 지우거나 빼는, 눈에 덜 띄어야 하는 단추 */
  remove: "bg-surface text-danger",
  soft: "bg-primary-soft text-primary-strong",
  line: "border border-primary-line bg-white text-primary-strong",
  danger: "bg-danger text-white",
};

const SIZES = {
  sm: "h-[40px] rounded-[12px] px-[16px] text-[14px]",
  md: "h-[48px] rounded-[14px] px-[20px] text-[15px]",
  lg: "h-[56px] rounded-[16px] px-[26px] text-[16px]",
};

/**
 * 단추. 글자색과 크기는 tone과 size로 고른다.
 * className에는 자리(폭, 여백)만 적는다. 같은 속성을 두 번 적으면 어느 쪽이 이길지 알 수 없다.
 */
export function Button({
  tone = "primary",
  size = "md",
  className,
  ...props
}: React.ComponentProps<"button"> & {
  tone?: keyof typeof TONES;
  size?: keyof typeof SIZES;
}) {
  return (
    <button
      type="button"
      {...props}
      className={buttonClass(tone, size, className)}
    />
  );
}

export const buttonClass = (
  tone: keyof typeof TONES,
  size: keyof typeof SIZES = "md",
  className?: string,
) =>
  cn(
    "press flex shrink-0 items-center justify-center gap-[6px] font-bold whitespace-nowrap",
    SIZES[size],
    TONES[tone],
    className,
  );
