"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ReactNode, useEffect, useRef, useState } from "react";
import { Button, buttonClass } from "@/components/kit/Dialog";
import PageHead from "@/components/kit/PageHead";
import Spinner from "@/components/kit/Spinner";
import { toast } from "@/components/kit/toast";
import { api, RecommendResult } from "../api";
import { useHref, useMajors, useMyTimetable, useProfile } from "../hooks";
import ProfileDialog from "../record/ProfileDialog";
import { profileLabel, useStudentStore } from "../record/record";
import { semesterName, Section } from "../timetable/lectures";
import { buildRequest, useOptions } from "./options";
import OptionsView, { Must } from "./OptionsView";
import ResultView from "./ResultView";

type Step =
  | { name: "options" }
  | { name: "finding" }
  | { name: "failed"; message: string }
  | { name: "done"; result: RecommendResult };

/** 조건 고르기 → 찾는 중 → 결과 */
export default function RecommendScreen({ semester }: { semester: string }) {
  const router = useRouter();
  const href = useHref();
  const profile = useProfile(semester);
  const record = useStudentStore((state) => state.record);
  const { sections, personals, setSections } = useMyTimetable(semester);
  const majors = useMajors(semester);
  const options = useOptions();
  const [step, setStep] = useState<Step>({ name: "options" });
  // 추천받아 담은 강의는 다시 추천받을 때 바뀌어도 되므로 꺼 둔다
  const firstMust: Must = { off: options.applied[semester] ?? [], added: [] };
  const [must, setMust] = useState(firstMust);
  const [choosing, setChoosing] = useState(false);
  const running = useRef<AbortController | null>(null);
  useEffect(() => () => running.current?.abort(), []);

  const hasTrack = Boolean(profile && profile.tracks.length > 0);

  const find = async () => {
    if (!profile || profile.tracks.length === 0) {
      setChoosing(true);
      return;
    }
    const abort = new AbortController();
    running.current = abort;
    setStep({ name: "finding" });
    try {
      const list = majors.data ?? (await api.majors(semester));
      const result = await api.recommend(
        buildRequest({
          semester,
          options,
          profile,
          record,
          majors: list,
          personals,
          mustIds: sections
            .filter((section) => !must.off.includes(section.id))
            .map((section) => section.id),
          mustCodes: must.added.map((course) => course.code),
        }),
        abort.signal,
      );
      if (abort.signal.aborted) return;
      setStep(
        result.solutions.length > 0
          ? { name: "done", result }
          : { name: "failed", message: whyEmpty(result) },
      );
    } catch (error) {
      if (abort.signal.aborted) return;
      setStep({
        name: "failed",
        message:
          error instanceof Error
            ? error.message
            : "불러오지 못했어요. 잠시 뒤에 해 주세요.",
      });
    }
  };
  const back = () => {
    running.current?.abort();
    setStep({ name: "options" });
  };
  const take = (next: Section[]) => {
    setSections(next);
    const chosen = new Set(
      sections
        .filter((section) => !must.off.includes(section.id))
        .map((section) => section.id),
    );
    options.setApplied(
      semester,
      next.map((section) => section.id).filter((id) => !chosen.has(id)),
    );
    toast("시간표에 담았어요");
    router.push(href("/timetable"));
  };

  const termName = profile
    ? `${profile.grade}학년 ${semester.split("-")[1]}학기`
    : semesterName(semester);

  // 이수내역을 불러왔으면 학년과 트랙이 거기서 정해진다
  const who = !record && (
    <>
      <Button tone="line" size="sm" onClick={() => setChoosing(true)}>
        {profile && hasTrack ? profileLabel(profile) : "학년·트랙 고르기"}
      </Button>
      <Link href={href("/record/import")} className={buttonClass("soft", "sm")}>
        이수내역 불러오기
      </Link>
    </>
  );

  return (
    <div className="flex min-h-full flex-col lg:gap-[18px]">
      <PageHead
        title={
          step.name === "options"
            ? `${termName} 시간표를 어떻게 짜볼까요?`
            : `${termName} 추천 시간표`
        }
        short={step.name === "options" ? "시간표 추천" : "추천 시간표"}
        closeHref={href("/timetable")}
        right={
          step.name === "options" ? (
            <>
              <span className="hidden gap-[8px] lg:flex">{who}</span>
              <Button
                tone="line"
                size="sm"
                onClick={() => {
                  options.reset();
                  setMust(firstMust);
                }}
              >
                초기화
              </Button>
            </>
          ) : step.name === "done" ? (
            <Button tone="line" size="sm" onClick={back}>
              조건 바꾸기
            </Button>
          ) : undefined
        }
      />
      {step.name === "options" && (
        <>
          {who && (
            <div className="scrollbar-hidden flex flex-none gap-[8px] overflow-x-auto bg-white px-[20px] pb-[8px] lg:hidden">
              {who}
            </div>
          )}
          <OptionsView
            semester={semester}
            profile={hasTrack ? profile : null}
            record={record}
            must={must}
            onMust={setMust}
            onSubmit={find}
          />
        </>
      )}
      {step.name === "finding" && (
        <Center>
          <Spinner />
          <p
            role="status"
            className="text-[22px] font-extrabold tracking-[-0.03em]"
          >
            시간표를 찾고 있어요
          </p>
          <Button tone="quiet" onClick={back}>
            취소
          </Button>
        </Center>
      )}
      {step.name === "failed" && (
        <Center>
          <p
            role="alert"
            className="max-w-[420px] text-[20px] leading-[1.45] font-extrabold tracking-[-0.02em] break-keep"
          >
            {step.message}
          </p>
          <Button onClick={back}>조건 바꾸기</Button>
        </Center>
      )}
      {step.name === "done" && (
        <ResultView
          semester={semester}
          solutions={step.result.solutions}
          personals={personals}
          current={sections}
          onTake={take}
        />
      )}
      {choosing && (
        <ProfileDialog semester={semester} onClose={() => setChoosing(false)} />
      )}
    </div>
  );
}

function Center({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-[22px] bg-white px-[24px] py-[64px] text-center lg:min-h-[560px] lg:flex-none lg:rounded-[20px]">
      {children}
    </div>
  );
}

/** 추천이 하나도 없을 때, 무엇을 바꾸면 되는지 알려 준다 */
export function whyEmpty({ reason, names }: RecommendResult): string {
  const list = names.join(", ");
  switch (reason) {
    case "MUST_UNAVAILABLE":
      return `지금 조건으로는 넣을 수 없는 과목이 있어요: ${list}`;
    case "MUST_OVER_CREDIT":
      return "꼭 넣을 과목이 최대 학점보다 많아요";
    case "MUST_CONFLICT":
      return "꼭 넣을 과목끼리 시간이 겹치거나 하루 최대 강의를 넘어요";
    default:
      return "조건에 맞는 강의가 없어요";
  }
}
