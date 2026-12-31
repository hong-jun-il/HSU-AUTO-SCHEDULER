"use client";

import { useState } from "react";
import { v7 as uuidv7 } from "uuid";
import { Button, Dialog, DialogTitle } from "@/components/kit/Dialog";
import { CloseIcon } from "@/components/kit/icons";
import Select from "@/components/kit/Select";
import { WeekdayEnum, WeekdayKorMap } from "@/enums/weekday.enum";
import { PersonalScheduleType } from "@/types/schemas/personal_schedule.schema";
import { cn } from "@/utils/cn";
import { withGwa } from "@/utils/korean";
import { useMyTimetable } from "../../hooks";
import { busyOf, clashOf, clock, WEEKDAYS } from "../lectures";

const FIRST = 8 * 60;
const LAST = 23 * 60;
const STEP = 30;
const TIMES = Array.from(
  { length: (LAST - FIRST) / STEP + 1 },
  (_, i) => FIRST + i * STEP,
);

/** 한 줄: 같은 시간에 하는 요일들 */
type Row = { key: string; days: WeekdayEnum[]; start: number; end: number };

const emptyRow = (): Row => ({
  key: uuidv7(),
  days: [],
  start: 9 * 60,
  end: 10 * 60,
});

/** 저장된 일정에서 시간이 같은 요일을 한 줄로 모은다 */
function rowsOf(personal: PersonalScheduleType): Row[] {
  const rows: Row[] = [];
  for (const time of personal.offline_schedules) {
    const same = rows.find(
      (row) => row.start === time.start_time && row.end === time.end_time,
    );
    if (same) same.days.push(time.day);
    else
      rows.push({
        key: time.id,
        days: [time.day],
        start: time.start_time,
        end: time.end_time,
      });
  }
  return rows;
}

/** 아르바이트, 동아리처럼 강의가 아닌 일정을 넣는다 */
export default function PersonalDialog({
  semester,
  personal,
  onClose,
}: {
  semester: string;
  /** 고칠 일정. 없으면 새로 만든다 */
  personal?: PersonalScheduleType;
  onClose: () => void;
}) {
  const { sections, personals, setPersonals } = useMyTimetable(semester);
  const [name, setName] = useState(personal?.personal_schedule_name ?? "");
  const [rows, setRows] = useState<Row[]>(() =>
    personal ? rowsOf(personal) : [emptyRow()],
  );
  const [error, setError] = useState("");

  const change = (key: string, next: (row: Row) => Partial<Row>) => {
    setError("");
    setRows((all) =>
      all.map((row) => (row.key === key ? { ...row, ...next(row) } : row)),
    );
  };

  const save = () => {
    const times = rows.flatMap((row) =>
      row.days.map((day) => ({
        id: uuidv7(),
        day,
        start_time: row.start,
        end_time: row.end,
        place: "",
      })),
    );
    if (!name.trim()) return setError("일정 이름을 적어 주세요");
    if (rows.some((row) => row.days.length === 0))
      return setError("요일을 골라 주세요");
    if (rows.some((row) => row.start >= row.end))
      return setError("끝나는 시간이 시작보다 늦어야 해요");
    if (
      times.some((time, i) =>
        clashOf([time], [{ id: "", name: "", times: times.slice(0, i) }]),
      )
    )
      return setError("고른 시간끼리 겹쳐요");
    const clash = clashOf(
      times,
      busyOf(
        sections,
        personals.filter((item) => item.id !== personal?.id),
      ),
    );
    if (clash) return setError(`${withGwa(clash.name)} 겹쳐요`);

    const next = {
      id: personal?.id ?? uuidv7(),
      personal_schedule_name: name.trim(),
      offline_schedules: times,
    };
    setPersonals(
      personal
        ? personals.map((item) => (item.id === personal.id ? next : item))
        : [...personals, next],
    );
    onClose();
  };

  return (
    <Dialog label="내 일정" onClose={onClose}>
      <DialogTitle>{personal ? "내 일정" : "내 일정 추가"}</DialogTitle>
      <input
        aria-label="일정 이름"
        placeholder="일정 이름"
        maxLength={30}
        value={name}
        onChange={(event) => {
          setError("");
          setName(event.target.value);
        }}
        className="bg-surface placeholder:text-hint mt-[16px] h-[50px] w-full flex-none rounded-[14px] px-[16px] text-[16px] font-semibold"
      />
      {rows.map((row) => (
        <div
          key={row.key}
          className="border-surface-2 mt-[16px] flex flex-col gap-[10px] border-t pt-[16px]"
        >
          <div
            role="group"
            aria-label="요일"
            className="flex items-center gap-[5px]"
          >
            {WEEKDAYS.map((day) => {
              const on = row.days.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={on}
                  aria-label={`${WeekdayKorMap[day]}요일`}
                  onClick={() =>
                    change(row.key, ({ days }) => ({
                      days: days.includes(day)
                        ? days.filter((item) => item !== day)
                        : [...days, day],
                    }))
                  }
                  className={cn(
                    "press h-[40px] flex-1 rounded-[11px] text-[14px] font-bold",
                    on ? "bg-primary text-white" : "bg-surface text-body",
                  )}
                >
                  {WeekdayKorMap[day]}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-[8px]">
            <TimeSelect
              label="시작 시간"
              value={row.start}
              onChange={(start) => change(row.key, () => ({ start }))}
            />
            <span className="text-muted">~</span>
            <TimeSelect
              label="끝나는 시간"
              value={row.end}
              onChange={(end) => change(row.key, () => ({ end }))}
            />
            {rows.length > 1 && (
              <button
                type="button"
                aria-label="이 시간 빼기"
                onClick={() => {
                  setError("");
                  setRows(rows.filter((item) => item.key !== row.key));
                }}
                className="text-muted -mr-[8px] flex size-[40px] flex-none items-center justify-center"
              >
                <CloseIcon size={18} />
              </button>
            )}
          </div>
        </div>
      ))}
      <Button
        tone="line"
        className="mt-[14px]"
        onClick={() => setRows([...rows, emptyRow()])}
      >
        + 다른 시간 추가
      </Button>
      {error && (
        <p
          role="alert"
          className="text-danger pt-[14px] text-[14px] font-semibold break-keep"
        >
          {error}
        </p>
      )}
      <div className="flex gap-[8px] pt-[18px]">
        {personal ? (
          <Button
            tone="remove"
            onClick={() => {
              setPersonals(personals.filter((item) => item.id !== personal.id));
              onClose();
            }}
          >
            지우기
          </Button>
        ) : (
          <Button tone="quiet" onClick={onClose}>
            취소
          </Button>
        )}
        <Button className="flex-1" onClick={save}>
          {personal ? "저장" : "추가"}
        </Button>
      </div>
    </Dialog>
  );
}

function TimeSelect({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  // 예전 화면에서 만든 일정은 30분 단위가 아닐 수 있다
  const times = TIMES.includes(value)
    ? TIMES
    : [...TIMES, value].sort((a, b) => a - b);
  return (
    <Select
      aria-label={label}
      value={value}
      onChange={(event) => onChange(Number(event.target.value))}
      className="flex-1"
    >
      {times.map((time) => (
        <option key={time} value={time}>
          {clock(time)}
        </option>
      ))}
    </Select>
  );
}
