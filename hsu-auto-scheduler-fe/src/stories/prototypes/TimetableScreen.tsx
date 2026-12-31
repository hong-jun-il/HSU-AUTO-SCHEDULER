"use client";

/**
 * 전체 화면 조합 프로토타입 (합의된 배치안).
 * - 헤더: 로드맵|시간표 nav · 학기 선택 · 시간표 전체 초기화
 * - 조건 "시간표 자동 생성" → 인라인 결과 모드(그리드 위 결과 네비 밴드, 📅/📊, 이 조합 선택/조건 수정)
 * - 그리드 아래 온라인 과목 strip
 * - 우측 조건 | 과목 탐색 | 내 일정 탭
 * 데이터/상호작용은 목업.
 */

import clsx from "clsx";
import { useState } from "react";
import TimetableConditionPanel from "./TimetableConditionPanel";
import CourseExplorer from "./CourseExplorer";
import PersonalScheduleTab, {
  type PersonalSchedule,
  type PSBlock,
} from "./PersonalScheduleTab";
import {
  COURSES,
  DAY_KOR,
  BLOCK_BG,
  PERSONAL_BG,
  INITIAL_ADDED,
  type Course,
} from "./courses.data";

const INITIAL_SCHEDULES: PersonalSchedule[] = [
  {
    id: "ps1",
    name: "알바",
    blocks: [
      { day: 0, s: 18, e: 21 },
      { day: 2, s: 18, e: 21 },
      { day: 4, s: 18, e: 21 },
    ],
  },
  { id: "ps2", name: "스터디", blocks: [{ day: 3, s: 10, e: 12 }] },
];

type SideTab = "condition" | "explore" | "schedule";

const SIDE_TABS: { key: SideTab; label: string }[] = [
  { key: "condition", label: "조건" },
  { key: "explore", label: "과목 탐색" },
  { key: "schedule", label: "내 일정" },
];

const START_HOUR = 9;
const END_HOUR = 24; // 야간 수업까지 (9~23시 표시, 24시까지)

function slotStyle(day: number, s: number, e: number): React.CSSProperties {
  return {
    gridColumn: day + 2,
    gridRow: `${s - START_HOUR + 2} / ${e - START_HOUR + 2}`,
  };
}

function blockStyle(c: Course): React.CSSProperties {
  return slotStyle(c.day, c.s, c.e);
}

