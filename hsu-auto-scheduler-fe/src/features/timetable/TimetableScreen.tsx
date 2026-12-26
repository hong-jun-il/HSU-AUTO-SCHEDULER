"use client";

import { AnimatePresence } from "framer-motion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ReactNode, useRef, useState } from "react";
import { Button, buttonClass } from "@/components/kit/Dialog";
import { CloseIcon, DownIcon, PlusIcon } from "@/components/kit/icons";
import useIsDesktop from "@/hooks/common/useIsDesktop";
import { PersonalScheduleType } from "@/types/schemas/personal_schedule.schema";
import {
  useCreditParts,
  useFreshSections,
  useHref,
  useMyTimetable,
  useProfile,
  useSemesters,
} from "../hooks";
import ProfileDialog from "../record/ProfileDialog";
import { profileLabel, useStudentStore } from "../record/record";
import CreditParts from "./components/CreditParts";
import FindPanel from "./components/FindPanel";
import FindSheet, { half } from "./components/FindSheet";
import PersonalDialog from "./components/PersonalDialog";
import PickDialog from "./components/PickDialog";
import UntimedRow from "./components/UntimedRow";
import WeekGrid from "./components/WeekGrid";
import {
  Block,
  blocksOf,
  creditsOf,
  personalBlocks,
  Section,
  semesterName,
} from "./lectures";

