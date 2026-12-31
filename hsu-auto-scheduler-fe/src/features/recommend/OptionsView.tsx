"use client";

import { ReactNode, useState } from "react";
import { Box, Stepper, Switch } from "@/components/kit/controls";
import { Button } from "@/components/kit/Dialog";
import { CloseIcon } from "@/components/kit/icons";
import { cn } from "@/utils/cn";
import { useMajors, useMyTimetable } from "../hooks";
import { Profile, StudentRecord } from "../record/record";
import { Course, courseMeta, findMajors, Section } from "../timetable/lectures";
import AddCourseDialog from "./AddCourseDialog";
import BlockedGrid from "./BlockedGrid";
import { manualLines, maxCreditOf, useOptions } from "./options";

/** 꼭 넣을 과목: 시간표의 분반 가운데 고른 것과, 이름으로 더한 과목 */
export type Must = { off: string[]; added: Course[] };

const DOTS = {
  track1: "bg-req-track1",
  track2: "bg-req-track2",
  general: "bg-req-general",
};

/** 추천 조건을 고르는 화면 */
export default function OptionsView({
  semester,
  profile,
  record,
  must,
  onMust,
  onSubmit,
}: {
  semester: string;
  profile: Profile | null;
  record: StudentRecord | null;
  must: Must;
  onMust: (must: Must) => void;
  onSubmit: () => void;
}) {
  const options = useOptions();
  const { sections } = useMyTimetable(semester);
  const majors = useMajors(semester);
  const [adding, setAdding] = useState(false);
  const maxCredit = maxCreditOf(options, record, semester);
  const manual = !record || !options.fromRecord;
  const lines = profile && manual ? manualLines(profile) : [];

  const toggle = (section: Section) =>
    onMust({
      ...must,
      off: must.off.includes(section.id)
        ? must.off.filter((id) => id !== section.id)
        : [...must.off, section.id],
    });

  return (
    <>
      <div className="flex flex-1 flex-col gap-[8px] lg:flex-none lg:flex-row lg:items-start lg:gap-[16px]">
        <section className="bg-white px-[20px] pt-[8px] pb-[12px] lg:w-[420px] lg:flex-none lg:rounded-[20px] lg:px-[24px] lg:pt-[22px]">
          <Heading first>최대 학점</Heading>
          <Stepper
            label="최대 학점"
            value={maxCredit}
            unit="학점"
            min={3}
            max={24}
            onChange={(value) => options.set({ maxCredit: value })}
          />
          <Heading>하루 최대 강의</Heading>
          <Stepper
            label="하루 최대 강의"
            value={options.daily}
            unit="개"
            min={1}
            max={6}
            onChange={(daily) => options.set({ daily })}
          />
          {lines.length > 0 && (
            <>
              <Heading>채울 학점</Heading>
              <ul className="-mt-[6px]">
                {lines.map((line) => (
                  <li
                    key={line.key}
                    className="border-surface-2 flex min-h-[56px] items-center justify-between gap-[12px] border-t first:border-t-0"
                  >
                    <span className="flex min-w-0 items-center gap-[8px] text-[14.5px] leading-[1.3] font-bold break-keep">
                      <span
                        aria-hidden="true"
                        className={cn(
                          "size-[11px] flex-none rounded-[4px]",
                          DOTS[line.color],
                        )}
                      />
                      {line.name}
                    </span>
                    <Stepper
                      small
                      label={line.name}
                      value={options.credits[line.key] ?? line.initial}
                      unit=""
                      min={0}
                      max={21}
                      step={3}
                      onChange={(value) =>
                        options.set({
                          credits: { ...options.credits, [line.key]: value },
                        })
                      }
                    />
                  </li>
                ))}
              </ul>
            </>
          )}
          <Heading>꼭 넣을 과목</Heading>
          <div className="-mt-[6px] flex flex-col">
            {sections.map((section) => {
              const on = !must.off.includes(section.id);
              return (
                <button
                  key={section.id}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() => toggle(section)}
                  className="flex min-h-[54px] w-full items-center gap-[12px] py-[6px] text-left"
                >
                  <Box on={on} />
                  <CourseText
                    name={`${section.name} ${section.section}`}
                    meta={`${section.credit}학점 · ${section.code}`}
                  />
                </button>
              );
            })}
            {must.added.map((course) => (
              <div
                key={course.code}
                className="flex min-h-[54px] items-center gap-[12px] py-[6px]"
              >
                <Box on />
                <CourseText name={course.name} meta={courseMeta(course)} />
                <button
                  type="button"
                  aria-label={`${course.name} 빼기`}
                  onClick={() =>
                    onMust({
                      ...must,
                      added: must.added.filter((item) => item !== course),
                    })
                  }
                  className="text-muted -mr-[10px] flex size-[44px] flex-none items-center justify-center"
                >
                  <CloseIcon size={18} />
                </button>
              </div>
            ))}
            <Button
              tone="line"
              className="mt-[6px] w-full"
              onClick={() => setAdding(true)}
            >
              + 과목 추가
            </Button>
          </div>
          <Heading>포함할 강의</Heading>
          <div className="-mt-[6px]">
            {record && (
              <Switch
                label="졸업요건에 부족한 과목으로 채우기"
                on={options.fromRecord}
                onChange={(fromRecord) => options.set({ fromRecord })}
              />
            )}
            <Switch
              label="온라인 강의"
              on={options.online}
              onChange={(online) => options.set({ online })}
            />
          </div>
        </section>
        {/* 휴대폰에서는 감싼 상자를 없애, 단추가 화면 전체를 기준으로 아래에 붙게 한다 */}
        <div className="contents min-w-0 flex-1 flex-col gap-[16px] lg:flex">
          <section className="bg-white px-[20px] pt-[22px] pb-[28px] lg:rounded-[20px] lg:px-[24px] lg:pb-[24px]">
            <Heading first>빼고 싶은 요일·시간</Heading>
            <BlockedGrid
              value={options.blocked}
              onChange={options.setBlocked}
            />
          </section>
          <div className="border-surface-2 sticky bottom-0 z-10 mt-auto border-t bg-white px-[16px] pt-[10px] pb-[max(16px,env(safe-area-inset-bottom))] lg:static lg:mt-0 lg:flex lg:justify-end lg:border-0 lg:bg-transparent lg:p-0">
            <Button size="lg" className="w-full lg:w-auto" onClick={onSubmit}>
              시간표 추천받기
            </Button>
          </div>
        </div>
      </div>
      {adding && (
        <AddCourseDialog
          semester={semester}
          major={
            findMajors(majors.data ?? [], profile?.tracks ?? [])[0]?.id ?? null
          }
          exclude={[...sections, ...must.added].map((item) => item.code)}
          onAdd={(course) => {
            onMust({ ...must, added: [...must.added, course] });
            setAdding(false);
          }}
          onClose={() => setAdding(false)}
        />
      )}
    </>
  );
}

function Heading({
  first = false,
  children,
}: {
  first?: boolean;
  children: ReactNode;
}) {
  return (
    <h2
      className={cn(
        "pb-[12px] text-[17px] font-extrabold tracking-[-0.02em]",
        !first && "pt-[24px]",
      )}
    >
      {children}
    </h2>
  );
}

function CourseText({ name, meta }: { name: string; meta: string }) {
  return (
    <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
      <span className="text-[15px] leading-[1.25] font-bold break-keep">
        {name}
      </span>
      <span className="text-hint text-[13px] font-medium">{meta}</span>
    </span>
  );
}
