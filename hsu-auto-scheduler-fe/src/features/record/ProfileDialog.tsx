"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Button,
  buttonClass,
  Dialog,
  DialogTitle,
} from "@/components/kit/Dialog";
import { Segments } from "@/components/kit/controls";
import Select from "@/components/kit/Select";
import { DayOrNightEnum } from "@/enums/day_or_night.enum";
import { useHref, useMajors } from "../hooks";
import { normalize } from "../timetable/lectures";
import { Profile, useStudentStore } from "./record";

/** 교양(L), 특별과정(M), 사이버대학(U12), 현장실습(X1)처럼 학생이 소속될 수 없는 것의 코드 */
const NOT_TRACK = /^(L|M|U12|X1)/;

/** 학년, 주간·야간, 트랙을 고른다. 이수내역을 불러왔으면 거기서 정해지므로 이 창은 쓰지 않는다. */
export default function ProfileDialog({
  semester,
  onDone,
  onClose,
}: {
  semester: string;
  onDone?: () => void;
  onClose: () => void;
}) {
  const { profile, setProfile, record } = useStudentStore();
  const href = useHref();
  const [grade, setGrade] = useState(profile?.grade ?? 1);
  const [dayOrNight, setDayOrNight] = useState<Profile["day_or_night"]>(
    profile?.day_or_night ?? DayOrNightEnum.DAY,
  );
  const [first, setFirst] = useState(profile?.tracks[0] ?? "");
  const [second, setSecond] = useState(profile?.tracks[1] ?? "");
  const [error, setError] = useState("");

  return (
    <Dialog label="학년과 트랙" onClose={onClose}>
      <DialogTitle>학년과 트랙을 골라 주세요</DialogTitle>
      <div className="flex flex-col gap-[10px] pt-[18px]">
        {!record && (
          <>
            <Segments
              label="학년"
              value={grade}
              options={[1, 2, 3, 4].map((value) => ({
                value,
                label: `${value}학년`,
              }))}
              onChange={setGrade}
            />
            <Segments
              label="주간·야간"
              value={dayOrNight}
              options={[
                { value: DayOrNightEnum.DAY, label: "주간" },
                { value: DayOrNightEnum.NIGHT, label: "야간" },
              ]}
              onChange={setDayOrNight}
            />
          </>
        )}
        <TrackSelect
          semester={semester}
          label="1트랙"
          value={first}
          other={second}
          onChange={(name) => {
            setError("");
            setFirst(name);
          }}
        />
        <TrackSelect
          semester={semester}
          label="2트랙"
          value={second}
          other={first}
          onChange={setSecond}
        />
      </div>
      {error && (
        <p
          role="alert"
          className="text-danger pt-[12px] text-[14px] font-semibold"
        >
          {error}
        </p>
      )}
      <div className="flex gap-[8px] pt-[20px]">
        <Button tone="quiet" onClick={onClose}>
          취소
        </Button>
        <Button
          className="flex-1"
          onClick={() => {
            if (!first) return setError("1트랙을 골라 주세요");
            setProfile({
              grade,
              day_or_night: dayOrNight,
              tracks: [first, second].filter(Boolean),
            });
            onClose();
            onDone?.();
          }}
        >
          저장
        </Button>
      </div>
      {!record && (
        <Link
          href={href("/record/import")}
          className={buttonClass("soft", "md", "mt-[8px]")}
        >
          이수내역 불러오기
        </Link>
      )}
    </Dialog>
  );
}

function TrackSelect({
  semester,
  label,
  value,
  other,
  onChange,
}: {
  semester: string;
  label: string;
  value: string;
  /** 다른 칸에서 고른 트랙. 두 번 고를 수 없다 */
  other: string;
  onChange: (name: string) => void;
}) {
  const { data } = useMajors(semester);
  const names = useMemo(
    () =>
      (data ?? [])
        .filter((major) => !NOT_TRACK.test(major.code))
        .map((major) => major.name)
        .sort((a, b) => a.localeCompare(b, "ko")),
    [data],
  );
  const options = names.filter((name) => name !== other);
  const known = names.find((name) => normalize(name) === normalize(value));
  return (
    <Select
      aria-label={label}
      value={known ?? value}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">{label}</option>
      {value && !known && <option value={value}>{value}</option>}
      {options.map((name) => (
        <option key={name} value={name}>
          {name}
        </option>
      ))}
    </Select>
  );
}
