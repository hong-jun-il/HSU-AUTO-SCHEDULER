"use client";

/**
 * 시간표 조건 입력 폼 — 재구성 프로토타입 (UX 검증용)
 * - react-hook-form / API 는 아직 안 붙임. 로컬 state 로 상호작용만 보여준다.
 * - 실제 Tailwind 토큰(bg-hsu, border-border-hsu, text-xs 등)을 그대로 사용.
 * 구조: ① 기본(필수) ② 선호(자주 씀) ③ 고급(접힘) + 하단 액션바
 */

import clsx from "clsx";
import { useMemo, useState } from "react";

const WEEKDAYS = ["월", "화", "수", "목", "금", "토", "일"] as const;

type Props = {
  variant?: "panel" | "drawer" | "docked";
  onGenerate?: () => void;
};

function SectionLabel({ children, hint }: { children: string; hint?: string }) {
  return (
    <div className="mb-4 flex items-center gap-3">
      <span className="text-hsu-black-500 text-sm font-bold tracking-wide">
        {children}
      </span>
      {hint && <span className="text-xs text-gray-400">{hint}</span>}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-2">
      <span className="text-hsu-black-300 text-xs font-semibold">{label}</span>
      {children}
    </label>
  );
}

function Select({
  value,
  onChange,
  options,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  placeholder: string;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={clsx(
        "bg-light-hsu border-border-hsu h-16 w-full rounded-lg border-2 px-4 text-xs",
        "focus:border-hsu cursor-pointer outline-none transition-colors",
        value ? "text-hsu-black-500" : "text-gray-400",
      )}
    >
      <option value="">{placeholder}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value} className="text-hsu-black-500">
          {o.label}
        </option>
      ))}
    </select>
  );
}

function Stepper({
  value,
  onChange,
  min = 0,
  max = 21,
  suffix,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  suffix?: string;
}) {
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  return (
    <div className="bg-light-hsu border-border-hsu flex h-16 w-full items-center justify-between rounded-lg border-2 px-3">
      <button
        type="button"
        onClick={() => onChange(clamp(value - 1))}
        className="text-hsu flex h-10 w-10 items-center justify-center rounded-md text-md font-bold hover:bg-white"
        aria-label="감소"
      >
        −
      </button>
      <span className="text-hsu-black-500 text-sm font-bold tabular-nums">
        {value}
        {suffix && <span className="text-hsu-black-300 ml-1 text-xs font-medium">{suffix}</span>}
      </span>
      <button
        type="button"
        onClick={() => onChange(clamp(value + 1))}
        className="text-hsu flex h-10 w-10 items-center justify-center rounded-md text-md font-bold hover:bg-white"
        aria-label="증가"
      >
        +
      </button>
    </div>
  );
}

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={clsx(
        "flex items-center justify-between gap-4",
        "bg-light-hsu border-border-hsu h-16 w-full rounded-lg border-2 px-4 text-xs",
        "text-hsu-black-500 font-semibold transition-colors",
      )}
    >
      <span>{label}</span>
      <span
        className={clsx(
          "relative h-7 w-13 shrink-0 rounded-full transition-colors",
          checked ? "bg-hsu" : "bg-gray-300",
        )}
      >
        <span
          className={clsx(
            "absolute top-1 h-5 w-5 rounded-full bg-white transition-all",
            checked ? "left-7" : "left-1",
          )}
        />
      </span>
    </button>
  );
}

