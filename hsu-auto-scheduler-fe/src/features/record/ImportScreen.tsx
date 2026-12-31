"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { Box } from "@/components/kit/controls";
import { Button, buttonClass, ConfirmDialog } from "@/components/kit/Dialog";
import { BackIcon } from "@/components/kit/icons";
import { toast } from "@/components/kit/toast";
import { useTimetableStore } from "@/store/timetable/timetableStore";
import { SavedTimetable } from "../account/merge";
import { keepLocal, pull, signIn } from "../account/sync";
import { cn } from "@/utils/cn";
import { api } from "../api";
import { lecturesQuery, saveSections, useHref } from "../hooks";
import { useOptions } from "../recommend/options";
import { Section, semesterName } from "../timetable/lectures";
import { findEnrolled } from "./enrolled";
import { hangulToKeys } from "./hangul";
import { StudentRecord, useStudentStore } from "./record";

const FIELD =
  "bg-surface h-[56px] w-full rounded-[14px] px-[16px] text-[17px] font-semibold text-ink";

/** 무엇에 동의하는지. 저장하는 것이나 기간을 바꾸면 여기도 고친다 (서버: student.entity, session-store) */
const CONSENT = [
  ["수집 항목", "이름, 학번, 학적, 수강 내역, 성적, 시간표"],
  [
    "이용 목적",
    "시간표 추천과 저장, 졸업요건 계산, 강의마다 담은 사람 수 표시",
  ],
  [
    "보유기간",
    "이름·수강 내역: 로그아웃할 때까지\n(7일 동안 쓰지 않으면 삭제)\n학번·학적·시간표: 내 정보를 지울 때까지",
  ],
  ["저장하지 않음", "비밀번호, 성적"],
];

/** 신청한 강의와, 그것으로 바꾸면 시간표에서 빠질 강의의 수 */
type Enrolment = {
  semester: string;
  sections: Section[];
  missing: string[];
  lost: number;
};

