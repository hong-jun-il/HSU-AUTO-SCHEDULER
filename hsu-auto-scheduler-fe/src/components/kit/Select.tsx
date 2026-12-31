import { cn } from "@/utils/cn";
import { DownIcon } from "./icons";

/** 목록에서 하나를 고르는 칸. 목록은 기기의 것을 그대로 쓴다 */
export default function Select({
  className,
  ...props
}: React.ComponentProps<"select">) {
  return (
    <span className={cn("relative flex min-w-0 items-center", className)}>
      <select
        {...props}
        className="bg-surface h-[50px] w-full min-w-0 appearance-none truncate rounded-[14px] pr-[38px] pl-[16px] text-[16px] font-semibold tabular-nums"
      />
      <DownIcon
        size={16}
        className="text-muted pointer-events-none absolute right-[14px]"
      />
    </span>
  );
}