function Timetable({
  added,
  hovered,
  onRemove,
  schedules,
  onRemoveSchedule,
}: {
  added: string[];
  hovered: string | null;
  onRemove: (name: string) => void;
  schedules: PersonalSchedule[];
  onRemoveSchedule: (id: string) => void;
}) {
  const hours = Array.from(
    { length: END_HOUR - START_HOUR },
    (_, i) => START_HOUR + i,
  );
  const addedCourses = COURSES.filter((c) => added.includes(c.name));
  const hoverCourse =
    hovered && !added.includes(hovered)
      ? COURSES.find((c) => c.name === hovered)
      : null;

  return (
    <div
      className="bg-timetable-cell-border grid min-w-150 gap-px"
      style={{
        gridTemplateColumns: "48px repeat(5, 1fr)",
        gridTemplateRows: `32px repeat(${hours.length}, 56px)`,
      }}
    >
      <div className="bg-white" style={{ gridColumn: 1, gridRow: 1 }} />
      {DAY_KOR.map((d, i) => (
        <div
          key={d}
          className="text-hsu-black-500 flex items-center justify-center bg-white text-xs font-bold"
          style={{ gridColumn: i + 2, gridRow: 1 }}
        >
          {d}
        </div>
      ))}
      {hours.map((h, i) => (
        <div
          key={`t-${h}`}
          className="text-xxs flex items-start justify-end bg-white pt-1 pr-2 tabular-nums text-gray-400"
          style={{ gridColumn: 1, gridRow: i + 2 }}
        >
          {h}
        </div>
      ))}
      {hours.map((h, i) =>
        DAY_KOR.map((_, d) => (
          <div
            key={`c-${h}-${d}`}
            className="bg-timetable-body-bg"
            style={{ gridColumn: d + 2, gridRow: i + 2 }}
          />
        )),
      )}

      {addedCourses.map((c) => (
        <div
          key={c.name}
          className={clsx(
            BLOCK_BG[c.color],
            "group relative z-10 m-px flex flex-col justify-start gap-1 overflow-hidden rounded-md px-2.5 py-2",
          )}
          style={blockStyle(c)}
        >
          <button
            type="button"
            onClick={() => onRemove(c.name)}
            aria-label={`${c.name} 빼기`}
            className="text-hsu-black-500 absolute top-3 right-3 text-xs leading-none opacity-0 transition-opacity group-hover:opacity-100"
          >
            ✕
          </button>
          <span className="text-hsu-black-500 pr-4 text-sm font-bold leading-tight">
            {c.name}
          </span>
          <div className="leading-snug">
            <div className="text-hsu-black-500 text-xxs">{c.prof}</div>
            <div className="text-hsu-black-300 text-xxs">{c.room}</div>
          </div>
        </div>
      ))}

      {schedules.flatMap((ps, si) =>
        ps.blocks.map((b, bi) => (
          <div
            key={`${ps.id}-${bi}`}
            className={clsx(
              PERSONAL_BG[si % PERSONAL_BG.length],
              "group relative z-10 m-px flex flex-col justify-start gap-1 overflow-hidden rounded-md px-2.5 py-2",
            )}
            style={slotStyle(b.day, b.s, b.e)}
          >
            <button
              type="button"
              onClick={() => onRemoveSchedule(ps.id)}
              aria-label={`${ps.name} 삭제`}
              className="text-hsu-black-500 absolute top-3 right-3 text-xs leading-none opacity-0 transition-opacity group-hover:opacity-100"
            >
              ✕
            </button>
            <span className="text-hsu-black-500 pr-4 text-sm font-bold leading-tight">
              {ps.name}
            </span>
            <div className="text-hsu-black-300 text-xxs leading-snug">
              {b.s}:00~{b.e}:00
            </div>
          </div>
        )),
      )}

      {hoverCourse && (
        <div
          className="bg-course-finder-courses-table-row-hover-bg z-[5] m-px flex flex-col justify-start gap-1 rounded-md px-2.5 py-2"
          style={blockStyle(hoverCourse)}
        >
          <span className="text-hsu-black-500 text-sm font-bold leading-tight">
            {hoverCourse.name}
          </span>
          <div className="leading-snug">
            <div className="text-hsu-black-500 text-xxs">{hoverCourse.prof}</div>
            <div className="text-hsu-black-300 text-xxs">{hoverCourse.room}</div>
          </div>
        </div>
      )}
    </div>
  );
}

function OnlineStrip() {
  return (
    <div className="border-border-hsu rounded-lg border bg-white">
      <div className="text-hsu-black-300 border-border-hsu-100 border-b px-4 py-2 text-xxs font-bold">
        온라인 과목 (시간표 칸 없음)
      </div>
      <div className="flex flex-wrap gap-3 p-4">
        <div className="bg-timetable-body-bg border-border-hsu-100 flex items-center gap-2 rounded-md border px-3 py-2 text-xs">
          <span className="text-hsu-black-500 font-bold">사이버특강(02)</span>
          <span className="text-hsu-black-300 text-xxs">온라인 100% · 2학점</span>
        </div>
      </div>
    </div>
  );
}

function ResultLoading() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 py-24">
      <span className="border-border-hsu border-t-hsu h-12 w-12 animate-spin rounded-full border-4" />
      <div className="text-hsu-black-500 text-sm font-bold">
        추천 시간표를 불러오는 중…
      </div>
      <div className="text-hsu-black-300 text-xs">
        조건에 맞는 조합을 계산하고 있어요
      </div>
    </div>
  );
}

