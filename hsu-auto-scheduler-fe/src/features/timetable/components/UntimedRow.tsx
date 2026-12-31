import { cn } from "@/utils/cn";
import { noTimeLabel, Section, sessions, timeLine } from "../lectures";
import { toneClass } from "./WeekGrid";

/** 시간이 없는 강의(온라인 등) 한 줄. 주간표 아래에 둔다. */
export default function UntimedRow({
  section,
  tone,
  onClick,
}: {
  section: Section;
  tone: number;
  onClick?: () => void;
}) {
  const exams = sessions(section.offline_schedules);
  return (
    <button
      type="button"
      tabIndex={onClick ? undefined : -1}
      onClick={onClick}
      className={cn(
        "mt-[8px] flex min-h-[44px] w-full items-center gap-[10px] rounded-[12px] px-[12px] text-left lg:ml-[34px] lg:w-[calc(100%-34px)]",
        toneClass(tone),
        onClick ? "hover:brightness-[0.96]" : "pointer-events-none",
      )}
    >
      <span className="flex-none rounded-[6px] bg-white/70 px-[7px] py-[3px] text-[11.5px] font-bold">
        {noTimeLabel(section)}
      </span>
      <span className="min-w-0 text-[14px] font-bold break-keep">
        {section.name} {section.section}
      </span>
      {exams.length > 0 && (
        <span className="ml-auto flex-none text-[12.5px] font-semibold tabular-nums">
          {exams.map(timeLine).join(", ")}
        </span>
      )}
    </button>
  );
}
