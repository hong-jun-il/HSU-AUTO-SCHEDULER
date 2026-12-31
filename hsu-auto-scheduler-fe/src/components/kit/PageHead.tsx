import Link from "next/link";
import { ReactNode } from "react";
import { cn } from "@/utils/cn";
import { CloseIcon } from "./icons";

/** 안쪽 화면의 머리: 제목, 오른쪽 단추, 닫기. 휴대폰에서는 위에 붙는 56px 막대다. */
export default function PageHead({
  title,
  short,
  closeHref,
  right,
}: {
  title: string;
  /** 휴대폰의 좁은 머리에 쓸 제목 */
  short?: string;
  /** 여러 단계로 된 화면도 어느 단계에서든 한 번에 이 주소로 나간다. 나가는 단추를 따로 두면 적지 않는다 */
  closeHref?: string;
  right?: ReactNode;
}) {
  return (
    <header className="sticky top-0 z-20 flex min-h-[56px] flex-none items-center gap-[4px] bg-white px-[4px] lg:static lg:min-h-[44px] lg:bg-transparent lg:px-0">
      <h1 className="min-w-0 flex-1 truncate pl-[16px] text-[17px] font-extrabold tracking-[-0.02em] lg:pl-0 lg:text-[26px] lg:tracking-[-0.03em]">
        {short ? (
          <>
            <span className="lg:hidden">{short}</span>
            <span className="hidden lg:inline">{title}</span>
          </>
        ) : (
          title
        )}
      </h1>
      {right && (
        <div
          className={cn(
            "flex flex-none items-center gap-[8px]",
            !closeHref && "max-lg:pr-[12px]",
          )}
        >
          {right}
        </div>
      )}
      {closeHref && (
        <Link
          href={closeHref}
          aria-label="닫기"
          className="flex size-[44px] flex-none items-center justify-center lg:-mr-[12px]"
        >
          <CloseIcon size={22} />
        </Link>
      )}
    </header>
  );
}