function ResultEmpty({ onEdit }: { onEdit: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 py-24 text-center">
      <span className="text-3xl">🔍</span>
      <div className="text-hsu-black-500 text-md font-bold">
        추천 시간표를 찾을 수 없어요
      </div>
      <p className="text-hsu-black-300 max-w-[380px] text-xs leading-relaxed">
        조건이 너무 많이 겹치거나, 현재 개설 강의로는 조합할 수 있는 시간표가
        없습니다. 공강 요일·최대 학점·고정 과목을 줄여서 다시 시도해 보세요.
      </p>
      <button
        type="button"
        onClick={onEdit}
        className="bg-hsu mt-2 rounded-lg px-4 py-2.5 text-xs font-bold text-white"
      >
        조건 수정
      </button>
    </div>
  );
}

const TOTAL_RESULTS = 50;

export default function TimetableScreen({
  demoState,
}: {
  demoState?: "loading" | "empty";
} = {}) {
  const [tab, setTab] = useState<SideTab>("condition");
  const [added, setAdded] = useState<string[]>(INITIAL_ADDED);
  const [hovered, setHovered] = useState<string | null>(null);
  const [semester, setSemester] = useState("2026-2");
  const [mode, setMode] = useState<"edit" | "result">(
    demoState ? "result" : "edit",
  );
  const [resultStatus, setResultStatus] = useState<"loading" | "ok" | "empty">(
    demoState === "empty"
      ? "empty"
      : demoState === "loading"
        ? "loading"
        : "ok",
  );
  const [resultIdx, setResultIdx] = useState(2);
  const [resultTab, setResultTab] = useState<"timetable" | "summary">(
    "timetable",
  );
  const [schedules, setSchedules] =
    useState<PersonalSchedule[]>(INITIAL_SCHEDULES);

  const addSchedule = (name: string, blocks: PSBlock[]) =>
    setSchedules((prev) => [
      ...prev,
      { id: `ps-${Date.now()}`, name, blocks },
    ]);
  const removeSchedule = (id: string) =>
    setSchedules((prev) => prev.filter((p) => p.id !== id));

  const toggle = (name: string) =>
    setAdded((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name],
    );

  const generate = () => {
    setMode("result");
    setResultStatus("loading");
    setResultIdx(2);
    setResultTab("timetable");
    window.setTimeout(() => setResultStatus("ok"), 900);
  };

  const resetTimetable = () => {
    setAdded([]);
    setMode("edit");
  };

  return (
    <div className="bg-scheduler-main-bg flex h-[100dvh]">
      {/* 좌: 시간표 영역 */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* 상단 바 */}
        <header className="border-border-hsu-100 flex items-center justify-between border-b bg-white px-7 py-4">
          <div className="flex shrink-0 items-center gap-3">
            <span className="text-hsu text-md font-black">HSU</span>
            <span className="text-hsu-black-500 text-sm font-bold whitespace-nowrap">
              시간표
            </span>
          </div>
          <div className="flex items-center gap-3">
            <select
              value={semester}
              onChange={(e) => setSemester(e.target.value)}
              className="bg-light-hsu border-border-hsu text-hsu-black-500 focus:border-hsu h-12 cursor-pointer rounded-lg border-2 px-3 text-xs outline-none"
            >
              <option value="2026-2">2026학년도 2학기</option>
              <option value="2026-1">2026학년도 1학기</option>
              <option value="2025-2">2025학년도 2학기</option>
            </select>
            <button
              type="button"
              onClick={resetTimetable}
              className="border-border-hsu text-hsu-black-300 h-12 rounded-lg border px-3 text-xs"
            >
              시간표 초기화
            </button>
          </div>
        </header>

        {/* 시간표 + (결과 모드) */}
        <div className="scrollbar-hidden flex flex-1 flex-col gap-4 overflow-auto p-7">
          {mode === "result" && resultStatus === "loading" && <ResultLoading />}

          {mode === "result" && resultStatus === "empty" && (
            <ResultEmpty onEdit={() => setMode("edit")} />
          )}

          {(mode === "edit" ||
            (mode === "result" && resultStatus === "ok")) && (
            <>
              {mode === "result" && resultStatus === "ok" && (
                <div className="bg-light-hsu border-hsu flex flex-wrap items-center gap-3 rounded-xl border-2 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setResultIdx((i) => Math.max(0, i - 1))}
                      className="border-hsu text-hsu flex h-8 w-8 items-center justify-center rounded-md border"
                    >
                      ◀
                    </button>
                    <span className="text-hsu text-sm font-bold tabular-nums">
                      {resultIdx + 1} / {TOTAL_RESULTS}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setResultIdx((i) => Math.min(TOTAL_RESULTS - 1, i + 1))
                      }
                      className="border-hsu text-hsu flex h-8 w-8 items-center justify-center rounded-md border"
                    >
                      ▶
                    </button>
                  </div>

                  <div className="border-hsu flex overflow-hidden rounded-md border text-xs">
                    <button
                      type="button"
                      onClick={() => setResultTab("timetable")}
                      className={clsx(
                        "px-3 py-1.5 font-semibold",
                        resultTab === "timetable"
                          ? "bg-hsu text-white"
                          : "text-hsu",
                      )}
                    >
                      📅 시간표
                    </button>
                    <button
                      type="button"
                      onClick={() => setResultTab("summary")}
                      className={clsx(
                        "border-hsu border-l px-3 py-1.5 font-semibold",
                        resultTab === "summary"
                          ? "bg-hsu text-white"
                          : "text-hsu",
                      )}
                    >
                      📊 요약
                    </button>
                  </div>

                  <div className="ml-auto flex items-center gap-2">
                    <button
                      type="button"
                      className="bg-hsu rounded-md px-3 py-1.5 text-xs font-bold text-white"
                    >
                      이 조합 선택
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode("edit")}
                      className="border-hsu text-hsu rounded-md border px-3 py-1.5 text-xs font-semibold"
                    >
                      조건 수정
                    </button>
                  </div>

                  <div className="text-hsu basis-full text-xxs font-semibold">
                    ★ 추천 시간표를 보는 중입니다 — "이 조합 선택"을 눌러야 내 시간표에 적용됩니다.
                  </div>
                </div>
              )}

              {mode === "result" &&
              resultStatus === "ok" &&
              resultTab === "summary" ? (
                <div className="border-border-hsu rounded-xl border bg-white p-6">
                  <div className="text-hsu-black-500 mb-4 text-sm font-bold">
                    이 조합 요약 ({resultIdx + 1}번째)
                  </div>
                  <div className="grid grid-cols-2 gap-4 text-xs sm:grid-cols-4">
                    {[
                      ["총 학점", "15학점"],
                      ["공강일", "토 · 일"],
                      ["아침 수업", "1개 (금 9시)"],
                      ["하루 최대", "2강의"],
                    ].map(([k, v]) => (
                      <div key={k} className="bg-light-hsu rounded-lg px-4 py-3">
                        <div className="text-hsu-black-300 text-xxs">{k}</div>
                        <div className="text-hsu-black-500 mt-1 text-sm font-bold">
                          {v}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <Timetable
                  added={added}
                  hovered={hovered}
                  onRemove={(name) =>
                    setAdded((prev) => prev.filter((n) => n !== name))
                  }
                  schedules={schedules}
                  onRemoveSchedule={removeSchedule}
                />
              )}

              <OnlineStrip />
            </>
          )}
        </div>
      </div>

      {/* 우: 사이드 패널 */}
      <aside className="border-border-hsu flex w-220 shrink-0 flex-col border-l bg-white">
        <div className="border-border-hsu-100 flex shrink-0 border-b px-3">
          {SIDE_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={clsx(
                "flex-1 border-b-2 py-4 text-xs font-bold transition-colors",
                tab === t.key
                  ? "border-hsu text-hsu"
                  : "text-hsu-black-300 border-transparent",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="min-h-0 flex-1">
          {tab === "condition" && (
            <TimetableConditionPanel
              variant="docked"
              onGenerate={generate}
            />
          )}
          {tab === "explore" && (
            <CourseExplorer added={added} onToggle={toggle} onHover={setHovered} />
          )}
          {tab === "schedule" && (
            <PersonalScheduleTab
              schedules={schedules}
              onAdd={addSchedule}
              onRemove={removeSchedule}
            />
          )}
        </div>
      </aside>
    </div>
  );
}