/** 종정시 계정으로 이수내역을 한 번 불러온다. 비밀번호는 불러오고 나면 화면에서도 지운다. 실패하면 고쳐 쓸 수 있게 둔다. */
export default function ImportScreen() {
  const router = useRouter();
  const href = useHref();
  const record = useStudentStore((state) => state.record);
  const [id, setId] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [asking, setAsking] = useState<Enrolment | null>(null);
  /** 저장해 둔 시간표가 이 기기의 것과 다른 학기들. 고르고 나면 next로 간다 */
  const [conflict, setConflict] = useState<{
    saved: SavedTimetable[];
    next: () => void;
  } | null>(null);
  const queryClient = useQueryClient();
  const from = href(record ? "/record" : "/timetable");

  const finish = (message: string) => {
    toast(message);
    // 막 불러온 뒤에는 이수내역 화면이 닫기 대신 "시간표 짜기" 단추를 보여준다
    const to = href("/record");
    router.replace(`${to}${to.includes("?") ? "&" : "?"}imported=1`);
  };
  const fill = ({ semester, sections, missing }: Enrolment) => {
    saveSections(semester, sections);
    // 추천받아 담은 강의가 아니라 정말 듣는 강의다. 다시 추천받을 때도 꼭 넣을 과목으로 둔다
    useOptions.getState().setApplied(semester, []);
    finish(
      `${semesterName(semester)} 시간표에 듣는 강의 ${sections.length}개를 담았어요.` +
        (missing.length > 0 ? ` 찾지 못한 강의: ${missing.join(", ")}` : ""),
    );
  };
  /** 신청한 강의를 그 학기 시간표에 넣는다. 담아 둔 다른 강의가 빠질 때만 먼저 묻는다 */
  const syncTimetable = async ({ enrolled }: StudentRecord) => {
    if (!enrolled) return finish("이수내역을 불러왔어요");
    const { semester } = enrolled;
    // 강의 목록을 못 받아도 이수내역은 이미 불러왔다
    const lectures = await queryClient
      .fetchQuery(lecturesQuery(semester, null))
      .catch(() => []);
    const found = findEnrolled(enrolled, lectures);
    if (found.sections.length === 0)
      return finish(
        `이수내역을 불러왔어요. ${semesterName(semester)} 강의를 찾지 못해 시간표는 그대로예요.`,
      );
    const ids = new Set(found.sections.map((section) => section.id));
    const now = useTimetableStore.getState().selectedCourses[semester] ?? [];
    const lost = now.filter((section) => !ids.has(section.id)).length;
    const enrolment = { semester, ...found, lost };
    if (lost > 0) setAsking(enrolment);
    else fill(enrolment);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    const typed = hangulToKeys(password);
    setPassword(typed);
    try {
      const result = await api.importRecord(id, typed);
      const saved = await signIn(queryClient, result);
      setPassword("");
      const next = () => syncTimetable(result.record);
      if (saved.length > 0) setConflict({ saved, next });
      else await next();
    } catch (e) {
      setPending(false);
      setError(e instanceof Error ? e.message : "불러오지 못했어요.");
    }
  };

  return (
    <div className="app text-ink flex h-dvh overflow-y-auto bg-white leading-[1.2]">
      <main className="flex min-w-0 flex-1 flex-col px-[24px] pt-[6px] pb-[28px] lg:py-[36px]">
        <Link
          href={from}
          aria-label="뒤로"
          className="-ml-[14px] flex size-[44px] flex-none items-center justify-center lg:hidden"
        >
          <BackIcon size={22} />
        </Link>
        <form
          onSubmit={submit}
          className="mx-auto flex w-full max-w-[440px] flex-col gap-[20px] pt-[16px] lg:my-auto lg:pt-0"
        >
          <h1 className="pb-[8px] text-[28px] leading-[1.32] font-extrabold tracking-[-0.03em] break-keep lg:text-[36px]">
            종정시 계정으로
            <br />
            이수내역을 불러와요
          </h1>
          <label className="text-muted flex flex-col gap-[8px] text-[14px] font-semibold">
            아이디 (학번)
            <input
              required
              name="id"
              inputMode="numeric"
              autoComplete="username"
              value={id}
              maxLength={10}
              onChange={(event) => setId(event.target.value.replace(/\D/g, ""))}
              className={FIELD}
            />
          </label>
          <div className="flex flex-col gap-[8px]">
            <label
              htmlFor="password"
              className="text-muted text-[14px] font-semibold"
            >
              비밀번호
            </label>
            <span className="relative">
              <input
                required
                id="password"
                type={visible ? "text" : "password"}
                autoComplete="off"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                // 칸에 들어서자마자 치면 입력기가 영문으로 바뀌기 전이라 한글이 들어온다.
                // 치는 도중에 바꾸면 한글 조합이 깨지므로 칸을 벗어날 때와 보낼 때 바꾼다
                onBlur={() => setPassword(hangulToKeys)}
                className={cn(FIELD, "pr-[70px]")}
              />
              <button
                type="button"
                aria-pressed={visible}
                onClick={() => setVisible(!visible)}
                className="text-muted absolute top-[6px] right-[6px] h-[44px] px-[12px] text-[14px] font-semibold"
              >
                {visible ? "숨기기" : "보기"}
              </button>
            </span>
          </div>
          <dl className="bg-surface flex flex-col gap-[10px] rounded-[14px] p-[16px] text-[13.5px] leading-[1.45]">
            {CONSENT.map(([label, value]) => (
              <div key={label} className="flex gap-[12px]">
                <dt className="text-muted w-[76px] flex-none font-medium">
                  {label}
                </dt>
                <dd className="font-semibold break-keep whitespace-pre-line">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          <button
            type="button"
            role="checkbox"
            aria-checked={agreed}
            onClick={() => setAgreed(!agreed)}
            className={cn(
              "press flex min-h-[56px] items-center gap-[12px] rounded-[14px] border-2 px-[16px] text-left text-[15px] font-bold break-keep",
              agreed
                ? "border-primary bg-primary-soft"
                : "border-line-strong bg-white",
            )}
          >
            <Box on={agreed} />
            (필수) 성적·이수내역 수집·이용 동의
          </button>
          {error && (
            <p
              role="alert"
              className="text-danger text-[14.5px] leading-[1.4] font-semibold break-keep"
            >
              {error}
            </p>
          )}
          <div className="flex flex-col gap-[10px] pt-[8px]">
            <Button
              type="submit"
              disabled={!agreed || id.length < 5 || !password || pending}
              size="lg"
            >
              {pending ? "불러오고 있어요" : "이수내역 불러오기"}
            </Button>
            <Link href={from} className={buttonClass("quiet", "lg")}>
              취소
            </Link>
          </div>
        </form>
      </main>
      <div className="hidden min-w-0 flex-[1.1] lg:block">
        <Road />
      </div>
      {conflict && (
        <ConfirmDialog
          title="저장해 둔 시간표로 바꿀까요?"
          body={`${conflict.saved.map((item) => semesterName(item.semester_id)).join(", ")} 시간표가 이 기기에 담은 것과 달라요. 그대로 두면 저장해 둔 것은 지워져요.`}
          confirmLabel="바꾸기"
          cancelLabel="그대로 두기"
          onConfirm={async () => {
            setConflict(null);
            await Promise.allSettled(
              conflict.saved.map((item) => pull(queryClient, item)),
            );
            conflict.next();
          }}
          onClose={() => {
            setConflict(null);
            keepLocal(conflict.saved);
            conflict.next();
          }}
        />
      )}
      {asking && (
        <ConfirmDialog
          title={`${semesterName(asking.semester)} 시간표를 듣는 강의로 바꿀까요?`}
          body={`담아 둔 강의 ${asking.lost}개가 빠져요.`}
          confirmLabel="바꾸기"
          cancelLabel="그대로 두기"
          onConfirm={() => fill(asking)}
          onClose={() => finish("이수내역을 불러왔어요")}
        />
      )}
    </div>
  );
}

/** 지나온 길과 남은 길 */
function Road() {
  const passed = [
    [86, 750],
    [214, 682],
    [350, 672],
  ];
  return (
    <svg
      width="100%"
      height="100%"
      viewBox="0 0 720 900"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      className="block"
    >
      <rect width="720" height="900" fill="#e4eefc" />
      <path
        d="M0 700C140 640 260 690 400 665S620 610 720 650V900H0z"
        fill="#d6e5fa"
      />
      <path
        d="M0 800c160-50 280-10 420-30s210-50 300-20v150H0z"
        fill="#c8dbf6"
      />
      <path
        d="M70 760C180 690 260 660 350 672S470 690 520 640 600 540 650 480"
        fill="none"
        stroke="#fff"
        strokeWidth="34"
        strokeLinecap="round"
      />
      <path
        d="M70 760C180 690 260 660 350 672"
        fill="none"
        stroke="#3a74d0"
        strokeWidth="34"
        strokeLinecap="round"
      />
      <path
        d="M70 760C180 690 260 660 350 672"
        fill="none"
        stroke="#a9c3e6"
        strokeWidth="3"
        strokeDasharray="11 11"
      />
      {passed.map(([x, y]) => (
        <g key={x}>
          <circle cx={x} cy={y} r="13" fill="#2a5bab" />
          <path
            d={`M${x - 5} ${y + 0.5}l3.6 3.6 7-7.4`}
            fill="none"
            stroke="#fff"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      ))}
      <circle
        cx="470"
        cy="676"
        r="12"
        fill="#fff"
        stroke="#9dbcec"
        strokeWidth="4"
      />
      <circle
        cx="552"
        cy="604"
        r="12"
        fill="#fff"
        stroke="#9dbcec"
        strokeWidth="4"
      />
      <path
        d="M650 480v-92"
        stroke="#2a5bab"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <path d="M653 390l54 22-54 22z" fill="#ffb84d" />
    </svg>
  );
}
