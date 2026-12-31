"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Button, buttonClass, ConfirmDialog } from "@/components/kit/Dialog";
import { CheckIcon } from "@/components/kit/icons";
import PageHead from "@/components/kit/PageHead";
import { toast } from "@/components/kit/toast";
import { cn } from "@/utils/cn";
import { useAccount } from "../account/account";
import AccountDialog from "../account/AccountDialog";
import { useHref } from "../hooks";
import { RequirementLine, useStudentStore } from "./record";
import RequirementsDialog from "./RequirementsDialog";
import YearBoard from "./YearBoard";
import { byYear } from "./years";

/** 줄마다의 색: 채운 학점과 듣고 있는 학점 */
const COLORS: Record<RequirementLine["key"], [solid: string, soft: string]> = {
  track1: [
    "bg-req-track1 stroke-req-track1",
    "bg-req-track1-soft stroke-req-track1-soft",
  ],
  track2: [
    "bg-req-track2 stroke-req-track2",
    "bg-req-track2-soft stroke-req-track2-soft",
  ],
  general: [
    "bg-req-general stroke-req-general",
    "bg-req-general-soft stroke-req-general-soft",
  ],
  free: [
    "bg-req-free stroke-req-free",
    "bg-req-free-soft stroke-req-free-soft",
  ],
};

/** 불러온 이수내역: 졸업요건과 학년별로 들은 과목 */
export default function RecordScreen() {
  const router = useRouter();
  const href = useHref();
  // 막 불러왔으면 다음 할 일인 시간표 짜기로 이끌고, 메인 화면에서 들어왔으면 닫기만 둔다
  const imported = useSearchParams().has("imported");
  const { record, clearRecord } = useStudentStore();
  const signedIn = useAccount((state) => state.token !== null);
  const [clearing, setClearing] = useState(false);
  const [account, setAccount] = useState(false);
  const [detail, setDetail] = useState(false);
  const years = useMemo(() => byYear(record?.courses ?? []), [record]);

  if (!record)
    return (
      <div className="flex min-h-full flex-col lg:gap-[18px]">
        <PageHead title="이수내역" closeHref={href("/timetable")} />
        <div className="flex flex-1 flex-col items-center justify-center gap-[18px] bg-white px-[24px] py-[64px] lg:min-h-[420px] lg:flex-none lg:rounded-[20px]">
          <p className="text-[18px] font-extrabold tracking-[-0.02em]">
            아직 불러온 이수내역이 없어요
          </p>
          <Link
            href={href("/record/import")}
            className={buttonClass("primary")}
          >
            이수내역 불러오기
          </Link>
        </div>
      </div>
    );

  const { graduation } = record;
  return (
    <div className="flex min-h-full flex-col lg:gap-[18px]">
      <PageHead
        title="이수내역"
        closeHref={imported ? undefined : href("/timetable")}
        right={
          <>
            <Link
              href={href("/record/import")}
              className={buttonClass("line", "sm")}
            >
              다시 불러오기
            </Link>
            {signedIn ? (
              <Button tone="line" size="sm" onClick={() => setAccount(true)}>
                내 정보
              </Button>
            ) : (
              <Button tone="line" size="sm" onClick={() => setClearing(true)}>
                지우기
              </Button>
            )}
            {imported && (
              <Link
                href={href("/timetable")}
                className={buttonClass("primary", "sm", "max-lg:hidden")}
              >
                시간표 짜기
              </Link>
            )}
          </>
        }
      />
      <section className="flex-none bg-white px-[20px] pt-[12px] pb-[26px] lg:rounded-[20px] lg:px-[24px] lg:pt-[22px]">
        <div className="flex items-center justify-between">
          <h2 className="text-[17px] font-extrabold tracking-[-0.02em]">
            졸업요건
            {graduation.in_progress > 0 && (
              <span className="text-muted ml-[8px] text-[13px] font-semibold tracking-normal">
                수강 중 {graduation.in_progress}학점 포함
              </span>
            )}
          </h2>
          <Button tone="soft" size="sm" onClick={() => setDetail(true)}>
            졸업요건 보기
          </Button>
        </div>
        <div className="flex flex-col items-center gap-[24px] pt-[18px] lg:flex-row lg:gap-[44px] lg:pl-[8px]">
          <Donut graduation={graduation} />
          <ul className="flex w-full min-w-0 flex-1 flex-col gap-[16px]">
            {graduation.lines.map((line) => (
              <Meter key={line.key} line={line} />
            ))}
          </ul>
        </div>
      </section>
      <YearBoard years={years} />
      {/* 아래에 막대가 붙으면 마지막 과목이 가리지 않게 더 비워 둔다 */}
      <div
        className={cn(
          "flex-none lg:hidden",
          imported ? "h-[102px]" : "h-[20px]",
        )}
      />
      {imported && (
        <div className="border-surface-2 fixed inset-x-0 bottom-0 z-20 flex border-t bg-white px-[16px] pt-[10px] pb-[max(16px,env(safe-area-inset-bottom))] lg:hidden">
          <Link
            href={href("/timetable")}
            className={buttonClass("primary", "lg", "flex-1")}
          >
            시간표 짜기
          </Link>
        </div>
      )}
      {detail && (
        <RequirementsDialog record={record} onClose={() => setDetail(false)} />
      )}
      {account && <AccountDialog onClose={() => setAccount(false)} />}
      {clearing && (
        <ConfirmDialog
          title="이수내역을 지울까요?"
          body="이 브라우저에 저장한 이수내역이 지워져요. 시간표는 그대로 있어요."
          confirmLabel="지우기"
          danger
          onConfirm={() => {
            clearRecord();
            toast("이수내역을 지웠어요");
            router.push(href("/timetable"));
          }}
          onClose={() => setClearing(false)}
        />
      )}
    </div>
  );
}

