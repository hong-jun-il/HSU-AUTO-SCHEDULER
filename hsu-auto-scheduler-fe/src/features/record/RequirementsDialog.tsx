"use client";

import { ReactNode } from "react";
import { Button, Dialog, DialogTitle } from "@/components/kit/Dialog";
import { CloseIcon, DownIcon } from "@/components/kit/icons";
import { useRequirements } from "../hooks";
import { admissionYearOf, RequirementLine, StudentRecord } from "./record";
import {
  certificationCount,
  generalProgress,
  labelOf,
  leftOf,
  majorProgress,
  Progress,
  Requirements,
  slotLabel,
} from "./requirements";

/** 졸업까지 남은 것을 한 줄씩 보여 준다. 어떤 과목인지는 눌러서 펼친다 */
export default function RequirementsDialog({
  record,
  onClose,
}: {
  record: StudentRecord;
  onClose: () => void;
}) {
  const year = admissionYearOf(record, record.current.grade, record.semester);
  const { data, error, refetch } = useRequirements(year, record.tracks);

  return (
    <Dialog label="졸업요건" onClose={onClose} wide>
      <div className="flex flex-none items-center justify-between pb-[12px] pl-[8px]">
        <div className="flex items-baseline gap-[8px]">
          <DialogTitle>졸업요건</DialogTitle>
          <span className="text-muted text-[13.5px] font-semibold">
            {year % 100}학번
          </span>
        </div>
        <button
          type="button"
          aria-label="닫기"
          onClick={onClose}
          className="text-muted hover:bg-surface -my-[8px] flex size-[40px] items-center justify-center rounded-full"
        >
          <CloseIcon size={20} />
        </button>
      </div>
      {!data ? (
        <div className="text-muted flex flex-col items-center gap-[14px] py-[64px] text-center">
          {error ? (
            <>
              {error.message}
              <Button tone="soft" size="sm" onClick={() => refetch()}>
                다시 불러오기
              </Button>
            </>
          ) : (
            "졸업요건을 불러오고 있어요"
          )}
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-[8px]">
          {record.graduation.lines
            .filter((line) => line.key !== "free")
            .map((line) => (
              <Row key={line.key} name={line.name} value={leftOf(line)}>
                {partsOf(line, data, record)}
              </Row>
            ))}
          {record.tracks.length > 0 && (
            <Row name="졸업 인증" value="트랙마다 통과">
              {record.tracks.map((track) => (
                <Certification
                  key={track}
                  track={track}
                  rule={data.tracks[track]?.certification}
                />
              ))}
            </Row>
          )}
          <Row name="평점평균" value={`${data.min_gpa.toFixed(1)} 이상`} />
          <Row
            name="비교과 포인트"
            value={`${data.points}점 이상 (편입생 400점)`}
          />
        </div>
      )}
    </Dialog>
  );
}

/** 한 줄. 펼쳐 볼 것이 없으면 누를 수 없다 */
function Row({
  name,
  value,
  children,
}: {
  name: string;
  value: string;
  children?: ReactNode;
}) {
  const line = (
    <>
      <span className="flex-1 text-[15px] font-bold">{name}</span>
      <span className="text-muted text-right text-[14px] font-semibold tabular-nums">
        {value}
      </span>
    </>
  );
  const box = "flex min-h-[54px] items-center gap-[10px]";
  return (
    <div className="border-surface-2 border-t first:border-t-0">
      {children ? (
        <details className="group">
          <summary
            className={`${box} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}
          >
            {line}
            <DownIcon
              size={16}
              className="text-hint flex-none group-open:rotate-180"
            />
          </summary>
          <div className="flex flex-col gap-[14px] pb-[18px]">{children}</div>
        </details>
      ) : (
        // 펼치는 줄의 화살표만큼 비워 값의 끝을 맞춘다
        <div className={`${box} pr-[26px]`}>{line}</div>
      )}
    </div>
  );
}

function Group({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="text-[14px] leading-[1.5] break-keep">
      <p className="text-muted font-semibold">{title}</p>
      <ul className="flex flex-col gap-[4px] pt-[6px]">
        {items.map((item) => (
          <li
            key={item}
            className="before:bg-hint relative pl-[13px] before:absolute before:top-[9px] before:left-[2px] before:size-[4px] before:rounded-full"
          >
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

type CourseItem = { name: string; when?: string; state: Progress };

const STATES: Record<Progress, [label: string, className: string]> = {
  done: ["이수", "text-primary-strong"],
  now: ["수강 중", "text-primary-strong"],
  left: ["미이수", "text-danger-deep"],
};

/** 과목마다 언제 듣는지와 이수했는지 */
function Courses({ title, items }: { title: string; items: CourseItem[] }) {
  return (
    <div className="text-[14px] leading-[1.4]">
      <p className="text-muted font-semibold">{title}</p>
      <ul className="flex flex-col gap-[9px] pt-[8px]">
        {items.map(({ name, when, state }) => {
          const [label, className] = STATES[state];
          return (
            <li key={name} className="flex items-baseline gap-[10px]">
              <span className="min-w-0 flex-1 break-keep">{name}</span>
              {when && (
                <span className="text-muted flex-none text-[13px] tabular-nums">
                  {when}
                </span>
              )}
              <span
                className={`w-[42px] flex-none text-right text-[13px] font-bold ${className}`}
              >
                {label}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** 요건마다 들어야 하는 과목이나 영역. 보여 줄 것이 없으면 null */
function partsOf(
  line: RequirementLine,
  { tracks, general }: Requirements,
  { courses }: StudentRecord,
): ReactNode {
  const groups = line.parts.flatMap((part) => {
    if (part.name === "선택필수")
      return general && general.areas > 0
        ? [
            <Group
              key={part.name}
              title={`선택필수, ${general.area_names.length}개 영역 가운데 ${general.areas}개 이상에서 한 과목씩`}
              items={general.area_names}
            />,
          ]
        : [];
    const items: CourseItem[] =
      part.name === "교필"
        ? (general?.courses ?? []).map((course) => ({
            name: course.name,
            state: generalProgress(course, courses),
          }))
        : (
            tracks[line.name]?.[part.name === "기초" ? "basic" : "required"] ??
            []
          ).map((course) => ({
            name: course.name,
            when: slotLabel(course.slots),
            state: majorProgress(course, courses),
          }));
    // 전필은 목록을 다 듣지 않아도 정해진 학점만 채우면 된다
    const label = labelOf(part.name);
    const title =
      part.name === "필수" ? `${label}, 이 가운데 ${part.required}학점` : label;
    return items.length > 0
      ? [<Courses key={part.name} title={title} items={items} />]
      : [];
  });
  return groups.length > 0 ? groups : null;
}

function Certification({
  track,
  rule,
}: {
  track: string;
  rule: Requirements["tracks"][string]["certification"] | undefined;
}) {
  if (!rule || rule.options.length === 0)
    return <Group title={track} items={["트랙 사무실에 확인해 주세요"]} />;
  const count = certificationCount(rule.min, rule.options);
  const title =
    rule.options.length === 1
      ? track
      : `${track}, ${count ?? "몇 개인지는 트랙 사무실에 확인"}`;
  return (
    <>
      <Group title={title} items={rule.options} />
      {rule.also && <Group title={`${track}, 따로 꼭`} items={rule.also} />}
    </>
  );
}