export default function TimetableConditionPanel({ variant = "panel", onGenerate }: Props) {
  const [major, setMajor] = useState("");
  const [grade, setGrade] = useState("");
  const [dayOrNight, setDayOrNight] = useState("");
  const [noClassDays, setNoClassDays] = useState<string[]>(["토", "일"]);
  const [maxCredit, setMaxCredit] = useState(18);
  const [lunch, setLunch] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [majorBasic, setMajorBasic] = useState(0);
  const [majorRequired, setMajorRequired] = useState(0);
  const [majorElective, setMajorElective] = useState(0);
  const [dailyLimit, setDailyLimit] = useState(3);

  const toggleDay = (d: string) =>
    setNoClassDays((prev) =>
      prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d],
    );

  const requiredFilled = Boolean(major && grade && dayOrNight);

  const activeCount = useMemo(() => {
    let n = 0;
    if (noClassDays.length) n++;
    if (maxCredit !== 18) n++;
    if (lunch) n++;
    if (majorBasic) n++;
    if (majorRequired) n++;
    if (majorElective) n++;
    if (dailyLimit !== 3) n++;
    return n;
  }, [noClassDays, maxCredit, lunch, majorBasic, majorRequired, majorElective, dailyLimit]);

  const wrapperClass = {
    // 고정 폭: 고급 설정을 펼쳐도 가로 레이아웃 쉬프트가 없도록
    panel: "border-border-hsu w-200 rounded-2xl border-2",
    drawer: "border-border-hsu w-full rounded-t-2xl border-t-2",
    docked: "h-full w-full",
  }[variant];

  return (
    <div
      className={clsx("bg-white", wrapperClass)}
      style={
        variant === "docked"
          ? undefined
          : { boxShadow: "0 2px 16px rgba(46, 92, 184, 0.10)" }
      }
    >
      <div
        className={clsx(
          "flex flex-col",
          variant === "docked" ? "h-full" : "max-h-[80dvh]",
        )}
      >
        <div className="scrollbar-hidden flex-1 space-y-9 overflow-y-auto p-7">
          {/* ① 기본 */}
          <section>
            <SectionLabel hint="필수">기본</SectionLabel>
            <div className="grid grid-cols-2 gap-4">
              <Field label="학년">
                <Select
                  value={grade}
                  onChange={setGrade}
                  placeholder="학년"
                  options={[1, 2, 3, 4].map((g) => ({ value: String(g), label: `${g}학년` }))}
                />
              </Field>
              <Field label="전공">
                <Select
                  value={major}
                  onChange={setMajor}
                  placeholder="전공을 선택하세요"
                  options={[
                    { value: "cs", label: "[HE] 컴퓨터공학부" },
                    { value: "ai", label: "[HF] AI응용학과" },
                    { value: "design", label: "[HG] 디자인학부" },
                  ]}
                />
              </Field>
              <Field label="주/야">
                <Select
                  value={dayOrNight}
                  onChange={setDayOrNight}
                  placeholder="주/야"
                  options={[
                    { value: "DAY", label: "주간" },
                    { value: "NIGHT", label: "야간" },
                  ]}
                />
              </Field>
            </div>
          </section>

          {/* ② 선호 */}
          <section>
            <SectionLabel>선호</SectionLabel>
            <div className="space-y-5">
              <div>
                <span className="text-hsu-black-300 mb-2 block text-xs font-semibold">
                  공강 요일
                </span>
                <div className="flex gap-2">
                  {WEEKDAYS.map((d) => {
                    const on = noClassDays.includes(d);
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => toggleDay(d)}
                        className={clsx(
                          "h-11 flex-1 rounded-lg border-2 text-xs font-semibold transition-colors",
                          on
                            ? "bg-hsu border-hsu text-white"
                            : "bg-light-hsu border-border-hsu text-hsu-black-300",
                        )}
                      >
                        {d}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <Field label="최대 학점">
                  <Stepper value={maxCredit} onChange={setMaxCredit} min={1} max={21} suffix="학점" />
                </Field>
                <div className="flex flex-col justify-end">
                  <Toggle checked={lunch} onChange={setLunch} label="점심시간 보장" />
                </div>
              </div>
            </div>
          </section>

          {/* ③ 고급 */}
          <section>
            <button
              type="button"
              onClick={() => setAdvancedOpen((o) => !o)}
              className="text-hsu-black-300 flex w-full items-center justify-between text-sm font-bold"
            >
              <span>고급 설정</span>
              <span className={clsx("transition-transform", advancedOpen && "rotate-180")}>⌄</span>
            </button>
            {advancedOpen && (
              <div className="mt-5 space-y-5">
                <p className="text-xs text-gray-400">
                  졸업요건에 맞춰 특정 이수구분을 최소 몇 학점 담을지 지정합니다. (로드맵에서 자동으로 채워질 값)
                </p>
                <div className="grid grid-cols-3 gap-3">
                  <Field label="전공기초 최소">
                    <Stepper value={majorBasic} onChange={setMajorBasic} suffix="학점" />
                  </Field>
                  <Field label="전공필수 최소">
                    <Stepper value={majorRequired} onChange={setMajorRequired} suffix="학점" />
                  </Field>
                  <Field label="전공선택 최소">
                    <Stepper value={majorElective} onChange={setMajorElective} suffix="학점" />
                  </Field>
                </div>
                <Field label="하루 최대 강의 수">
                  <Stepper value={dailyLimit} onChange={setDailyLimit} min={1} max={8} suffix="개" />
                </Field>
              </div>
            )}
          </section>
        </div>

        {/* 액션바 */}
        <div className="border-border-hsu-100 flex items-center gap-3 border-t p-5">
          <button
            type="button"
            className="bg-light-hsu border-border-hsu text-hsu-black-500 h-16 rounded-lg border-2 px-5 text-xs font-semibold"
          >
            초기화
          </button>
          <button
            type="button"
            disabled={!requiredFilled}
            onClick={onGenerate}
            className={clsx(
              "create-timetable-btn h-16 flex-1 rounded-lg px-5 text-xs font-bold",
              !requiredFilled && "cursor-not-allowed opacity-40",
            )}
          >
            {requiredFilled
              ? `시간표 생성${activeCount ? ` · 조건 ${activeCount}개` : ""}`
              : "기본 항목을 먼저 채워주세요"}
          </button>
        </div>
      </div>
    </div>
  );
}
