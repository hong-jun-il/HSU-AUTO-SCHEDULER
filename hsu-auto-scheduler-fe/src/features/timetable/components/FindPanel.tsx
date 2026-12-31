"use client";

import {
  ReactNode,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/kit/Dialog";
import { CheckIcon, CloseIcon, DownIcon } from "@/components/kit/icons";
import {
  RequirementTypeEnum,
  RequirementTypeKorMap,
} from "@/enums/requirement_type.enum";
import { WeekdayEnum, WeekdayKorMap } from "@/enums/weekday.enum";
import useProgressiveList from "@/hooks/common/useProgressiveList";
import { MajorType } from "@/types/major.type";
import { cn } from "@/utils/cn";
import openLecturePlan from "@/utils/openLecturePlan";
import {
  useLectures,
  useMajors,
  useMyTimetable,
  usePickCounts,
} from "../../hooks";
import { Profile } from "../../record/record";
import {
  Block,
  blocksOf,
  Busy,
  busyOf,
  Course,
  courseMeta,
  crossOf,
  findMajors,
  groupCourses,
  normalize,
  onDays,
  Section,
  WEEKDAYS,
} from "../lectures";
import CrossDialog from "./CrossDialog";
import SectionRows, { blockedBy } from "./SectionRows";

type Menu = "major" | "grade" | "type" | "day";
const GRADES = [1, 2, 3, 4];
/** 일요일에는 수업이 없다 */
const CLASS_DAYS = WEEKDAYS.filter((day) => day !== WeekdayEnum.SUN);

/** 펼쳤을 때 먼저 골라 둘 분반: 담은 분반, 없으면 내 과정에서 겹치지 않는 첫 분반 */
const firstPick = (
  course: Course,
  added: Section | undefined,
  busy: Busy[],
  mine: Profile["day_or_night"] | undefined,
) =>
  added ??
  course.sections.find(
    (section) => !crossOf(section, mine) && !blockedBy(section, busy),
  ) ??
  null;

/**
 * 강의 찾기의 내용: 검색, 필터, 과목 목록. 데스크톱에서는 시간표 옆 칸에, 휴대폰에서는 아래에서 올라오는 시트에 들어간다.
 * 과목을 누르면 분반이 펼쳐지고, 고른 분반은 시간표에 점선으로 미리 보인다.
 */
export default function FindPanel({
  semester,
  profile,
  onPreview,
  onRaise,
}: {
  semester: string;
  profile: Profile | null;
  onPreview: (blocks: Block[]) => void;
  /** 검색하거나 필터를 열 때. 접혀 있던 시트를 다시 올린다 */
  onRaise?: () => void;
}) {
  const majors = useMajors(semester);
  const {
    sections: mySections,
    personals,
    setSections,
  } = useMyTimetable(semester);

  const myMajors = useMemo(
    () => findMajors(majors.data ?? [], profile?.tracks ?? []),
    [majors.data, profile?.tracks],
  );
  // 고르기 전에는 내 1트랙과 내 학년으로 시작한다. null은 "전체"를 고른 것이다
  const [pickedMajor, setMajor] = useState<string | null | undefined>();
  const [pickedGrade, setGrade] = useState<number | null | undefined>();
  const major =
    pickedMajor === undefined ? (myMajors[0]?.id ?? null) : pickedMajor;
  const grade =
    pickedGrade === undefined ? (profile?.grade ?? null) : pickedGrade;
  const [type, setType] = useState<RequirementTypeEnum | null>(null);
  const [days, setDays] = useState<WeekdayEnum[]>([]);
  const [text, setText] = useState("");
  const [menu, setMenu] = useState<Menu | null>(null);
  const [open, setOpen] = useState<{ code: string; id: string | null } | null>(
    null,
  );

  /** 담기 전에 교차 수강 조건을 알리고 있는, 주야가 다른 분반 */
  const [crossing, setCrossing] = useState<Section | null>(null);

  const lectures = useLectures(semester, major);
  const picks = usePickCounts(semester);
  const courses = useMemo(
    () => groupCourses(lectures.data ?? [], major !== null),
    [lectures.data, major],
  );
  const types = useMemo(
    () => [...new Set(courses.flatMap((course) => course.types))],
    [courses],
  );
  const busy = useMemo(
    () => busyOf(mySections, personals),
    [mySections, personals],
  );

  const mine = profile?.day_or_night;
  const word = useDeferredValue(normalize(text));
  const shown = useMemo(
    () =>
      onDays(courses, days).filter(
        (course) =>
          (grade === null ||
            course.grades.includes(0) ||
            course.grades.includes(grade)) &&
          (type === null || course.types.includes(type)) &&
          (word === "" ||
            normalize(course.name).includes(word) ||
            course.code.toLowerCase().includes(word) ||
            course.sections.some((section) =>
              normalize(section.professors).includes(word),
            )),
      ),
    [courses, days, grade, type, word],
  );
  const drawn = useProgressiveList(shown, 30, 60) ?? [];

  useEffect(() => {
    if (!menu) return;
    const onKey = (event: KeyboardEvent) =>
      event.key === "Escape" && setMenu(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menu]);

  // 펼친 분반이 목록 아래로 넘치면 그 과목을 목록의 맨 위로 올린다
  const list = useRef<HTMLDivElement>(null);
  const openCode = open?.code;
  useEffect(() => {
    const box = list.current;
    const row = box?.querySelector(`[data-course="${openCode}"]`);
    if (!box || !openCode || !row) return;
    const at = row.getBoundingClientRect();
    const view = box.getBoundingClientRect();
    if (at.bottom <= view.bottom) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    box.scrollBy({
      top: at.top - view.top,
      behavior: still ? "auto" : "smooth",
    });
  }, [openCode]);

  const preview = (section: Section | null) => {
    const added = mySections.some((item) => item.id === section?.id);
    onPreview(section && !added ? blocksOf(section, 0) : []);
  };
  const toggle = (course: Course) => {
    if (open?.code === course.code) {
      setOpen(null);
      onPreview([]);
      return;
    }
    const added = mySections.find((item) => item.code === course.code);
    const pick = firstPick(course, added, busy, mine);
    setOpen({ code: course.code, id: pick?.id ?? null });
    preview(pick);
  };
  const add = (section: Section) => {
    const at = mySections.findIndex((item) => item.code === section.code);
    // 다른 분반으로 바꿀 때는 색이 바뀌지 않게 그 자리에 넣는다
    setSections(
      at < 0
        ? [...mySections, section]
        : mySections.map((item, i) => (i === at ? section : item)),
    );
    onPreview([]);
  };

  const majorName = majors.data?.find((item) => item.id === major)?.name;
  const choose = (change: () => void) => () => {
    change();
    setMenu(null);
    setOpen(null);
    onPreview([]);
  };
  // 요일은 여럿을 고를 수 있어서 메뉴를 닫지 않는다
  const toggleDay = (day: WeekdayEnum) => {
    setDays(
      CLASS_DAYS.filter((item) => days.includes(item) !== (item === day)),
    );
    setOpen(null);
    onPreview([]);
  };
  const pickMajor = (id: string | null) => {
    setMajor(id);
    // 다른 트랙에는 없는 구분일 수 있다. 전체에는 모든 구분이 있다
    if (id !== null) setType(null);
  };
  const chip = (id: Menu, label: string, clear: (() => void) | null) => (
    <Chip
      label={label}
      open={menu === id}
      onOpen={() => {
        setMenu(menu === id ? null : id);
        onRaise?.();
      }}
      onClear={clear && choose(clear)}
    />
  );

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div className="flex-none px-[16px]">
        <input
          type="search"
          aria-label="강의 검색"
          placeholder="과목명, 교수명, 과목코드"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onFocus={onRaise}
          className="bg-surface placeholder:text-hint h-[44px] w-full rounded-[12px] px-[14px] text-[16px] lg:text-[15px]"
        />
      </div>
      <div
        role="group"
        aria-label="필터"
        className="scrollbar-hidden flex flex-none gap-[6px] overflow-x-auto px-[16px] pt-[10px] pb-[8px]"
      >
        {chip(
          "major",
          majorName ?? "전체 트랙",
          major === null ? null : () => pickMajor(null),
        )}
        {chip(
          "grade",
          grade === null ? "학년" : `${grade}학년`,
          grade === null ? null : () => setGrade(null),
        )}
        {chip(
          "type",
          type === null ? "구분" : RequirementTypeKorMap[type],
          type === null ? null : () => setType(null),
        )}
        {chip(
          "day",
          days.length === 0
            ? "요일"
            : days.map((day) => WeekdayKorMap[day]).join("·"),
          days.length === 0 ? null : () => setDays([]),
        )}
      </div>
      <div
        ref={list}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-[8px] pb-[16px]"
      >
        {lectures.isPending && <Notice>강의를 불러오고 있어요</Notice>}
        {lectures.error && (
          <Notice>
            {lectures.error.message}
            <Button
              tone="soft"
              size="sm"
              className="mt-[14px]"
              onClick={() => lectures.refetch()}
            >
              다시 불러오기
            </Button>
          </Notice>
        )}
        {lectures.data && shown.length === 0 && (
          <Notice>찾는 강의가 없어요</Notice>
        )}
        {drawn.map((course) => {
          const isOpen = open?.code === course.code;
          const added = mySections.find((item) => item.code === course.code);
          // 담은 분반은 고른 요일이 아니어도 보여서 빼거나 바꿀 수 있게 한다
          const sections =
            added && !course.sections.some((item) => item.id === added.id)
              ? [added, ...course.sections]
              : course.sections;
          const pick = isOpen
            ? sections.find((section) => section.id === open.id)
            : undefined;
          return (
            <div
              key={course.code}
              data-course={course.code}
              className="border-surface-2 border-t first:border-t-0"
            >
              <CourseRow
                course={course}
                added={added?.section}
                people={course.sections.reduce(
                  (sum, section) => sum + (picks[section.id] ?? 0),
                  0,
                )}
                open={isOpen}
                onClick={() => toggle(course)}
              />
              {isOpen && (
                <div className="pb-[12px]">
                  <SectionRows
                    name={course.name}
                    sections={sections}
                    selected={open.id}
                    busy={busy}
                    mine={mine}
                    picks={picks}
                    onSelect={(section) => {
                      setOpen({ code: course.code, id: section.id });
                      preview(section);
                    }}
                  />
                  <div className="flex gap-[6px] px-[12px] pt-[8px]">
                    {pick && pick.id === added?.id ? (
                      <Button
                        tone="quiet"
                        size="sm"
                        onClick={() => {
                          setSections(
                            mySections.filter((item) => item.id !== pick.id),
                          );
                          preview(null);
                        }}
                      >
                        빼기
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        disabled={!pick}
                        onClick={() => {
                          if (!pick) return;
                          if (crossOf(pick, mine)) setCrossing(pick);
                          else add(pick);
                        }}
                      >
                        {added && pick
                          ? `${pick.section}분반으로 바꾸기`
                          : "담기"}
                      </Button>
                    )}
                    {pick?.plan_code && (
                      <Button
                        tone="quiet"
                        size="sm"
                        onClick={() => openLecturePlan(pick.plan_code!)}
                      >
                        강의계획서
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {menu && (
        <>
          <button
            type="button"
            tabIndex={-1}
            aria-label="필터 닫기"
            onClick={() => setMenu(null)}
            className="absolute inset-0 z-10"
          />
          <div className="border-line absolute top-[98px] left-[16px] z-20 flex max-h-[calc(100%-114px)] w-[min(288px,calc(100%-32px))] flex-col overflow-y-auto overscroll-contain rounded-[14px] border bg-white p-[6px] shadow-[0_12px_32px_rgb(3_46_110/0.12)]">
            {menu === "major" && (
              <MajorMenu
                majors={majors.data ?? []}
                mine={myMajors}
                value={major}
                onChange={(id) => choose(() => pickMajor(id))()}
              />
            )}
            {menu === "grade" && (
              <Options
                label="학년"
                value={grade}
                options={[
                  { value: null, label: "전체" },
                  ...GRADES.map((n) => ({ value: n, label: `${n}학년` })),
                ]}
                onChange={(value) => choose(() => setGrade(value))()}
              />
            )}
            {menu === "type" && (
              <Options
                label="구분"
                value={type}
                options={[
                  { value: null, label: "전체" },
                  ...types.map((value) => ({
                    value,
                    label: RequirementTypeKorMap[value],
                  })),
                ]}
                onChange={(value) => choose(() => setType(value))()}
              />
            )}
            {menu === "day" && <DayMenu value={days} onToggle={toggleDay} />}
          </div>
        </>
      )}
      {crossing && (
        <CrossDialog
          course={crossOf(crossing, mine)!}
          onConfirm={() => {
            add(crossing);
            setCrossing(null);
          }}
          onClose={() => setCrossing(null)}
        />
      )}
    </div>
  );
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <div className="text-muted flex flex-col items-center px-[20px] py-[64px] text-center text-[15px]">
      {children}
    </div>
  );
}

function CourseRow({
  course,
  added,
  people,
  open,
  onClick,
}: {
  course: Course;
  /** 담은 분반 */
  added: string | undefined;
  /** 이 과목을 담은 사람 수 */
  people: number;
  open: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onClick}
      className="hover:bg-surface flex min-h-[62px] w-full items-center gap-[10px] rounded-[12px] px-[12px] py-[10px] text-left transition-colors duration-200"
    >
      <span className="flex min-w-0 flex-1 flex-col gap-[4px]">
        <span className="text-[15.5px] leading-[1.25] font-bold break-keep">
          {course.name}
        </span>
        <span className="text-muted text-[13px]">
          {courseMeta(course)}
          {people > 0 && ` · ${people}명 담음`}
        </span>
      </span>
      <span
        className={cn(
          "flex flex-none items-center gap-[4px] text-[13px] font-semibold",
          added ? "text-primary-strong" : "text-muted",
        )}
      >
        {added ? `${added}분반 담음` : `분반 ${course.sections.length}개`}
        <DownIcon
          size={16}
          className={cn(
            "transition-transform duration-200",
            open && "rotate-180",
          )}
        />
      </span>
    </button>
  );
}

/** 필터 하나. 이름을 누르면 메뉴가 열리고, 고른 값이 있으면 X로 지운다 */
function Chip({
  label,
  open,
  onOpen,
  onClear,
}: {
  label: string;
  open: boolean;
  onOpen: () => void;
  /** 고른 값이 없으면 null */
  onClear: (() => void) | null;
}) {
  const name = useRef<HTMLButtonElement>(null);
  return (
    <span
      className={cn(
        "press flex h-[34px] flex-none items-stretch rounded-[10px] border-[1.5px] text-[13px] font-bold whitespace-nowrap",
        onClear
          ? "border-primary bg-primary-soft text-primary-strong"
          : "border-line-strong text-body bg-white",
      )}
    >
      <button
        ref={name}
        type="button"
        aria-expanded={open}
        onClick={onOpen}
        className={cn(
          "flex items-center gap-[4px] rounded-[8px] pl-[11px]",
          onClear ? "pr-[2px]" : "pr-[11px]",
        )}
      >
        {label}
        {!onClear && (
          <DownIcon
            size={13}
            className={cn(
              "transition-transform duration-200",
              open && "rotate-180",
            )}
          />
        )}
      </button>
      {onClear && (
        <button
          type="button"
          aria-label={`${label} 필터 지우기`}
          onClick={() => {
            onClear();
            // X는 사라지므로 키보드 초점을 이름으로 옮긴다
            name.current?.focus();
          }}
          className="flex w-[30px] items-center justify-center rounded-[8px]"
        >
          <CloseIcon size={13} />
        </button>
      )}
    </span>
  );
}

function Options<T>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-col">
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          onClick={() => onChange(option.value)}
          className="hover:bg-surface flex min-h-[44px] w-full items-center gap-[10px] rounded-[10px] px-[12px] text-left text-[14.5px] font-semibold break-keep"
        >
          <span className="min-w-0 flex-1">{option.label}</span>
          {option.value === value && (
            <CheckIcon size={16} className="text-primary flex-none" />
          )}
        </button>
      ))}
    </div>
  );
}

/** 수업이 있는 요일. 여럿을 고르면 그 가운데 하루라도 수업이 있는 강의를 찾는다 */
function DayMenu({
  value,
  onToggle,
}: {
  value: WeekdayEnum[];
  onToggle: (day: WeekdayEnum) => void;
}) {
  return (
    <div role="group" aria-label="요일" className="flex gap-[4px]">
      {CLASS_DAYS.map((day) => {
        const on = value.includes(day);
        return (
          <button
            key={day}
            type="button"
            aria-pressed={on}
            aria-label={`${WeekdayKorMap[day]}요일`}
            onClick={() => onToggle(day)}
            className={cn(
              "press h-[44px] min-w-0 flex-1 rounded-[10px] text-[14.5px] font-bold",
              on ? "bg-primary text-white" : "bg-surface text-body",
            )}
          >
            {WeekdayKorMap[day]}
          </button>
        );
      })}
    </div>
  );
}

/** 교양을 여는 곳(교양필수, 선택필수교양 …)의 코드는 L11로 시작한다 */
const isGeneral = (major: MajorType) => major.code.startsWith("L11");

/** 학교의 모든 트랙이 나와 길다. 이름으로 찾게 하고, 내 트랙과 교양을 위에 둔다 */
function MajorMenu({
  majors,
  mine,
  value,
  onChange,
}: {
  majors: MajorType[];
  mine: MajorType[];
  value: string | null;
  onChange: (id: string | null) => void;
}) {
  const [text, setText] = useState("");
  const word = normalize(text);
  const mineIds = new Set(mine.map((item) => item.id));
  const rest = majors.filter((item) => !mineIds.has(item.id));
  const ordered = [
    ...mine,
    ...rest.filter(isGeneral),
    ...rest
      .filter((item) => !isGeneral(item))
      .sort((a, b) => a.name.localeCompare(b.name, "ko")),
  ].filter((item) => normalize(item.name).includes(word));
  const options = [
    ...(word ? [] : [{ value: null, label: "전체 트랙" }]),
    ...ordered.map((item) => ({ value: item.id, label: item.name })),
  ];
  return (
    <>
      <input
        type="search"
        aria-label="트랙 검색"
        placeholder="트랙 이름"
        value={text}
        onChange={(event) => setText(event.target.value)}
        className="bg-surface placeholder:text-hint mb-[6px] h-[40px] flex-none rounded-[10px] px-[12px] text-[16px] lg:text-[14.5px]"
      />
      <Options
        label="트랙"
        value={value}
        options={options}
        onChange={onChange}
      />
      {options.length === 0 && (
        <p className="text-muted py-[20px] text-center text-[14px]">
          찾는 트랙이 없어요
        </p>
      )}
    </>
  );
}
