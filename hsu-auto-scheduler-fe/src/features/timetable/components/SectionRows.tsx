import { DayOrNightEnum } from "@/enums/day_or_night.enum";
import { Radio } from "@/components/kit/controls";
import { cn } from "@/utils/cn";
import { withGwa } from "@/utils/korean";
import {
  Busy,
  clashOf,
  crossOf,
  isExam,
  noTimeLabel,
  Section,
  sessions,
  timeLine,
} from "../lectures";

/** 시간이 겹쳐 그 분반을 담을 수 없게 하는 것. 같은 과목의 다른 분반은 바꾸면 되므로 세지 않는다 */
export const blockedBy = (section: Section, busy: Busy[]): Busy | undefined =>
  clashOf(
    section.offline_schedules,
    busy.filter((item) => item.code !== section.code),
  );

/** 한 과목의 분반을 고르는 줄들. 겹치는 분반은 보이되 고를 수 없다. 주야가 다른 분반은 표시만 한다. */
export default function SectionRows({
  name,
  sections,
  selected,
  busy,
  mine,
  picks,
  onSelect,
}: {
  /** 과목 이름 (화면 낭독기용) */
  name: string;
  sections: Section[];
  selected: string | null;
  busy: Busy[];
  mine: DayOrNightEnum | undefined;
  /** 분반 번호마다 담은 사람 수 */
  picks: Record<string, number>;
  onSelect: (section: Section) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={`${name} 분반`}
      className="flex flex-col gap-[2px]"
    >
      {sections.map((section) => {
        const on = section.id === selected;
        const clash = blockedBy(section, busy);
        const cross = crossOf(section, mine);
        const times = sessions(section.offline_schedules);
        const places = [
          ...new Set(
            times.filter((time) => !isExam(time)).map((time) => time.place),
          ),
        ];
        return (
          <button
            key={section.id}
            type="button"
            role="radio"
            aria-checked={on}
            aria-disabled={Boolean(clash)}
            onClick={() => !clash && onSelect(section)}
            className={cn(
              "flex min-h-[54px] w-full items-center gap-[12px] rounded-[12px] px-[12px] py-[7px] text-left transition-colors duration-200",
              on ? "bg-primary-soft" : !clash && "hover:bg-surface",
            )}
          >
            <Radio on={on} />
            <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
              <span
                className={cn(
                  "flex items-center gap-[6px] text-[14.5px] font-bold tabular-nums",
                  on ? "text-primary-deep" : clash && "text-muted",
                )}
              >
                <span className="flex flex-col gap-px">
                  {times.length > 0
                    ? times.map((time) => (
                        <span key={`${time.day}-${time.start_time}`}>
                          {timeLine(time)}
                        </span>
                      ))
                    : noTimeLabel(section)}
                </span>
                {cross && (
                  <span className="bg-muted flex-none rounded-[5px] px-[5px] py-[2px] text-[11px] text-white">
                    {cross}
                  </span>
                )}
              </span>
              <span
                className={cn(
                  "text-[13px] leading-[1.3] break-keep",
                  clash
                    ? "text-danger"
                    : on
                      ? "text-primary-strong"
                      : "text-muted",
                )}
              >
                {[
                  section.section,
                  section.professors,
                  clash
                    ? `${withGwa(clash.name)} 겹쳐요`
                    : places.filter(Boolean).join(", "),
                  section.remark,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
            {picks[section.id] > 0 && (
              <span className="text-muted flex-none text-[13px] font-semibold tabular-nums">
                {picks[section.id]}명 담음
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