/** 내 시간표. 데스크톱은 시간표와 강의 찾기를 나란히, 휴대폰은 강의 찾기를 아래 시트로 둔다. */
export default function TimetableScreen({ semester }: { semester: string }) {
  const desktop = useIsDesktop();
  const href = useHref();
  const { sections, personals } = useMyTimetable(semester);
  const profile = useProfile(semester);
  const record = useStudentStore((state) => state.record);
  useFreshSections(semester);
  const parts = useCreditParts(semester, sections);

  const [finding, setFinding] = useState(desktop);
  const [sheet, setSheet] = useState(0);
  const [previews, setPreviews] = useState<Block[]>([]);
  const [picked, setPicked] = useState<Section | null>(null);
  const [editing, setEditing] = useState<PersonalScheduleType | "new" | null>(
    null,
  );
  const [choosing, setChoosing] = useState(false);
  const findButton = useRef<HTMLButtonElement>(null);

  const openFinder = () => {
    setSheet(half());
    setFinding(true);
  };
  const closeFinder = () => {
    setFinding(false);
    setPreviews([]);
    findButton.current?.focus();
  };

  const blocks = [
    ...sections.flatMap((section, i) =>
      blocksOf(section, i, () => setPicked(section)),
    ),
    ...personals.flatMap((personal) =>
      personalBlocks(personal, () => setEditing(personal)),
    ),
  ];
  const untimed = sections.filter(
    (section) => section.offline_schedules.length === 0,
  );
  const sheetOpen = finding && !desktop;

  const finder = (
    <FindPanel
      key={semester}
      semester={semester}
      profile={profile}
      onPreview={setPreviews}
      onRaise={() => !desktop && sheet < half() && setSheet(half())}
    />
  );

  return (
    <div className="flex h-full flex-col gap-[12px] lg:gap-[18px]">
      <header className="flex flex-none flex-wrap items-center gap-x-[16px] gap-y-[8px] px-[16px] pt-[10px] lg:flex-nowrap lg:px-0 lg:pt-0">
        <SemesterMenu semester={semester} />
        {sections.length > 0 && (
          <span className="text-muted flex-none text-[15px] font-semibold tabular-nums">
            {creditsOf(sections)}학점
          </span>
        )}
        {parts.length > 0 && (
          <span className="text-muted flex flex-wrap gap-x-[12px] gap-y-[2px] text-[14px] font-medium tabular-nums max-lg:w-full lg:flex-none lg:flex-nowrap">
            <CreditParts parts={parts} />
          </span>
        )}
        <span className="scrollbar-hidden -mx-[16px] flex gap-[8px] overflow-x-auto px-[16px] max-lg:w-[calc(100%+32px)] lg:mx-0 lg:ml-auto lg:min-w-0 lg:overflow-visible lg:px-0">
          {record && profile && profile.tracks.length > 0 ? (
            <span className="text-muted flex-none text-[14px] leading-[40px] font-semibold whitespace-nowrap lg:min-w-0 lg:flex-initial lg:truncate">
              {profileLabel(profile)}
            </span>
          ) : (
            <Button
              tone="line"
              size="sm"
              className="lg:min-w-0 lg:shrink"
              onClick={() => setChoosing(true)}
            >
              <span className="truncate">
                {profile && profile.tracks.length > 0
                  ? profileLabel(profile)
                  : "학년·트랙 고르기"}
              </span>
            </Button>
          )}
          <Link
            href={href(record ? "/record" : "/record/import")}
            className={buttonClass("line", "sm")}
          >
            {record ? "이수내역" : "이수내역 불러오기"}
          </Link>
          {desktop && !finding && (
            <Button
              tone="line"
              size="sm"
              onClick={() => setFinding(true)}
              ref={findButton}
            >
              강의 찾기
            </Button>
          )}
          {desktop && (
            <Link
              href={href("/timetable/recommend")}
              className={buttonClass("primary", "sm")}
            >
              시간표 추천
            </Link>
          )}
        </span>
      </header>

      <main className="flex min-h-0 flex-1 gap-[16px]">
        <section
          className="flex min-w-0 flex-[1.25] flex-col overflow-y-auto overscroll-contain bg-white px-[12px] pt-[4px] transition-[padding] duration-300 lg:rounded-[20px] lg:py-[14px] lg:pr-[16px] lg:pl-[8px]"
          style={{
            paddingBottom: desktop ? undefined : sheetOpen ? sheet + 12 : 100,
          }}
        >
          <WeekGrid
            blocks={blocks}
            previews={previews}
            rowH={desktop ? 80 : 54}
            fit={
              desktop
                ? `calc(100dvh - ${OUTSIDE + untimed.length * 52}px)`
                : sheetOpen
                  ? `calc(100dvh - ${sheet + (parts.length > 0 ? 180 : 150)}px)`
                  : undefined
            }
            compact={sheetOpen}
          />
          {!sheetOpen && (
            <>
              {sections.map((section, i) =>
                untimed.includes(section) ? (
                  <UntimedRow
                    key={section.id}
                    section={section}
                    tone={i}
                    onClick={() => setPicked(section)}
                  />
                ) : null,
              )}
              <button
                type="button"
                onClick={() => setEditing("new")}
                className="press text-muted hover:bg-surface mt-[8px] flex h-[44px] flex-none items-center justify-center gap-[6px] rounded-[12px] text-[14px] font-bold lg:ml-[34px]"
              >
                <PlusIcon size={16} />내 일정
              </button>
            </>
          )}
        </section>

        {finding && desktop && (
          <aside
            aria-label="강의 찾기"
            className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-[20px] bg-white pt-[14px]"
          >
            <div className="flex flex-none items-center pr-[8px] pb-[8px] pl-[16px]">
              <h2 className="text-[17px] font-extrabold tracking-[-0.02em]">
                강의 찾기
              </h2>
              <button
                type="button"
                aria-label="강의 찾기 닫기"
                onClick={closeFinder}
                className="text-muted hover:bg-surface ml-auto flex size-[40px] flex-none items-center justify-center rounded-full"
              >
                <CloseIcon size={20} />
              </button>
            </div>
            {finder}
          </aside>
        )}
      </main>

      {!desktop && (
        <>
          {!finding && (
            <div className="border-surface-2 fixed inset-x-0 bottom-0 z-20 flex gap-[8px] border-t bg-white px-[16px] pt-[10px] pb-[max(16px,env(safe-area-inset-bottom))]">
              <Button
                tone="soft"
                size="lg"
                className="flex-1"
                onClick={openFinder}
                ref={findButton}
              >
                강의 찾기
              </Button>
              <Link
                href={href("/timetable/recommend")}
                className={buttonClass("primary", "lg", "flex-1")}
              >
                시간표 추천
              </Link>
            </div>
          )}
          <AnimatePresence>
            {finding && (
              <FindSheet
                key="find"
                height={sheet || LOW_FALLBACK}
                onHeight={setSheet}
                onClose={closeFinder}
              >
                {finder}
              </FindSheet>
            )}
          </AnimatePresence>
        </>
      )}

      {picked && (
        <PickDialog
          key={picked.id}
          semester={semester}
          section={picked}
          profile={profile}
          onClose={() => setPicked(null)}
        />
      )}
      {editing && (
        <PersonalDialog
          semester={semester}
          personal={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
      {choosing && (
        <ProfileDialog semester={semester} onClose={() => setChoosing(false)} />
      )}
    </div>
  );
}

/** 데스크톱에서 표 바깥에 있는 것들의 높이(px): 위아래 여백, 머리, 카드의 여백, 요일 줄, 내 일정 단추 */
const OUTSIDE = 232;

/** 넓은 화면에서 열어 둔 채 창을 좁혔을 때의 시트 높이 */
const LOW_FALLBACK = 360;

function SemesterMenu({ semester }: { semester: string }): ReactNode {
  const { data } = useSemesters();
  const router = useRouter();
  const known = data?.some((item) => item.id === semester);
  return (
    <span className="relative inline-flex min-h-[44px] items-center gap-[6px]">
      <h1 className="text-[22px] font-extrabold tracking-[-0.03em] whitespace-nowrap lg:text-[26px]">
        {semesterName(semester)}
      </h1>
      <DownIcon size={18} />
      <select
        aria-label="학기"
        value={semester}
        onChange={(event) =>
          router.replace(
            `/timetable?semester=${encodeURIComponent(event.target.value)}`,
          )
        }
        className="absolute inset-0 cursor-pointer text-[16px] opacity-0"
      >
        {!known && <option value={semester}>{semesterName(semester)}</option>}
        {data?.map((item) => (
          <option key={item.id} value={item.id}>
            {semesterName(item.id)}
          </option>
        ))}
      </select>
    </span>
  );
}