const R = 88;
const ROUND = 2 * Math.PI * R;
const GAP = 6;

function Donut({
  graduation,
}: {
  graduation: {
    earned: number;
    in_progress: number;
    required: number;
    remaining: number;
    lines: RequirementLine[];
  };
}) {
  // 지금 듣는 과목도 채운 것으로 센다
  const filled = graduation.earned + graduation.in_progress;
  const total = graduation.lines.reduce((sum, line) => sum + line.required, 0);
  const room = ROUND - GAP * graduation.lines.length;
  const sizes = graduation.lines.map((line) =>
    total > 0 ? (line.required / total) * room : 0,
  );
  return (
    <div className="relative size-[200px] flex-none">
      <svg
        width="200"
        height="200"
        viewBox="0 0 200 200"
        fill="none"
        strokeWidth="24"
        role="img"
        aria-label={`${graduation.required}학점 중 ${filled}학점을 채웠어요`}
        className="-rotate-90"
      >
        {graduation.lines.map((line, i) => {
          const size = sizes[i];
          const at = sizes.slice(0, i).reduce((sum, n) => sum + n + GAP, 0);
          const share = (credit: number) =>
            line.required > 0 ? Math.min(1, credit / line.required) * size : 0;
          const arc = (length: number, className: string) =>
            length > 0 && (
              <circle
                cx="100"
                cy="100"
                r={R}
                strokeDasharray={`${length} ${ROUND - length}`}
                strokeDashoffset={-at}
                className={className}
              />
            );
          const [solid, soft] = COLORS[line.key];
          return (
            <g key={line.key}>
              {arc(size, "stroke-req-rest")}
              {arc(share(line.earned + line.in_progress), soft)}
              {arc(share(line.earned), solid)}
            </g>
          );
        })}
      </svg>
      <div
        aria-hidden="true"
        className="absolute inset-0 flex flex-col items-center justify-center tabular-nums"
      >
        <span className="text-[48px] leading-none font-extrabold tracking-[-0.05em]">
          {filled}
        </span>
        <span className="text-hint pt-[3px] text-[13.5px] font-bold">
          / {graduation.required}학점
        </span>
        <span className="text-primary-strong pt-[5px] text-[13px] font-extrabold">
          {graduation.remaining > 0
            ? `${graduation.remaining}학점 남음`
            : "다 채웠어요"}
        </span>
      </div>
    </div>
  );
}

function Meter({ line }: { line: RequirementLine }) {
  const [solid, soft] = COLORS[line.key];
  const width = (credit: number) =>
    `${line.required > 0 ? Math.min(100, (credit / line.required) * 100) : 0}%`;
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-x-[12px] gap-y-[7px]">
      <span className="flex min-w-0 flex-col gap-[4px]">
        <span className="flex items-center gap-[7px] text-[15px] font-extrabold">
          <span
            aria-hidden="true"
            className={cn("size-[11px] flex-none rounded-[4px]", solid)}
          />
          {line.name}
        </span>
        {line.parts.length > 0 && (
          <span className="text-hint flex flex-wrap gap-x-[10px] gap-y-[3px] pl-[18px] text-[13px] font-medium tabular-nums">
            {line.parts.map((part) => (
              <span
                key={part.name}
                className={cn(
                  "inline-flex items-center gap-[2px] whitespace-nowrap",
                  !part.met && "text-danger-deep font-bold",
                )}
              >
                {part.name} {part.earned}/{part.required}
                {part.met && <CheckIcon size={13} />}
              </span>
            ))}
          </span>
        )}
      </span>
      <span className="text-hint text-right text-[14px] font-semibold whitespace-nowrap tabular-nums">
        <b className="text-ink text-[18px] font-extrabold">
          {line.earned + line.in_progress}
        </b>{" "}
        / {line.required}
      </span>
      <span
        role="img"
        aria-label={`${line.required}학점 중 ${line.earned + line.in_progress}학점${line.in_progress > 0 ? `, 그중 수강 중 ${line.in_progress}학점` : ""}`}
        className="bg-req-rest relative col-span-2 h-[7px] overflow-hidden rounded-[4px]"
      >
        <span
          className={cn("absolute inset-y-0 left-0", soft)}
          style={{ width: width(line.earned + line.in_progress) }}
        />
        <span
          className={cn("absolute inset-y-0 left-0", solid)}
          style={{ width: width(line.earned) }}
        />
      </span>
    </li>
  );
}
